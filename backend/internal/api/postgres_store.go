package api

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"mobile-ludo/backend/internal/auth"
)

type PostgresStore struct {
	pool *pgxpool.Pool
}

func NewPostgresStore(pool *pgxpool.Pool) *PostgresStore {
	return &PostgresStore{pool: pool}
}

func (s *PostgresStore) GetBootstrap(ctx context.Context) (BootstrapResponse, error) {
	rows, err := s.pool.Query(ctx, `SELECT key, enabled FROM feature_flags`)
	if err != nil {
		return BootstrapResponse{}, err
	}
	defer rows.Close()

	flags := make(map[string]bool)
	for rows.Next() {
		var k string
		var v bool
		if err := rows.Scan(&k, &v); err != nil {
			return BootstrapResponse{}, err
		}
		flags[k] = v
	}
	if err := rows.Err(); err != nil {
		return BootstrapResponse{}, err
	}

	eco := EconomyBootstrap{
		Mode:           "virtual",
		ActiveCurrency: "COIN",
		StarterBonus:   5000,
		DailyBonus:     500,
		GeoAllowed:     true,
	}
	_ = s.pool.QueryRow(ctx, `
		SELECT mode, active_currency, starter_bonus, daily_bonus
		FROM economy_configs
		WHERE is_active = TRUE
		LIMIT 1
	`).Scan(&eco.Mode, &eco.ActiveCurrency, &eco.StarterBonus, &eco.DailyBonus)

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

func (s *PostgresStore) UpdateProfile(ctx context.Context, userID, displayName, avatarID string) (auth.User, error) {
	var u auth.User
	err := s.pool.QueryRow(ctx, `
		UPDATE users
		SET display_name = CASE WHEN $2 <> '' THEN $2 ELSE display_name END,
		    avatar_id    = CASE WHEN $3 <> '' THEN $3 ELSE avatar_id END,
		    updated_at   = NOW()
		WHERE id = $1
		RETURNING id, username, display_name, avatar_id, auth_provider, kyc_status, role, is_banned, last_daily_claim_at, created_at
	`, userID, displayName, avatarID).Scan(
		&u.ID, &u.Username, &u.DisplayName, &u.AvatarID,
		&u.AuthProvider, &u.KYCStatus, &u.Role, &u.IsBanned,
		&u.LastDailyClaimAt, &u.CreatedAt,
	)
	return u, err
}

func (s *PostgresStore) ListLobbyTiers(ctx context.Context, currency string) ([]MatchTier, error) {
	rows, err := s.pool.Query(ctx, `
		SELECT id, slug, title, mode, player_count, tokens_per_player, currency,
		       entry_fee, rake_bps, turn_timeout_sec, quick_first_wins, allow_bots
		FROM match_configs
		WHERE enabled = TRUE AND currency = $1
		ORDER BY sort_order ASC, entry_fee ASC
	`, currency)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]MatchTier, 0)
	for rows.Next() {
		var t MatchTier
		if err := rows.Scan(
			&t.ID, &t.Slug, &t.Title, &t.Mode, &t.PlayerCount, &t.TokensPerPlayer, &t.Currency,
			&t.EntryFee, &t.RakeBps, &t.TurnTimeoutSec, &t.QuickFirstWins, &t.AllowBots,
		); err != nil {
			return nil, err
		}
		t.PotTotal = t.EntryFee * int64(t.PlayerCount)
		rake := (t.PotTotal * int64(t.RakeBps)) / 10000
		t.WinnerPrize = t.PotTotal - rake
		out = append(out, t)
	}
	return out, rows.Err()
}

func (s *PostgresStore) FindActiveMatch(ctx context.Context, userID string) (*ActiveMatchInfo, error) {
	var info ActiveMatchInfo
	err := s.pool.QueryRow(ctx, `
		SELECT m.id, m.status, mp.seat
		FROM match_players mp
		JOIN matches m ON m.id = mp.match_id
		WHERE mp.user_id = $1 AND m.status IN ('waiting', 'escrowed', 'active')
		ORDER BY m.created_at DESC
		LIMIT 1
	`, userID).Scan(&info.MatchID, &info.Status, &info.Seat)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, nil
		}
		return nil, err
	}
	return &info, nil
}

func (s *PostgresStore) TryClaimDailyBonus(ctx context.Context, userID string, now time.Time) (string, error) {
	tag, err := s.pool.Exec(ctx, `
		UPDATE users
		SET last_daily_claim_at = $2::timestamptz, updated_at = NOW()
		WHERE id = $1
		  AND (last_daily_claim_at IS NULL OR last_daily_claim_at <= $2::timestamptz - INTERVAL '24 hours')
	`, userID, now)
	if err != nil {
		return "", err
	}
	if tag.RowsAffected() == 0 {
		return "", ErrDailyAlreadyClaimed
	}
	return now.UTC().Format("2006-01-02"), nil
}
