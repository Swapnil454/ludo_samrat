package api

import (
	"context"
	"sync"
	"time"

	"mobile-ludo/backend/internal/auth"
)

// MemoryStore is a thread-safe in-memory API store used for fast HTTP integration tests.
type MemoryStore struct {
	mu           sync.Mutex
	Flags        map[string]bool
	Economy      EconomyBootstrap
	Tiers        []MatchTier
	Users        *auth.MemoryRepository
	dailyClaimed map[string]time.Time
}

func NewMemoryStore(users *auth.MemoryRepository) *MemoryStore {
	return &MemoryStore{
		Flags: map[string]bool{
			"real_money_enabled":    false,
			"deposits_enabled":      false,
			"withdrawals_enabled":   false,
			"kyc_required":          false,
			"private_rooms_enabled": true,
			"store_enabled":         true,
			"tournaments_enabled":   false,
		},
		Economy: EconomyBootstrap{
			Mode:           "virtual",
			ActiveCurrency: "COIN",
			StarterBonus:   5000,
			DailyBonus:     500,
			GeoAllowed:     true,
		},
		Tiers: []MatchTier{
			{ID: "tier-1", Slug: "coin-classic-2p-100", Title: "Classic 1v1 • 100 Coins", Mode: "classic", PlayerCount: 2, TokensPerPlayer: 4, Currency: "COIN", EntryFee: 100, RakeBps: 1000, PotTotal: 200, WinnerPrize: 180, TurnTimeoutSec: 15, AllowBots: true},
			{ID: "tier-2", Slug: "coin-classic-4p-250", Title: "Classic 4P • 250 Coins", Mode: "classic", PlayerCount: 4, TokensPerPlayer: 4, Currency: "COIN", EntryFee: 250, RakeBps: 1000, PotTotal: 1000, WinnerPrize: 900, TurnTimeoutSec: 15, AllowBots: true},
		},
		Users:        users,
		dailyClaimed: make(map[string]time.Time),
	}
}

func (m *MemoryStore) GetBootstrap(_ context.Context) (BootstrapResponse, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	flags := make(map[string]bool, len(m.Flags))
	for k, v := range m.Flags {
		flags[k] = v
	}
	eco := m.Economy
	eco.RealMoneyEnabled = flags["real_money_enabled"]
	eco.DepositsEnabled = flags["deposits_enabled"]
	eco.WithdrawalsEnabled = flags["withdrawals_enabled"]
	eco.KYCRequired = flags["kyc_required"]
	return BootstrapResponse{
		Economy:       eco,
		Features:      flags,
		MinAppVersion: "1.0.0",
		ServerTSMs:    time.Now().UTC().UnixMilli(),
	}, nil
}

func (m *MemoryStore) UpdateProfile(ctx context.Context, userID, displayName, avatarID string) (auth.User, error) {
	u, err := m.Users.GetUserByID(ctx, userID)
	if err != nil {
		return auth.User{}, err
	}
	if displayName != "" {
		u.DisplayName = displayName
	}
	if avatarID != "" {
		u.AvatarID = avatarID
	}
	_, _ = m.Users.CreateGuestUser(ctx, u, auth.DeviceInput{})
	return u, nil
}

func (m *MemoryStore) ListLobbyTiers(_ context.Context, currency string) ([]MatchTier, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]MatchTier, 0)
	for _, t := range m.Tiers {
		if t.Currency == currency {
			out = append(out, t)
		}
	}
	return out, nil
}

func (m *MemoryStore) FindActiveMatch(context.Context, string) (*ActiveMatchInfo, error) {
	return nil, nil
}

func (m *MemoryStore) TryClaimDailyBonus(_ context.Context, userID string, now time.Time) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if prev, ok := m.dailyClaimed[userID]; ok && now.Sub(prev) < 24*time.Hour {
		return "", ErrDailyAlreadyClaimed
	}
	m.dailyClaimed[userID] = now
	return now.UTC().Format("2006-01-02"), nil
}
