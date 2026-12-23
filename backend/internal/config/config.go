package config

import (
	"bufio"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"strconv"
	"strings"
	"time"
)

// Config holds runtime configuration for api, gameserver, and worker services.
type Config struct {
	AppEnv    string
	LogLevel  slog.Level
	LogFormat string // "text" or "json"

	APIAddr          string
	GameServerAddr   string
	GameServerNodeID string
	WorkerHealthAddr string

	DatabaseURL      string
	DatabaseMaxConns int32
	RedisURL         string

	JWTAccessSecret    string
	JWTRefreshSecret   string
	JWTAccessTTL       time.Duration
	JWTRefreshTTL      time.Duration
	CORSAllowedOrigins []string

	DefaultEconomyMode        string
	DefaultRealMoneyEnabled   bool
	DefaultDepositsEnabled    bool
	DefaultWithdrawalsEnabled bool
	DefaultKYCRequired        bool

	R2AccountID       string
	R2AccessKeyID     string
	R2SecretAccessKey string
	R2Bucket          string
	R2PublicBaseURL   string

	PaymentProvider      string
	PaymentKeyID         string
	PaymentKeySecret     string
	PaymentWebhookSecret string
	KYCProvider          string
	KYCAPIKey            string

	SentryDSN string
}

// Load reads an optional .env file (without overriding real environment variables)
// and parses typed configuration.
func Load(envPaths ...string) (Config, error) {
	if len(envPaths) == 0 {
		envPaths = []string{".env", "backend/.env"}
	}
	for _, p := range envPaths {
		if err := loadDotEnv(p); err != nil && !errors.Is(err, os.ErrNotExist) {
			return Config{}, fmt.Errorf("load %s: %w", p, err)
		}
	}

	maxConns, err := getEnvInt("DATABASE_MAX_CONNS", 20)
	if err != nil {
		return Config{}, err
	}
	accessTTLMin, err := getEnvInt("JWT_ACCESS_TTL_MIN", 15)
	if err != nil {
		return Config{}, err
	}
	refreshTTLDays, err := getEnvInt("JWT_REFRESH_TTL_DAYS", 30)
	if err != nil {
		return Config{}, err
	}

	cfg := Config{
		AppEnv:                    getEnv("APP_ENV", "development"),
		LogLevel:                  parseLogLevel(getEnv("LOG_LEVEL", "info")),
		LogFormat:                 strings.ToLower(getEnv("LOG_FORMAT", "text")),
		APIAddr:                   getEnv("API_ADDR", ":8080"),
		GameServerAddr:            getEnv("GAMESERVER_ADDR", ":8081"),
		GameServerNodeID:          getEnv("GAMESERVER_NODE_ID", "gs-node-1"),
		WorkerHealthAddr:          getEnv("WORKER_HEALTH_ADDR", ":8082"),
		DatabaseURL:               strings.TrimSpace(os.Getenv("DATABASE_URL")),
		DatabaseMaxConns:          int32(maxConns),
		RedisURL:                  strings.TrimSpace(os.Getenv("REDIS_URL")),
		JWTAccessSecret:           os.Getenv("JWT_ACCESS_SECRET"),
		JWTRefreshSecret:          os.Getenv("JWT_REFRESH_SECRET"),
		JWTAccessTTL:              time.Duration(accessTTLMin) * time.Minute,
		JWTRefreshTTL:             time.Duration(refreshTTLDays) * 24 * time.Hour,
		CORSAllowedOrigins:        splitCSV(getEnv("CORS_ALLOWED_ORIGINS", "*")),
		DefaultEconomyMode:        getEnv("DEFAULT_ECONOMY_MODE", "virtual"),
		DefaultRealMoneyEnabled:   getEnvBool("DEFAULT_REAL_MONEY_ENABLED", false),
		DefaultDepositsEnabled:    getEnvBool("DEFAULT_DEPOSITS_ENABLED", false),
		DefaultWithdrawalsEnabled: getEnvBool("DEFAULT_WITHDRAWALS_ENABLED", false),
		DefaultKYCRequired:        getEnvBool("DEFAULT_KYC_REQUIRED", false),
		R2AccountID:               os.Getenv("R2_ACCOUNT_ID"),
		R2AccessKeyID:             os.Getenv("R2_ACCESS_KEY_ID"),
		R2SecretAccessKey:         os.Getenv("R2_SECRET_ACCESS_KEY"),
		R2Bucket:                  os.Getenv("R2_BUCKET"),
		R2PublicBaseURL:           os.Getenv("R2_PUBLIC_BASE_URL"),
		PaymentProvider:           getEnv("PAYMENT_PROVIDER", "mock"),
		PaymentKeyID:              os.Getenv("PAYMENT_KEY_ID"),
		PaymentKeySecret:          os.Getenv("PAYMENT_KEY_SECRET"),
		PaymentWebhookSecret:      os.Getenv("PAYMENT_WEBHOOK_SECRET"),
		KYCProvider:               getEnv("KYC_PROVIDER", "mock"),
		KYCAPIKey:                 os.Getenv("KYC_API_KEY"),
		SentryDSN:                 os.Getenv("SENTRY_DSN"),
	}

	if cfg.AppEnv == "production" {
		if err := cfg.ValidateForProduction(); err != nil {
			return Config{}, err
		}
	}
	return cfg, nil
}

// ValidateForProduction ensures required secrets and datastore URLs are configured.
func (c Config) ValidateForProduction() error {
	if c.DatabaseURL == "" {
		return errors.New("DATABASE_URL is required in production")
	}
	if c.RedisURL == "" {
		return errors.New("REDIS_URL is required in production")
	}
	if len(c.JWTAccessSecret) < 32 || strings.HasPrefix(c.JWTAccessSecret, "CHANGE_ME") {
		return errors.New("JWT_ACCESS_SECRET must be a strong secret (min 32 chars) in production")
	}
	if len(c.JWTRefreshSecret) < 32 || strings.HasPrefix(c.JWTRefreshSecret, "CHANGE_ME") {
		return errors.New("JWT_REFRESH_SECRET must be a strong secret (min 32 chars) in production")
	}
	return nil
}

// NewLogger constructs a structured slog logger based on config.
func (c Config) NewLogger(service string) *slog.Logger {
	opts := &slog.HandlerOptions{Level: c.LogLevel}
	var handler slog.Handler
	if c.LogFormat == "json" {
		handler = slog.NewJSONHandler(os.Stdout, opts)
	} else {
		handler = slog.NewTextHandler(os.Stdout, opts)
	}
	return slog.New(handler).With("service", service, "env", c.AppEnv)
}

func loadDotEnv(path string) error {
	f, err := os.Open(path)
	if err != nil {
		return err
	}
	defer f.Close()

	scanner := bufio.NewScanner(f)
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" || strings.HasPrefix(line, "#") {
			continue
		}
		key, val, ok := strings.Cut(line, "=")
		if !ok {
			continue
		}
		key = strings.TrimSpace(key)
		val = strings.TrimSpace(val)
		val = strings.Trim(val, `"'`)
		if _, exists := os.LookupEnv(key); !exists {
			_ = os.Setenv(key, val)
		}
	}
	return scanner.Err()
}

func getEnv(key, fallback string) string {
	if v, ok := os.LookupEnv(key); ok && strings.TrimSpace(v) != "" {
		return strings.TrimSpace(v)
	}
	return fallback
}

func getEnvInt(key string, fallback int) (int, error) {
	raw, ok := os.LookupEnv(key)
	if !ok || strings.TrimSpace(raw) == "" {
		return fallback, nil
	}
	n, err := strconv.Atoi(strings.TrimSpace(raw))
	if err != nil {
		return 0, fmt.Errorf("invalid integer for %s: %w", key, err)
	}
	return n, nil
}

func getEnvBool(key string, fallback bool) bool {
	raw, ok := os.LookupEnv(key)
	if !ok || strings.TrimSpace(raw) == "" {
		return fallback
	}
	b, err := strconv.ParseBool(strings.TrimSpace(raw))
	if err != nil {
		return fallback
	}
	return b
}

func splitCSV(raw string) []string {
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}

func parseLogLevel(raw string) slog.Level {
	switch strings.ToLower(raw) {
	case "debug":
		return slog.LevelDebug
	case "warn", "warning":
		return slog.LevelWarn
	case "error":
		return slog.LevelError
	default:
		return slog.LevelInfo
	}
}
