package realtime

import (
	"context"
	"encoding/json"
	"errors"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"mobile-ludo/backend/internal/game"
	"mobile-ludo/backend/internal/wallet"
)

type MatchConfig struct {
	ID               string
	Slug             string
	Title            string
	Mode             game.Mode
	PlayerCount      int
	TokensPerPlayer  int
	Currency         wallet.Currency
	EntryFee         int64
	RakeBps          int
	TurnTimeoutSec   int
	MaxMissedTurns   int
	RequireSixToExit bool
	QuickFirstWins   bool
	AllowBots        bool
	Enabled          bool
}

func (c MatchConfig) ToRules() game.RulesConfig {
	return game.RulesConfig{
		Mode:               c.Mode,
		TokensPerPlayer:    c.TokensPerPlayer,
		RequireSixToExit:   c.RequireSixToExit,
		TripleSixPenalty:   true,
		ExtraTurnOnSix:     true,
		ExtraTurnOnCapture: true,
		ExtraTurnOnHome:    true,
		QuickFirstWins:     c.QuickFirstWins,
		OneKillWins:        c.Mode == game.ModeOneKillWin,
		TeamUp:             c.Mode == game.ModeTeamUpClassic || c.Mode == game.ModeTeamUpQuick,
	}
}

type MatchPlayerRecord struct {
	Seat          int
	UserID        string
	IsBot         bool
	EntryPaid     int64
	SourceBuckets wallet.BucketSplit
	FinishRank    int
	PayoutAmount  int64
	Status        string
}

type MatchRecord struct {
	ID             string
	ConfigID       string
	RoomCode       string
	IsPrivate      bool
	Status         string // waiting | escrowed | active | finished | aborted | refunded
	Currency       wallet.Currency
	EntryFee       int64
	PotTotal       int64
	RakeTotal      int64
	ServerSeedHash string
	ServerSeed     string
	GameNodeID     string
	EscrowTxID     string
	SettlementTxID string
	WinnerUserID   string
	Players        []MatchPlayerRecord
	UpdatedAt      time.Time
}

type MatchEventRecord struct {
	MatchID   string
	Seq       uint64
	EventType string
	ActorSeat *int
	Payload   any
}

type MatchRepository interface {
	GetMatchConfig(ctx context.Context, configID string) (MatchConfig, error)
	EnsureBotUser(ctx context.Context, botUserID, displayName string) error
	CreateMatch(ctx context.Context, rec MatchRecord) error
	AppendEvent(ctx context.Context, evt MatchEventRecord) error
	FinalizeMatch(ctx context.Context, matchID, status, serverSeed, settlementTxID, winnerUserID string, rakeTotal int64, rankings []game.Ranking, payouts map[string]int64) error
	ListStaleEscrowedMatches(ctx context.Context, olderThan time.Time, limit int) ([]MatchRecord, error)
	MarkMatchRefunded(ctx context.Context, matchID string) error
}

// PostgresMatchRepository persists authoritative matches and event logs in PostgreSQL.
type PostgresMatchRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresMatchRepository(pool *pgxpool.Pool) *PostgresMatchRepository {
	return &PostgresMatchRepository{pool: pool}
}

func (r *PostgresMatchRepository) GetMatchConfig(ctx context.Context, configID string) (MatchConfig, error) {
	var c MatchConfig
	var mode, cur string
	err := r.pool.QueryRow(ctx, `
		SELECT id, slug, title, mode, player_count, tokens_per_player, currency,
		       entry_fee, rake_bps, turn_timeout_sec, max_missed_turns,
		       require_six_to_exit, quick_first_wins, allow_bots, enabled
		FROM match_configs
		WHERE id = $1
	`, configID).Scan(
		&c.ID, &c.Slug, &c.Title, &mode, &c.PlayerCount, &c.TokensPerPlayer, &cur,
		&c.EntryFee, &c.RakeBps, &c.TurnTimeoutSec, &c.MaxMissedTurns,
		&c.RequireSixToExit, &c.QuickFirstWins, &c.AllowBots, &c.Enabled,
	)
	if err != nil {
		return MatchConfig{}, err
	}
	c.Mode = game.Mode(mode)
	c.Currency = wallet.Currency(cur)
	return c, nil
}

func (r *PostgresMatchRepository) EnsureBotUser(ctx context.Context, botUserID, displayName string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO users (id, username, display_name, avatar_id, auth_provider, is_bot)
		VALUES ($1, $2, $3, 'bot_1', 'guest', TRUE)
		ON CONFLICT (id) DO NOTHING
	`, botUserID, "bot_"+botUserID[len(botUserID)-8:], displayName)
	return err
}

func (r *PostgresMatchRepository) CreateMatch(ctx context.Context, rec MatchRecord) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var roomCode, escrowTx any
	if rec.RoomCode != "" {
		roomCode = rec.RoomCode
	}
	if rec.EscrowTxID != "" {
		escrowTx = rec.EscrowTxID
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO matches (id, config_id, room_code, is_private, status, currency, entry_fee, pot_total, server_seed_hash, game_node_id, escrow_tx_id, started_at)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, NOW())
	`, rec.ID, rec.ConfigID, roomCode, rec.IsPrivate, rec.Status, string(rec.Currency),
		rec.EntryFee, rec.PotTotal, rec.ServerSeedHash, rec.GameNodeID, escrowTx)
	if err != nil {
		return err
	}

	for _, p := range rec.Players {
		splitsJSON, err := json.Marshal(p.SourceBuckets)
		if err != nil {
			return err
		}
		if len(splitsJSON) == 0 || string(splitsJSON) == "null" {
			splitsJSON = []byte("{}")
		}
		_, err = tx.Exec(ctx, `
			INSERT INTO match_players (match_id, seat, user_id, is_bot, entry_paid, source_buckets_json, status)
			VALUES ($1, $2, $3, $4, $5, $6, 'active')
		`, rec.ID, p.Seat, p.UserID, p.IsBot, p.EntryPaid, splitsJSON)
		if err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (r *PostgresMatchRepository) AppendEvent(ctx context.Context, evt MatchEventRecord) error {
	payloadBytes, err := json.Marshal(evt.Payload)
	if err != nil {
		return err
	}
	_, err = r.pool.Exec(ctx, `
		INSERT INTO match_events (match_id, seq, event_type, actor_seat, payload)
		VALUES ($1, $2, $3, $4, $5)
		ON CONFLICT (match_id, seq) DO NOTHING
	`, evt.MatchID, evt.Seq, evt.EventType, evt.ActorSeat, payloadBytes)
	return err
}

func (r *PostgresMatchRepository) FinalizeMatch(ctx context.Context, matchID, status, serverSeed, settlementTxID, winnerUserID string, rakeTotal int64, rankings []game.Ranking, payouts map[string]int64) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var settleVal, winnerVal any
	if settlementTxID != "" {
		settleVal = settlementTxID
	}
	if winnerUserID != "" {
		winnerVal = winnerUserID
	}
	_, err = tx.Exec(ctx, `
		UPDATE matches
		SET status = $2,
		    server_seed = $3,
		    settlement_tx_id = $4,
		    winner_user_id = $5,
		    rake_total = $6,
		    ended_at = NOW(),
		    updated_at = NOW()
		WHERE id = $1
	`, matchID, status, serverSeed, settleVal, winnerVal, rakeTotal)
	if err != nil {
		return err
	}

	for _, rk := range rankings {
		payout := payouts[rk.UserID]
		_, err = tx.Exec(ctx, `
			UPDATE match_players
			SET finish_rank = $3, payout_amount = $4, status = $5
			WHERE match_id = $1 AND seat = $2
		`, matchID, rk.Seat, rk.Rank, payout, string(rk.Status))
		if err != nil {
			return err
		}
	}
	return tx.Commit(ctx)
}

func (r *PostgresMatchRepository) ListStaleEscrowedMatches(ctx context.Context, olderThan time.Time, limit int) ([]MatchRecord, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT id, config_id, currency, entry_fee, pot_total, status, updated_at
		FROM matches
		WHERE status IN ('escrowed', 'active') AND pot_total > 0 AND updated_at < $1
		ORDER BY updated_at ASC
		LIMIT $2
	`, olderThan, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var out []MatchRecord
	for rows.Next() {
		var rec MatchRecord
		var cur string
		if err := rows.Scan(&rec.ID, &rec.ConfigID, &cur, &rec.EntryFee, &rec.PotTotal, &rec.Status, &rec.UpdatedAt); err != nil {
			return nil, err
		}
		rec.Currency = wallet.Currency(cur)
		out = append(out, rec)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}

	for i := range out {
		pRows, err := r.pool.Query(ctx, `
			SELECT seat, user_id, is_bot, entry_paid, source_buckets_json
			FROM match_players WHERE match_id = $1 AND entry_paid > 0
		`, out[i].ID)
		if err != nil {
			return nil, err
		}
		for pRows.Next() {
			var mp MatchPlayerRecord
			var rawSplits []byte
			if err := pRows.Scan(&mp.Seat, &mp.UserID, &mp.IsBot, &mp.EntryPaid, &rawSplits); err != nil {
				pRows.Close()
				return nil, err
			}
			_ = json.Unmarshal(rawSplits, &mp.SourceBuckets)
			out[i].Players = append(out[i].Players, mp)
		}
		pRows.Close()
	}
	return out, nil
}

func (r *PostgresMatchRepository) MarkMatchRefunded(ctx context.Context, matchID string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE matches SET status = 'refunded', ended_at = NOW(), updated_at = NOW()
		WHERE id = $1 AND status IN ('escrowed', 'active')
	`, matchID)
	return err
}

// MemoryMatchRepository is a thread-safe in-memory match store for tests & load testing.
type MemoryMatchRepository struct {
	mu      sync.Mutex
	configs map[string]MatchConfig
	matches map[string]MatchRecord
	events  map[string][]MatchEventRecord
}

func NewMemoryMatchRepository(configs ...MatchConfig) *MemoryMatchRepository {
	cfgMap := make(map[string]MatchConfig, len(configs))
	for _, c := range configs {
		cfgMap[c.ID] = c
	}
	return &MemoryMatchRepository{
		configs: cfgMap,
		matches: make(map[string]MatchRecord),
		events:  make(map[string][]MatchEventRecord),
	}
}

func (m *MemoryMatchRepository) GetMatchConfig(_ context.Context, configID string) (MatchConfig, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	c, ok := m.configs[configID]
	if !ok {
		return MatchConfig{}, pgx.ErrNoRows
	}
	return c, nil
}

func (m *MemoryMatchRepository) EnsureBotUser(context.Context, string, string) error { return nil }

func (m *MemoryMatchRepository) CreateMatch(_ context.Context, rec MatchRecord) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if rec.UpdatedAt.IsZero() {
		rec.UpdatedAt = time.Now().UTC()
	}
	m.matches[rec.ID] = rec
	return nil
}

func (m *MemoryMatchRepository) AppendEvent(_ context.Context, evt MatchEventRecord) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.events[evt.MatchID] = append(m.events[evt.MatchID], evt)
	return nil
}

func (m *MemoryMatchRepository) FinalizeMatch(_ context.Context, matchID, status, serverSeed, settlementTxID, winnerUserID string, rakeTotal int64, _ []game.Ranking, _ map[string]int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	rec, ok := m.matches[matchID]
	if !ok {
		return errors.New("match not found")
	}
	rec.Status = status
	rec.ServerSeed = serverSeed
	rec.SettlementTxID = settlementTxID
	rec.WinnerUserID = winnerUserID
	rec.RakeTotal = rakeTotal
	rec.UpdatedAt = time.Now().UTC()
	m.matches[matchID] = rec
	return nil
}

func (m *MemoryMatchRepository) ListStaleEscrowedMatches(_ context.Context, olderThan time.Time, limit int) ([]MatchRecord, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []MatchRecord
	for _, rec := range m.matches {
		if (rec.Status == "escrowed" || rec.Status == "active") && rec.PotTotal > 0 && rec.UpdatedAt.Before(olderThan) {
			out = append(out, rec)
			if len(out) >= limit {
				break
			}
		}
	}
	return out, nil
}

func (m *MemoryMatchRepository) MarkMatchRefunded(_ context.Context, matchID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	rec, ok := m.matches[matchID]
	if !ok {
		return nil
	}
	rec.Status = "refunded"
	rec.UpdatedAt = time.Now().UTC()
	m.matches[matchID] = rec
	return nil
}

func (m *MemoryMatchRepository) GetMatch(matchID string) (MatchRecord, bool) {
	m.mu.Lock()
	defer m.mu.Unlock()
	rec, ok := m.matches[matchID]
	return rec, ok
}
