package auth

import (
	"context"
	"errors"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresRepository stores users, devices, and rotating sessions in PostgreSQL.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) CreateGuestUser(ctx context.Context, user User, dev DeviceInput) (User, error) {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return User{}, err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	err = tx.QueryRow(ctx, `
		INSERT INTO users (id, username, display_name, avatar_id, auth_provider, kyc_status, role)
		VALUES ($1, $2, $3, $4, 'guest', 'unverified', 'player')
		RETURNING id, username, display_name, avatar_id, auth_provider, kyc_status, role, is_banned, last_daily_claim_at, created_at
	`, user.ID, user.Username, user.DisplayName, user.AvatarID).Scan(
		&user.ID, &user.Username, &user.DisplayName, &user.AvatarID,
		&user.AuthProvider, &user.KYCStatus, &user.Role, &user.IsBanned,
		&user.LastDailyClaimAt, &user.CreatedAt,
	)
	if err != nil {
		return User{}, err
	}

	devUUID, err := uuid.NewV7()
	if err != nil {
		return User{}, err
	}
	var ipVal any
	if dev.IP != "" {
		ipVal = dev.IP
	}
	_, err = tx.Exec(ctx, `
		INSERT INTO user_devices (id, user_id, device_id, platform, device_model, app_version, last_ip)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (user_id, device_id) DO UPDATE SET
			platform = EXCLUDED.platform,
			device_model = EXCLUDED.device_model,
			app_version = EXCLUDED.app_version,
			last_ip = EXCLUDED.last_ip,
			last_seen_at = NOW()
	`, devUUID.String(), user.ID, dev.DeviceID, dev.Platform, dev.DeviceModel, dev.AppVersion, ipVal)
	if err != nil {
		return User{}, err
	}

	if err := tx.Commit(ctx); err != nil {
		return User{}, err
	}
	return user, nil
}

func (r *PostgresRepository) GetUserByID(ctx context.Context, userID string) (User, error) {
	var u User
	err := r.pool.QueryRow(ctx, `
		SELECT id, username, display_name, avatar_id, auth_provider, kyc_status, role, is_banned, last_daily_claim_at, created_at
		FROM users WHERE id = $1
	`, userID).Scan(
		&u.ID, &u.Username, &u.DisplayName, &u.AvatarID,
		&u.AuthProvider, &u.KYCStatus, &u.Role, &u.IsBanned,
		&u.LastDailyClaimAt, &u.CreatedAt,
	)
	return u, err
}

func (r *PostgresRepository) CreateSession(ctx context.Context, sess Session) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO sessions (id, user_id, device_id, refresh_token_hash, expires_at)
		VALUES ($1, $2, $3, $4, $5)
	`, sess.ID, sess.UserID, sess.DeviceID, sess.RefreshTokenHash, sess.ExpiresAt)
	return err
}

func (r *PostgresRepository) GetSessionByRefreshHash(ctx context.Context, hash string) (Session, error) {
	var s Session
	err := r.pool.QueryRow(ctx, `
		SELECT id, user_id, device_id, refresh_token_hash, expires_at, revoked_at
		FROM sessions WHERE refresh_token_hash = $1
	`, hash).Scan(&s.ID, &s.UserID, &s.DeviceID, &s.RefreshTokenHash, &s.ExpiresAt, &s.RevokedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return Session{}, ErrInvalidRefresh
	}
	return s, err
}

func (r *PostgresRepository) RevokeSession(ctx context.Context, sessionID string) error {
	_, err := r.pool.Exec(ctx, `UPDATE sessions SET revoked_at = NOW() WHERE id = $1 AND revoked_at IS NULL`, sessionID)
	return err
}

func (r *PostgresRepository) RevokeAllUserSessions(ctx context.Context, userID string) error {
	_, err := r.pool.Exec(ctx, `UPDATE sessions SET revoked_at = NOW() WHERE user_id = $1 AND revoked_at IS NULL`, userID)
	return err
}

func (r *PostgresRepository) UpsertDevice(ctx context.Context, userID string, dev DeviceInput) error {
	devUUID, err := uuid.NewV7()
	if err != nil {
		return err
	}
	var ipVal any
	if dev.IP != "" {
		ipVal = dev.IP
	}
	_, err = r.pool.Exec(ctx, `
		INSERT INTO user_devices (id, user_id, device_id, platform, device_model, app_version, last_ip)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		ON CONFLICT (user_id, device_id) DO UPDATE SET
			platform = EXCLUDED.platform,
			last_ip = EXCLUDED.last_ip,
			last_seen_at = NOW()
	`, devUUID.String(), userID, dev.DeviceID, dev.Platform, dev.DeviceModel, dev.AppVersion, ipVal)
	return err
}

// MemoryRepository is a thread-safe in-memory auth store for unit/HTTP tests.
type MemoryRepository struct {
	mu          sync.Mutex
	users       map[string]User
	sessions    map[string]Session
	refreshHash map[string]string // hash -> sessionID
}

func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{
		users:       make(map[string]User),
		sessions:    make(map[string]Session),
		refreshHash: make(map[string]string),
	}
}

func (m *MemoryRepository) CreateGuestUser(_ context.Context, user User, _ DeviceInput) (User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.users[user.ID] = user
	return user, nil
}

func (m *MemoryRepository) GetUserByID(_ context.Context, userID string) (User, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	u, ok := m.users[userID]
	if !ok {
		return User{}, ErrUnauthorized
	}
	return u, nil
}

func (m *MemoryRepository) CreateSession(_ context.Context, sess Session) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.sessions[sess.ID] = sess
	m.refreshHash[sess.RefreshTokenHash] = sess.ID
	return nil
}

func (m *MemoryRepository) GetSessionByRefreshHash(_ context.Context, hash string) (Session, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	sid, ok := m.refreshHash[hash]
	if !ok {
		return Session{}, ErrInvalidRefresh
	}
	return m.sessions[sid], nil
}

func (m *MemoryRepository) RevokeSession(_ context.Context, sessionID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	s, ok := m.sessions[sessionID]
	if !ok {
		return nil
	}
	now := time.Now().UTC()
	s.RevokedAt = &now
	m.sessions[sessionID] = s
	return nil
}

func (m *MemoryRepository) RevokeAllUserSessions(_ context.Context, userID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	now := time.Now().UTC()
	for id, s := range m.sessions {
		if s.UserID == userID && s.RevokedAt == nil {
			s.RevokedAt = &now
			m.sessions[id] = s
		}
	}
	return nil
}

func (m *MemoryRepository) UpsertDevice(context.Context, string, DeviceInput) error { return nil }
