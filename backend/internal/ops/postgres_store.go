package ops

import (
	"context"
	"encoding/json"
	"errors"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) ListTournaments(ctx context.Context) ([]TournamentView, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT t.id, t.title, t.mode, t.currency, t.entry_fee, t.rake_bps, t.max_players,
		       COUNT(tp.user_id) AS joined_count, t.status, t.starts_at
		FROM tournaments t
		LEFT JOIN tournament_participants tp ON tp.tournament_id = t.id
		GROUP BY t.id
		ORDER BY t.starts_at ASC
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]TournamentView, 0)
	for rows.Next() {
		var tv TournamentView
		if err := rows.Scan(&tv.ID, &tv.Title, &tv.Mode, &tv.Currency, &tv.EntryFee, &tv.RakeBps, &tv.MaxPlayers, &tv.JoinedCount, &tv.Status, &tv.StartsAt); err != nil {
			return nil, err
		}
		pot := tv.EntryFee * int64(tv.MaxPlayers)
		tv.PrizePool = pot - (pot*int64(tv.RakeBps))/10000
		out = append(out, tv)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) JoinTournament(ctx context.Context, tournamentID, userID string) (TournamentView, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return TournamentView{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var tv TournamentView
	err = tx.QueryRow(ctx, `
		SELECT id, title, mode, currency, entry_fee, rake_bps, max_players, status, starts_at
		FROM tournaments WHERE id = $1 FOR UPDATE
	`, tournamentID).Scan(&tv.ID, &tv.Title, &tv.Mode, &tv.Currency, &tv.EntryFee, &tv.RakeBps, &tv.MaxPlayers, &tv.Status, &tv.StartsAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return TournamentView{}, ErrTournamentNotFound
	}
	if err != nil {
		return TournamentView{}, err
	}
	if tv.Status != "open" {
		return TournamentView{}, ErrTournamentClosed
	}

	var already bool
	if err := tx.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM tournament_participants WHERE tournament_id = $1 AND user_id = $2)`, tournamentID, userID).Scan(&already); err != nil {
		return TournamentView{}, err
	}
	if already {
		return TournamentView{}, ErrAlreadyJoined
	}

	var count int
	if err := tx.QueryRow(ctx, `SELECT COUNT(*) FROM tournament_participants WHERE tournament_id = $1`, tournamentID).Scan(&count); err != nil {
		return TournamentView{}, err
	}
	if count >= tv.MaxPlayers {
		return TournamentView{}, ErrTournamentFull
	}

	if _, err := tx.Exec(ctx, `
		INSERT INTO tournament_participants (tournament_id, user_id, seed)
		VALUES ($1, $2, $3)
	`, tournamentID, userID, count+1); err != nil {
		return TournamentView{}, err
	}
	count++
	tv.JoinedCount = count
	pot := tv.EntryFee * int64(tv.MaxPlayers)
	tv.PrizePool = pot - (pot*int64(tv.RakeBps))/10000

	if err := tx.Commit(ctx); err != nil {
		return TournamentView{}, err
	}
	return tv, nil
}

func (r *PostgresRepository) GetAdminOverview(ctx context.Context) (AdminOverview, error) {
	ov := AdminOverview{FeatureFlags: make(map[string]bool)}
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM users WHERE is_bot = FALSE`).Scan(&ov.TotalUsers)
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM matches WHERE status IN ('waiting','escrowed','active')`).Scan(&ov.ActiveMatches)
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM matches WHERE status = 'finished'`).Scan(&ov.FinishedMatches)
	_ = r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM fraud_flags WHERE resolved = FALSE`).Scan(&ov.OpenFraudFlags)
	_ = r.pool.QueryRow(ctx, `SELECT COALESCE(balance, 0) FROM wallet_accounts WHERE owner_type='system' AND owner_id='house_rake' AND currency='COIN'`).Scan(&ov.TotalHouseRake)

	rows, err := r.pool.Query(ctx, `SELECT key, enabled FROM feature_flags ORDER BY key ASC`)
	if err != nil {
		return ov, err
	}
	defer rows.Close()
	for rows.Next() {
		var k string
		var v bool
		if err := rows.Scan(&k, &v); err != nil {
			return ov, err
		}
		ov.FeatureFlags[k] = v
	}
	return ov, rows.Err()
}

func (r *PostgresRepository) SetFeatureFlag(ctx context.Context, actorUserID, key string, enabled bool) error {
	if err := ValidateFlagKey(key); err != nil {
		return err
	}
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	tag, err := tx.Exec(ctx, `
		UPDATE feature_flags SET enabled = $2, updated_by = $3, updated_at = NOW()
		WHERE key = $1
	`, key, enabled, actorUserID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrFlagNotFound
	}
	payload, _ := json.Marshal(map[string]any{"key": key, "enabled": enabled})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, payload_json)
		VALUES ($1, 'set_feature_flag', 'feature_flag', $2, $3)
	`, actorUserID, key, payload); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *PostgresRepository) ListFraudFlags(ctx context.Context, onlyOpen bool, limit int) ([]FraudFlagView, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	query := `
		SELECT id, user_id, COALESCE(match_id::text, ''), flag_type, severity, details_json, resolved, created_at
		FROM fraud_flags
	`
	if onlyOpen {
		query += ` WHERE resolved = FALSE`
	}
	query += ` ORDER BY created_at DESC LIMIT $1`

	rows, err := r.pool.Query(ctx, query, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]FraudFlagView, 0)
	for rows.Next() {
		var fv FraudFlagView
		var raw []byte
		if err := rows.Scan(&fv.ID, &fv.UserID, &fv.MatchID, &fv.FlagType, &fv.Severity, &raw, &fv.Resolved, &fv.CreatedAt); err != nil {
			return nil, err
		}
		_ = json.Unmarshal(raw, &fv.Details)
		out = append(out, fv)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) ResolveFraudFlag(ctx context.Context, actorUserID, flagID string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `UPDATE fraud_flags SET resolved = TRUE WHERE id = $1`, flagID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, payload_json)
		VALUES ($1, 'resolve_fraud_flag', 'fraud_flag', $2, '{}'::jsonb)
	`, actorUserID, flagID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *PostgresRepository) GetMatchReplay(ctx context.Context, matchID string) (MatchReplayView, error) {
	var mv MatchReplayView
	err := r.pool.QueryRow(ctx, `
		SELECT id, status, currency, pot_total, rake_total, server_seed_hash, COALESCE(server_seed, '')
		FROM matches WHERE id = $1
	`, matchID).Scan(&mv.MatchID, &mv.Status, &mv.Currency, &mv.PotTotal, &mv.RakeTotal, &mv.ServerSeedHash, &mv.ServerSeed)
	if err != nil {
		return MatchReplayView{}, err
	}

	rows, err := r.pool.Query(ctx, `
		SELECT seq, event_type, actor_seat, payload, created_at
		FROM match_events WHERE match_id = $1 ORDER BY seq ASC
	`, matchID)
	if err != nil {
		return mv, err
	}
	defer rows.Close()

	mv.Events = make([]ReplayEventView, 0)
	for rows.Next() {
		var ev ReplayEventView
		var raw []byte
		if err := rows.Scan(&ev.Seq, &ev.EventType, &ev.ActorSeat, &raw, &ev.CreatedAt); err != nil {
			return mv, err
		}
		_ = json.Unmarshal(raw, &ev.Payload)
		mv.Events = append(mv.Events, ev)
	}
	return mv, rows.Err()
}

func (r *PostgresRepository) BanUser(ctx context.Context, actorUserID, targetUserID, reason string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	if _, err := tx.Exec(ctx, `UPDATE users SET is_banned = TRUE, updated_at = NOW() WHERE id = $1`, targetUserID); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, targetUserID); err != nil {
		return err
	}
	payload, _ := json.Marshal(map[string]any{"reason": reason})
	if _, err := tx.Exec(ctx, `
		INSERT INTO audit_logs (actor_user_id, action, target_type, target_id, payload_json)
		VALUES ($1, 'ban_user', 'user', $2, $3)
	`, actorUserID, targetUserID, payload); err != nil {
		return err
	}
	return tx.Commit(ctx)
}
