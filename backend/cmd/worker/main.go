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

	"mobile-ludo/backend/internal/config"
	"mobile-ludo/backend/internal/realtime"
	"mobile-ludo/backend/internal/store/postgres"
	"mobile-ludo/backend/internal/wallet"
)

const (
	reconcileInterval = 1 * time.Minute
	staleMatchTTL     = 2 * time.Hour
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		panic(err)
	}
	log := cfg.NewLogger("worker")

	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	pool, err := postgres.Connect(ctx, cfg.DatabaseURL, 4)
	if err != nil {
		log.Error("postgres connection failed (check DATABASE_URL in backend/.env)", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	walletSvc := wallet.NewService(wallet.NewPostgresRepository(pool))
	matchRepo := realtime.NewPostgresMatchRepository(pool)

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(map[string]any{
			"status":  "ok",
			"service": "worker",
			"env":     cfg.AppEnv,
		})
	})

	srv := &http.Server{
		Addr:              cfg.WorkerHealthAddr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
	}

	go func() {
		log.Info("worker health server listening", "addr", cfg.WorkerHealthAddr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Error("worker health server failed", "err", err)
			os.Exit(1)
		}
	}()

	// Periodic stuck-escrow refund reconciler.
	ticker := time.NewTicker(reconcileInterval)
	defer ticker.Stop()

	reconcile := func() {
		cutoff := time.Now().UTC().Add(-staleMatchTTL)
		refunded, err := realtime.ReconcileStaleEscrows(ctx, matchRepo, walletSvc, cutoff, 50)
		if err != nil {
			log.Error("escrow reconciliation error", "err", err)
			return
		}
		if refunded > 0 {
			log.Info("refunded stale escrowed matches", "count", refunded)
		}
	}

	reconcile()
	for {
		select {
		case <-ctx.Done():
			log.Info("worker shutting down")
			shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			_ = srv.Shutdown(shutdownCtx)
			return
		case <-ticker.C:
			reconcile()
		}
	}
}
