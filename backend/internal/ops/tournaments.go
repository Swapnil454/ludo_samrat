package ops

import (
	"context"
	"errors"
	"fmt"
	"time"
)

var (
	ErrTournamentNotFound = errors.New("tournament not found")
	ErrTournamentFull     = errors.New("tournament is full")
	ErrTournamentClosed   = errors.New("tournament registration is closed")
	ErrAlreadyJoined      = errors.New("already registered for tournament")
	ErrForbidden          = errors.New("admin privileges required")
	ErrFlagNotFound       = errors.New("feature flag not found")
)

type TournamentView struct {
	ID          string    `json:"id"`
	Title       string    `json:"title"`
	Mode        string    `json:"mode"`
	Currency    string    `json:"currency"`
	EntryFee    int64     `json:"entry_fee"`
	RakeBps     int       `json:"rake_bps"`
	MaxPlayers  int       `json:"max_players"`
	JoinedCount int       `json:"joined_count"`
	PrizePool   int64     `json:"prize_pool"`
	Status      string    `json:"status"`
	StartsAt    time.Time `json:"starts_at"`
}

type BracketSlot struct {
	RoundNumber int    `json:"round_number"`
	SlotIndex   int    `json:"slot_index"`
	PlayerAID   string `json:"player_a_id"`
	PlayerBID   string `json:"player_b_id"`
}

// GenerateRoundOneBracket pairs registered user IDs into round-1 knockout matches.
func GenerateRoundOneBracket(userIDs []string) []BracketSlot {
	slots := make([]BracketSlot, 0, len(userIDs)/2)
	for i := 0; i+1 < len(userIDs); i += 2 {
		slots = append(slots, BracketSlot{
			RoundNumber: 1,
			SlotIndex:   i / 2,
			PlayerAID:   userIDs[i],
			PlayerBID:   userIDs[i+1],
		})
	}
	return slots
}

type AdminOverview struct {
	TotalUsers        int64           `json:"total_users"`
	ActiveMatches     int64           `json:"active_matches"`
	FinishedMatches   int64           `json:"finished_matches"`
	OpenFraudFlags    int64           `json:"open_fraud_flags"`
	TotalHouseRake    int64           `json:"total_house_rake_coin"`
	FeatureFlags      map[string]bool `json:"feature_flags"`
}

type FraudFlagView struct {
	ID        string         `json:"id"`
	UserID    string         `json:"user_id"`
	MatchID   string         `json:"match_id,omitempty"`
	FlagType  string         `json:"flag_type"`
	Severity  string         `json:"severity"`
	Details   map[string]any `json:"details"`
	Resolved  bool           `json:"resolved"`
	CreatedAt time.Time      `json:"created_at"`
}

type ReplayEventView struct {
	Seq       int64          `json:"seq"`
	EventType string         `json:"event_type"`
	ActorSeat *int           `json:"actor_seat,omitempty"`
	Payload   map[string]any `json:"payload"`
	CreatedAt time.Time      `json:"created_at"`
}

type MatchReplayView struct {
	MatchID        string            `json:"match_id"`
	Status         string            `json:"status"`
	Currency       string            `json:"currency"`
	PotTotal       int64             `json:"pot_total"`
	RakeTotal      int64             `json:"rake_total"`
	ServerSeedHash string            `json:"server_seed_hash"`
	ServerSeed     string            `json:"server_seed,omitempty"`
	Events         []ReplayEventView `json:"events"`
}

type Repository interface {
	ListTournaments(ctx context.Context) ([]TournamentView, error)
	JoinTournament(ctx context.Context, tournamentID, userID string) (TournamentView, error)

	GetAdminOverview(ctx context.Context) (AdminOverview, error)
	SetFeatureFlag(ctx context.Context, actorUserID, key string, enabled bool) error
	ListFraudFlags(ctx context.Context, onlyOpen bool, limit int) ([]FraudFlagView, error)
	ResolveFraudFlag(ctx context.Context, actorUserID, flagID string) error
	GetMatchReplay(ctx context.Context, matchID string) (MatchReplayView, error)
	BanUser(ctx context.Context, actorUserID, targetUserID, reason string) error
}

func IsAdminRole(role string) bool {
	return role == "admin" || role == "auditor" || role == "support"
}

func CanMutateConfig(role string) bool {
	return role == "admin"
}

func ValidateFlagKey(key string) error {
	switch key {
	case "real_money_enabled", "deposits_enabled", "withdrawals_enabled", "kyc_required",
		"private_rooms_enabled", "store_enabled", "tournaments_enabled", "voice_chat_enabled":
		return nil
	default:
		return fmt.Errorf("%w: %s", ErrFlagNotFound, key)
	}
}
