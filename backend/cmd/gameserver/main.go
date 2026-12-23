package main

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"mobile-ludo/backend/internal/api"
	"mobile-ludo/backend/internal/auth"
	"mobile-ludo/backend/internal/config"
	"mobile-ludo/backend/internal/realtime"
	"mobile-ludo/backend/internal/store/postgres"
	redisstore "mobile-ludo/backend/internal/store/redis"
	"mobile-ludo/backend/internal/wallet"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		panic(err)
	}
	log := cfg.NewLogger("gameserver")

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

	authRepo := auth.NewPostgresRepository(pool)
	authSvc := auth.NewService(authRepo, cfg.JWTAccessSecret, cfg.JWTAccessTTL, cfg.JWTRefreshTTL)
	walletSvc := wallet.NewService(wallet.NewPostgresRepository(pool))
	matchRepo := realtime.NewPostgresMatchRepository(pool)
	apiStore := api.NewPostgresStore(pool)

	hub := realtime.NewHub(realtime.HubOptions{
		NodeID:         cfg.GameServerNodeID,
		AllowedOrigins: cfg.CORSAllowedOrigins,
		Auth:           authSvc,
		MatchRepo:      matchRepo,
		Wallet:         walletSvc,
		Logger:         log,
		CheckCurrencyActive: func(checkCtx context.Context, cur wallet.Currency) bool {
			if cur == wallet.CurrencyCOIN {
				return true
			}
			boot, err := apiStore.GetBootstrap(checkCtx)
			return err == nil && boot.Economy.RealMoneyEnabled
		},
	})

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":       "ok",
			"service":      "gameserver",
			"node_id":      cfg.GameServerNodeID,
			"active_rooms": hub.ActiveRooms(),
			"env":          cfg.AppEnv,
		})
	})
	mux.HandleFunc("GET /v1/ws", hub.ServeWS)

	srv := &http.Server{
		Addr:              cfg.GameServerAddr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		log.Info("gameserver listening", "addr", cfg.GameServerAddr, "node_id", cfg.GameServerNodeID)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("gameserver failed", "err", err)
			os.Exit(1)
		}
	}()

	<-ctx.Done()
	log.Info("gameserver shutting down")
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutdownCtx)
}
