package main

import (
	"context"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"mobile-ludo/backend/internal/api"
	"mobile-ludo/backend/internal/auth"
	"mobile-ludo/backend/internal/config"
	"mobile-ludo/backend/internal/ops"
	"mobile-ludo/backend/internal/payment"
	"mobile-ludo/backend/internal/social"
	"mobile-ludo/backend/internal/store/postgres"
	redisstore "mobile-ludo/backend/internal/store/redis"
	"mobile-ludo/backend/internal/wallet"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		panic(err)
	}
	log := cfg.NewLogger("api")

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := postgres.Connect(ctx, cfg.DatabaseURL, cfg.DatabaseMaxConns)
	if err != nil {
		log.Error("postgres connection failed (check DATABASE_URL in backend/.env)", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	rdb, err := redisstore.Connect(ctx, cfg.RedisURL)
	if err != nil {
		log.Error("redis connection failed (check REDIS_URL in backend/.env)", "err", err)
		os.Exit(1)
	}
	defer func() { _ = rdb.Close() }()

	walletRepo := wallet.NewPostgresRepository(pool)
	walletSvc := wallet.NewService(walletRepo)

	authRepo := auth.NewPostgresRepository(pool)
	authSvc := auth.NewService(authRepo, cfg.JWTAccessSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL)

	apiStore := api.NewPostgresStore(pool)
	socialSvc := social.NewService(social.NewPostgresRepository(pool), walletSvc, rdb)
	opsRepo := ops.NewPostgresRepository(pool)

	// Automatically grant starter virtual coins when a new player registers.
	authSvc.OnNewUser(func(hookCtx context.Context, userID string) error {
		boot, err := apiStore.GetBootstrap(hookCtx)
		if err != nil {
			return err
		}
		if boot.Economy.StarterBonus <= 0 {
			return nil
		}
		_, err = walletSvc.GrantBonus(
			hookCtx,
			wallet.TxStarterBonus,
			userID,
			wallet.CurrencyCOIN,
			boot.Economy.StarterBonus,
			"user",
			userID,
			"starter:"+userID,
		)
		return err
	})

	var payProvider payment.Provider = payment.DisabledProvider{}
	if cfg.PaymentProvider == "mock" {
		payProvider = payment.MockProvider{}
	}

	globalLimiter := func(r *http.Request) (bool, error) {
		key := "rl:api:" + r.RemoteAddr
		ok, _, err := redisstore.AllowFixedWindow(r.Context(), rdb, key, 120, time.Minute)
		return ok, err
	}
	authLimiter := func(r *http.Request) (bool, error) {
		key := "rl:auth:" + r.RemoteAddr
		ok, _, err := redisstore.AllowFixedWindow(r.Context(), rdb, key, 20, time.Minute)
		return ok, err
	}

	handler := api.NewRouter(api.Dependencies{
		Logger:        log,
		AppEnv:        cfg.AppEnv,
		CORSOrigins:   cfg.CORSAllowedOrigins,
		Auth:          authSvc,
		AuthRepo:      authRepo,
		Wallet:        walletSvc,
		Store:         apiStore,
		Social:        socialSvc,
		Ops:           opsRepo,
		Payment:       payProvider,
		GlobalLimiter: globalLimiter,
		AuthLimiter:   authLimiter,
	})

	srv := &http.Server{
		Addr:              cfg.APIAddr,
		Handler:           handler,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		log.Info("api server listening", "addr", cfg.APIAddr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("api server failed", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	log.Info("api server shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}
