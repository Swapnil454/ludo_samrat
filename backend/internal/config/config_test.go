package config

import (
	"os"
	"path/filepath"
	"testing"
)

func TestLoadFromDotEnvAndValidateProduction(t *testing.T) {
	dir := t.TempDir()
	envFile := filepath.Join(dir, ".env")
	content := `
APP_ENV=development
API_ADDR=:9090
DATABASE_URL=postgres://user:pass@localhost:5432/testdb?sslmode=disable
REDIS_URL=redis://localhost:6379/1
DEFAULT_ECONOMY_MODE=virtual
DEFAULT_REAL_MONEY_ENABLED=false
`
	if err := os.WriteFile(envFile, []byte(content), 0o600); err != nil {
		t.Fatalf("write env file: %v", err)
	}

	t.Setenv("APP_ENV", "")
	t.Setenv("API_ADDR", "")
	t.Setenv("DATABASE_URL", "")
	t.Setenv("REDIS_URL", "")
	t.Setenv("DEFAULT_ECONOMY_MODE", "")
	t.Setenv("DEFAULT_REAL_MONEY_ENABLED", "")

	// Unset so loadDotEnv populates them.
	for _, k := range []string{"APP_ENV", "API_ADDR", "DATABASE_URL", "REDIS_URL", "DEFAULT_ECONOMY_MODE", "DEFAULT_REAL_MONEY_ENABLED"} {
		_ = os.Unsetenv(k)
	}

	cfg, err := Load(envFile)
	if err != nil {
		t.Fatalf("Load failed: %v", err)
	}
	if cfg.APIAddr != ":9090" {
		t.Fatalf("expected :9090, got %q", cfg.APIAddr)
	}
	if cfg.DefaultEconomyMode != "virtual" || cfg.DefaultRealMoneyEnabled {
		t.Fatalf("unexpected economy defaults: mode=%q real=%v", cfg.DefaultEconomyMode, cfg.DefaultRealMoneyEnabled)
	}
	if err := cfg.ValidateForProduction(); err == nil {
		t.Fatalf("expected production validation error when JWT secrets are missing")
	}
}
