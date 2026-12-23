package api

import (
	"context"
	"errors"
	"time"

	"mobile-ludo/backend/internal/auth"
)

var ErrDailyAlreadyClaimed = errors.New("daily bonus already claimed in last 24 hours")

type EconomyBootstrap struct {
	Mode               string `json:"mode"`
	ActiveCurrency     string `json:"active_currency"`
	RealMoneyEnabled   bool   `json:"real_money_enabled"`
	DepositsEnabled    bool   `json:"deposits_enabled"`
	WithdrawalsEnabled bool   `json:"withdrawals_enabled"`
	KYCRequired        bool   `json:"kyc_required"`
	StarterBonus       int64  `json:"starter_bonus"`
	DailyBonus         int64  `json:"daily_bonus"`
	GeoAllowed         bool   `json:"geo_allowed"`
}

type BootstrapResponse struct {
	Economy       EconomyBootstrap `json:"economy"`
	Features      map[string]bool  `json:"features"`
	MinAppVersion string           `json:"min_app_version"`
	ServerTSMs    int64            `json:"server_ts_ms"`
}

type MatchTier struct {
	ID              string `json:"id"`
	Slug            string `json:"slug"`
	Title           string `json:"title"`
	Mode            string `json:"mode"`
	PlayerCount     int    `json:"player_count"`
	TokensPerPlayer int    `json:"tokens_per_player"`
	Currency        string `json:"currency"`
	EntryFee        int64  `json:"entry_fee"`
	RakeBps         int    `json:"rake_bps"`
	PotTotal        int64  `json:"pot_total"`
	WinnerPrize     int64  `json:"winner_prize"`
	TurnTimeoutSec  int    `json:"turn_timeout_sec"`
	QuickFirstWins  bool   `json:"quick_first_wins"`
	AllowBots       bool   `json:"allow_bots"`
}

type ActiveMatchInfo struct {
	MatchID string `json:"match_id"`
	Status  string `json:"status"`
	Seat    int    `json:"seat"`
}

type Store interface {
	GetBootstrap(ctx context.Context) (BootstrapResponse, error)
	UpdateProfile(ctx context.Context, userID, displayName, avatarID string) (auth.User, error)
	ListLobbyTiers(ctx context.Context, currency string) ([]MatchTier, error)
	FindActiveMatch(ctx context.Context, userID string) (*ActiveMatchInfo, error)
	TryClaimDailyBonus(ctx context.Context, userID string, now time.Time) (claimDay string, err error)
}
