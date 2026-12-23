package social

import (
	"context"
	"errors"
	"time"
)

var (
	ErrItemNotFound       = errors.New("store item not found")
	ErrAlreadyOwned       = errors.New("item already owned")
	ErrNotOwned           = errors.New("item not owned")
	ErrInvalidUsername    = errors.New("invalid username")
	ErrSelfAction         = errors.New("cannot perform this action on yourself")
	ErrUserNotFound       = errors.New("user not found")
	ErrAlreadyReferred    = errors.New("referral code already redeemed")
	ErrInvalidReferral    = errors.New("invalid referral code")
	ErrFriendshipNotFound = errors.New("friend request not found")
)

type StoreItemView struct {
	ID             string `json:"id"`
	Category       string `json:"category"` // board | dice | token | emote | avatar
	Title          string `json:"title"`
	Currency       string `json:"currency"`
	Price          int64  `json:"price"`
	AssetBundleKey string `json:"asset_bundle_key,omitempty"`
	IsDefault      bool   `json:"is_default"`
	Owned          bool   `json:"owned"`
	Equipped       bool   `json:"equipped"`
}

type EquippedLoadout struct {
	BoardID string `json:"board_id"`
	DiceID  string `json:"dice_id"`
	TokenID string `json:"token_id"`
}

type FriendView struct {
	UserID      string    `json:"user_id"`
	Username    string    `json:"username"`
	DisplayName string    `json:"display_name"`
	AvatarID    string    `json:"avatar_id"`
	Status      string    `json:"status"` // pending_in | pending_out | accepted
	Since       time.Time `json:"since"`
}

type ReferralSummary struct {
	ReferralCode string `json:"referral_code"`
	InvitedCount int    `json:"invited_count"`
	TotalEarned  int64  `json:"total_earned"`
	RewardPerRef int64  `json:"reward_per_referral"`
}

type LeaderboardEntry struct {
	Rank        int    `json:"rank"`
	UserID      string `json:"user_id"`
	DisplayName string `json:"display_name"`
	AvatarID    string `json:"avatar_id"`
	Score       int64  `json:"score"`
}

type Repository interface {
	ListStoreItems(ctx context.Context, userID string) ([]StoreItemView, error)
	GetStoreItem(ctx context.Context, itemID string) (StoreItemView, error)
	IsItemOwned(ctx context.Context, userID, itemID string) (bool, error)
	GrantOwnedItem(ctx context.Context, userID, itemID string) error
	EquipItem(ctx context.Context, userID, itemID, category string) error
	GetEquippedLoadout(ctx context.Context, userID string) (EquippedLoadout, error)

	ListFriends(ctx context.Context, userID string) ([]FriendView, error)
	FindUserIDByUsername(ctx context.Context, username string) (string, error)
	UpsertFriendRequest(ctx context.Context, requesterID, targetID string) error
	AcceptFriendRequest(ctx context.Context, userID, requesterID string) error
	RemoveFriendship(ctx context.Context, userID, otherID string) error

	GetOrCreateReferralCode(ctx context.Context, userID string) (string, error)
	FindUserIDByReferralCode(ctx context.Context, code string) (string, error)
	HasRedeemedReferral(ctx context.Context, refereeID string) (bool, error)
	RecordReferral(ctx context.Context, referrerID, refereeID string, reward int64) error
	GetReferralStats(ctx context.Context, userID string) (count int, earned int64, err error)

	SavePushToken(ctx context.Context, userID, deviceID, pushToken string) error
	ListLeaderboardFallback(ctx context.Context, limit int) ([]LeaderboardEntry, error)
	ResolveUsersMeta(ctx context.Context, userIDs []string) (map[string]struct{ Name, Avatar string }, error)
}
