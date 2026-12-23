package social

import (
	"context"
	"crypto/rand"
	"errors"
	"fmt"
	"math/big"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const refAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (r *PostgresRepository) ListStoreItems(ctx context.Context, userID string) ([]StoreItemView, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT i.id, i.category, i.title, i.currency, i.price, COALESCE(i.asset_bundle_key, ''),
		       i.is_default,
		       (i.is_default OR ui.user_id IS NOT NULL) AS owned,
		       COALESCE(ui.equipped, FALSE) AS equipped
		FROM inventory_items i
		LEFT JOIN user_inventory ui ON ui.item_id = i.id AND ui.user_id = $1
		WHERE i.enabled = TRUE
		ORDER BY i.category ASC, i.price ASC, i.id ASC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]StoreItemView, 0)
	for rows.Next() {
		var v StoreItemView
		if err := rows.Scan(&v.ID, &v.Category, &v.Title, &v.Currency, &v.Price, &v.AssetBundleKey, &v.IsDefault, &v.Owned, &v.Equipped); err != nil {
			return nil, err
		}
		out = append(out, v)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) GetStoreItem(ctx context.Context, itemID string) (StoreItemView, error) {
	var v StoreItemView
	err := r.pool.QueryRow(ctx, `
		SELECT id, category, title, currency, price, COALESCE(asset_bundle_key, ''), is_default
		FROM inventory_items WHERE id = $1 AND enabled = TRUE
	`, itemID).Scan(&v.ID, &v.Category, &v.Title, &v.Currency, &v.Price, &v.AssetBundleKey, &v.IsDefault)
	if errors.Is(err, pgx.ErrNoRows) {
		return StoreItemView{}, ErrItemNotFound
	}
	return v, err
}

func (r *PostgresRepository) IsItemOwned(ctx context.Context, userID, itemID string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM user_inventory WHERE user_id = $1 AND item_id = $2)`, userID, itemID).Scan(&exists)
	return exists, err
}

func (r *PostgresRepository) GrantOwnedItem(ctx context.Context, userID, itemID string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO user_inventory (user_id, item_id, equipped)
		VALUES ($1, $2, FALSE)
		ON CONFLICT (user_id, item_id) DO NOTHING
	`, userID, itemID)
	return err
}

func (r *PostgresRepository) EquipItem(ctx context.Context, userID, itemID, category string) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer func() { _ = tx.Rollback(ctx) }()

	// Unequip siblings in the same category.
	if _, err := tx.Exec(ctx, `
		UPDATE user_inventory ui
		SET equipped = FALSE
		FROM inventory_items i
		WHERE ui.item_id = i.id AND ui.user_id = $1 AND i.category = $2
	`, userID, category); err != nil {
		return err
	}
	if _, err := tx.Exec(ctx, `
		INSERT INTO user_inventory (user_id, item_id, equipped)
		VALUES ($1, $2, TRUE)
		ON CONFLICT (user_id, item_id) DO UPDATE SET equipped = TRUE
	`, userID, itemID); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

func (r *PostgresRepository) GetEquippedLoadout(ctx context.Context, userID string) (EquippedLoadout, error) {
	loadout := EquippedLoadout{
		BoardID: "board_royal_wood",
		DiceID:  "dice_gold_ivory",
		TokenID: "token_crown_v1",
	}
	rows, err := r.pool.Query(ctx, `
		SELECT i.category, i.id
		FROM user_inventory ui
		JOIN inventory_items i ON i.id = ui.item_id
		WHERE ui.user_id = $1 AND ui.equipped = TRUE
	`, userID)
	if err != nil {
		return loadout, err
	}
	defer rows.Close()
	for rows.Next() {
		var cat, id string
		if err := rows.Scan(&cat, &id); err != nil {
			return loadout, err
		}
		switch cat {
		case "board":
			loadout.BoardID = id
		case "dice":
			loadout.DiceID = id
		case "token":
			loadout.TokenID = id
		}
	}
	return loadout, rows.Err()
}

func (r *PostgresRepository) ListFriends(ctx context.Context, userID string) ([]FriendView, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT u.id, u.username, u.display_name, u.avatar_id,
		       CASE
		         WHEN f.status = 'accepted' THEN 'accepted'
		         WHEN f.user_id = $1 THEN 'pending_out'
		         ELSE 'pending_in'
		       END AS rel_status,
		       f.created_at
		FROM friendships f
		JOIN users u ON u.id = CASE WHEN f.user_id = $1 THEN f.friend_id ELSE f.user_id END
		WHERE (f.user_id = $1 OR f.friend_id = $1) AND f.status IN ('pending', 'accepted')
		ORDER BY f.created_at DESC
	`, userID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]FriendView, 0)
	for rows.Next() {
		var fv FriendView
		if err := rows.Scan(&fv.UserID, &fv.Username, &fv.DisplayName, &fv.AvatarID, &fv.Status, &fv.Since); err != nil {
			return nil, err
		}
		out = append(out, fv)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) FindUserIDByUsername(ctx context.Context, username string) (string, error) {
	var id string
	err := r.pool.QueryRow(ctx, `SELECT id FROM users WHERE LOWER(username) = LOWER($1) AND is_bot = FALSE`, username).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrUserNotFound
	}
	return id, err
}

func (r *PostgresRepository) UpsertFriendRequest(ctx context.Context, requesterID, targetID string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO friendships (user_id, friend_id, status)
		VALUES ($1, $2, 'pending')
		ON CONFLICT (user_id, friend_id) DO NOTHING
	`, requesterID, targetID)
	return err
}

func (r *PostgresRepository) AcceptFriendRequest(ctx context.Context, userID, requesterID string) error {
	tag, err := r.pool.Exec(ctx, `
		UPDATE friendships SET status = 'accepted'
		WHERE user_id = $1 AND friend_id = $2 AND status = 'pending'
	`, requesterID, userID)
	if err != nil {
		return err
	}
	if tag.RowsAffected() == 0 {
		return ErrFriendshipNotFound
	}
	return nil
}

func (r *PostgresRepository) RemoveFriendship(ctx context.Context, userID, otherID string) error {
	_, err := r.pool.Exec(ctx, `
		DELETE FROM friendships
		WHERE (user_id = $1 AND friend_id = $2) OR (user_id = $2 AND friend_id = $1)
	`, userID, otherID)
	return err
}

func (r *PostgresRepository) GetOrCreateReferralCode(ctx context.Context, userID string) (string, error) {
	var code *string
	if err := r.pool.QueryRow(ctx, `SELECT referral_code FROM users WHERE id = $1`, userID).Scan(&code); err != nil {
		return "", err
	}
	if code != nil && *code != "" {
		return *code, nil
	}
	newCode := generateRefCode()
	_, err := r.pool.Exec(ctx, `UPDATE users SET referral_code = $2 WHERE id = $1 AND referral_code IS NULL`, userID, newCode)
	if err != nil {
		return "", err
	}
	return newCode, nil
}

func (r *PostgresRepository) FindUserIDByReferralCode(ctx context.Context, code string) (string, error) {
	var id string
	err := r.pool.QueryRow(ctx, `SELECT id FROM users WHERE UPPER(referral_code) = UPPER($1)`, code).Scan(&id)
	if errors.Is(err, pgx.ErrNoRows) {
		return "", ErrInvalidReferral
	}
	return id, err
}

func (r *PostgresRepository) HasRedeemedReferral(ctx context.Context, refereeID string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, `SELECT EXISTS(SELECT 1 FROM referrals WHERE referee_id = $1)`, refereeID).Scan(&exists)
	return exists, err
}

func (r *PostgresRepository) RecordReferral(ctx context.Context, referrerID, refereeID string, reward int64) error {
	id, err := uuid.NewV7()
	if err != nil {
		return err
	}
	_, err = r.pool.Exec(ctx, `
		INSERT INTO referrals (id, referrer_id, referee_id, reward_amount)
		VALUES ($1, $2, $3, $4)
	`, id.String(), referrerID, refereeID, reward)
	return err
}

func (r *PostgresRepository) GetReferralStats(ctx context.Context, userID string) (int, int64, error) {
	var count int
	var earned int64
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*), COALESCE(SUM(reward_amount), 0)
		FROM referrals WHERE referrer_id = $1
	`, userID).Scan(&count, &earned)
	return count, earned, err
}

func (r *PostgresRepository) SavePushToken(ctx context.Context, userID, deviceID, pushToken string) error {
	_, err := r.pool.Exec(ctx, `
		UPDATE user_devices SET push_token = $3, last_seen_at = NOW()
		WHERE user_id = $1 AND device_id = $2
	`, userID, deviceID, pushToken)
	return err
}

func (r *PostgresRepository) ListLeaderboardFallback(ctx context.Context, limit int) ([]LeaderboardEntry, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT u.id, u.display_name, u.avatar_id, COALESCE(SUM(mp.payout_amount), 0) AS score
		FROM users u
		LEFT JOIN match_players mp ON mp.user_id = u.id
		WHERE u.is_bot = FALSE
		GROUP BY u.id, u.display_name, u.avatar_id
		ORDER BY score DESC, u.created_at ASC
		LIMIT $1
	`, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	out := make([]LeaderboardEntry, 0)
	rank := 1
	for rows.Next() {
		var e LeaderboardEntry
		if err := rows.Scan(&e.UserID, &e.DisplayName, &e.AvatarID, &e.Score); err != nil {
			return nil, err
		}
		e.Rank = rank
		rank++
		out = append(out, e)
	}
	return out, rows.Err()
}

func (r *PostgresRepository) ResolveUsersMeta(ctx context.Context, userIDs []string) (map[string]struct{ Name, Avatar string }, error) {
	out := make(map[string]struct{ Name, Avatar string }, len(userIDs))
	if len(userIDs) == 0 {
		return out, nil
	}
	rows, err := r.pool.Query(ctx, `SELECT id, display_name, avatar_id FROM users WHERE id = ANY($1::uuid[])`, userIDs)
	if err != nil {
		return out, err
	}
	defer rows.Close()
	for rows.Next() {
		var id, name, av string
		if err := rows.Scan(&id, &name, &av); err != nil {
			return out, err
		}
		out[id] = struct{ Name, Avatar string }{Name: name, Avatar: av}
	}
	return out, rows.Err()
}

func generateRefCode() string {
	b := make([]byte, 8)
	max := big.NewInt(int64(len(refAlphabet)))
	for i := range b {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return fmt.Sprintf("LUDO%04d", i)
		}
		b[i] = refAlphabet[n.Int64()]
	}
	return string(b)
}
