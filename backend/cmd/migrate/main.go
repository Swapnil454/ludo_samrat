package main

import (
	"context"
	"os"
	"time"

	"mobile-ludo/backend/internal/config"
	"mobile-ludo/backend/internal/store/postgres"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		panic(err)
	}
	log := cfg.NewLogger("migrate")

	if cfg.DatabaseURL == "" {
		log.Error("DATABASE_URL is empty; set it in backend/.env")
		os.Exit(1)
	}

	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()

	pool, err := postgres.Connect(ctx, cfg.DatabaseURL, 4)
	if err != nil {
		log.Error("failed to connect to postgres", "err", err)
		os.Exit(1)
	}
	defer pool.Close()

	applied, err := postgres.RunMigrations(ctx, pool, "migrations")
	if err != nil {
		log.Error("migration failed", "err", err)
		os.Exit(1)
	}
	if len(applied) == 0 {
		log.Info("database already up to date")
		return
	}
	log.Info("applied migrations", "versions", applied)
}
