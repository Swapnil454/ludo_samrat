package social

import (
	"context"
	"fmt"
	"regexp"
	"strings"

	"github.com/redis/go-redis/v9"

	"mobile-ludo/backend/internal/wallet"
)

const ReferralRewardCoins int64 = 500

var (
	safeUsernameRegex = regexp.MustCompile(`^[a-zA-Z0-9_]{3,32}$`)
	safeRefCodeRegex  = regexp.MustCompile(`^[A-Z0-9]{6,12}$`)
	safeItemIDRegex   = regexp.MustCompile(`^[a-z0-9_]{3,64}$`)
)

type Service struct {
	repo   Repository
	wallet *wallet.Service
	rdb    *redis.Client
}

func NewService(repo Repository, walletSvc *wallet.Service, rdb *redis.Client) *Service {
	return &Service{
		repo:   repo,
		wallet: walletSvc,
		rdb:    rdb,
	}
}

func (s *Service) ListStore(ctx context.Context, userID string) ([]StoreItemView, EquippedLoadout, error) {
	items, err := s.repo.ListStoreItems(ctx, userID)
	if err != nil {
		return nil, EquippedLoadout{}, err
	}
	loadout, err := s.repo.GetEquippedLoadout(ctx, userID)
	if err != nil {
		return nil, EquippedLoadout{}, err
	}
	return items, loadout, nil
}

func (s *Service) BuyItem(ctx context.Context, userID, itemID string) (StoreItemView, wallet.UserBalances, error) {
	itemID = strings.TrimSpace(itemID)
	if !safeItemIDRegex.MatchString(itemID) {
		return StoreItemView{}, wallet.UserBalances{}, ErrItemNotFound
	}
	item, err := s.repo.GetStoreItem(ctx, itemID)
	if err != nil {
		return StoreItemView{}, wallet.UserBalances{}, ErrItemNotFound
	}
	if item.IsDefault {
		return item, wallet.UserBalances{}, ErrAlreadyOwned
	}
	owned, err := s.repo.IsItemOwned(ctx, userID, itemID)
	if err != nil {
		return StoreItemView{}, wallet.UserBalances{}, err
	}
	if owned {
		return StoreItemView{}, wallet.UserBalances{}, ErrAlreadyOwned
	}

	cur := wallet.Currency(item.Currency)
	if item.Price > 0 && s.wallet != nil {
		// Debit player following priority bonus -> deposit -> winnings atomically.
		bal, err := s.wallet.GetUserBalances(ctx, userID, cur)
		if err != nil {
			return StoreItemView{}, wallet.UserBalances{}, err
		}
		if bal.Total < item.Price {
			return StoreItemView{}, bal, wallet.ErrInsufficientBalance
		}
		postings := make([]wallet.Posting, 0, 4)
		remaining := item.Price
		for _, b := range []struct {
			bucket wallet.Bucket
			avail  int64
		}{
			{wallet.BucketBonus, bal.Bonus},
			{wallet.BucketDeposit, bal.Deposit},
			{wallet.BucketWinnings, bal.Winnings},
		} {
			if remaining > 0 && b.avail > 0 {
				take := min(remaining, b.avail)
				postings = append(postings, wallet.Posting{
					Account:      wallet.UserAccount(userID, cur, b.bucket),
					AmountSigned: -take,
				})
				remaining -= take
			}
		}
		postings = append(postings, wallet.Posting{
			Account:      wallet.SystemAccount("house_rake", cur, wallet.BucketHouseRake),
			AmountSigned: item.Price,
		})
		if _, err := s.wallet.Transfer(ctx, wallet.TransferRequest{
			TxType:         wallet.TxStorePurchase,
			Currency:       cur,
			ReferenceType:  "store_item",
			ReferenceID:    itemID,
			IdempotencyKey: fmt.Sprintf("store:%s:%s", userID, itemID),
			Postings:       postings,
		}); err != nil {
			return StoreItemView{}, wallet.UserBalances{}, err
		}
	}

	if err := s.repo.GrantOwnedItem(ctx, userID, itemID); err != nil {
		return StoreItemView{}, wallet.UserBalances{}, err
	}
	item.Owned = true
	newBal, _ := s.wallet.GetUserBalances(ctx, userID, cur)
	return item, newBal, nil
}

func (s *Service) EquipItem(ctx context.Context, userID, itemID string) (EquippedLoadout, error) {
	itemID = strings.TrimSpace(itemID)
	if !safeItemIDRegex.MatchString(itemID) {
		return EquippedLoadout{}, ErrItemNotFound
	}
	item, err := s.repo.GetStoreItem(ctx, itemID)
	if err != nil {
		return EquippedLoadout{}, ErrItemNotFound
	}
	if !item.IsDefault {
		owned, err := s.repo.IsItemOwned(ctx, userID, itemID)
		if err != nil {
			return EquippedLoadout{}, err
		}
		if !owned {
			return EquippedLoadout{}, ErrNotOwned
		}
	}
	if err := s.repo.EquipItem(ctx, userID, item.ID, item.Category); err != nil {
		return EquippedLoadout{}, err
	}
	return s.repo.GetEquippedLoadout(ctx, userID)
}

func (s *Service) ListFriends(ctx context.Context, userID string) ([]FriendView, error) {
	return s.repo.ListFriends(ctx, userID)
}

func (s *Service) SendFriendRequest(ctx context.Context, requesterID, username string) error {
	username = strings.TrimSpace(username)
	if !safeUsernameRegex.MatchString(username) {
		return ErrInvalidUsername
	}
	targetID, err := s.repo.FindUserIDByUsername(ctx, username)
	if err != nil {
		return ErrUserNotFound
	}
	if targetID == requesterID {
		return ErrSelfAction
	}
	return s.repo.UpsertFriendRequest(ctx, requesterID, targetID)
}

func (s *Service) AcceptFriendRequest(ctx context.Context, userID, requesterID string) error {
	if requesterID == "" || requesterID == userID {
		return ErrSelfAction
	}
	return s.repo.AcceptFriendRequest(ctx, userID, requesterID)
}

func (s *Service) RemoveFriend(ctx context.Context, userID, otherID string) error {
	if otherID == "" || otherID == userID {
		return ErrSelfAction
	}
	return s.repo.RemoveFriendship(ctx, userID, otherID)
}

func (s *Service) GetReferralSummary(ctx context.Context, userID string) (ReferralSummary, error) {
	code, err := s.repo.GetOrCreateReferralCode(ctx, userID)
	if err != nil {
		return ReferralSummary{}, err
	}
	count, earned, err := s.repo.GetReferralStats(ctx, userID)
	if err != nil {
		return ReferralSummary{}, err
	}
	return ReferralSummary{
		ReferralCode: code,
		InvitedCount: count,
		TotalEarned:  earned,
		RewardPerRef: ReferralRewardCoins,
	}, nil
}

func (s *Service) RedeemReferral(ctx context.Context, refereeID, code string) (int64, error) {
	norm := strings.ToUpper(strings.TrimSpace(code))
	if !safeRefCodeRegex.MatchString(norm) {
		return 0, ErrInvalidReferral
	}
	already, err := s.repo.HasRedeemedReferral(ctx, refereeID)
	if err != nil {
		return 0, err
	}
	if already {
		return 0, ErrAlreadyReferred
	}
	referrerID, err := s.repo.FindUserIDByReferralCode(ctx, norm)
	if err != nil {
		return 0, ErrInvalidReferral
	}
	if referrerID == refereeID {
		return 0, ErrSelfAction
	}

	if err := s.repo.RecordReferral(ctx, referrerID, refereeID, ReferralRewardCoins); err != nil {
		return 0, err
	}
	if s.wallet != nil {
		_, _ = s.wallet.GrantBonus(ctx, wallet.TxReferralBonus, referrerID, wallet.CurrencyCOIN, ReferralRewardCoins, "referral", refereeID, "ref:referrer:"+refereeID)
		_, _ = s.wallet.GrantBonus(ctx, wallet.TxReferralBonus, refereeID, wallet.CurrencyCOIN, ReferralRewardCoins, "referral", referrerID, "ref:referee:"+refereeID)
	}
	return ReferralRewardCoins, nil
}

func (s *Service) RegisterPushToken(ctx context.Context, userID, deviceID, pushToken string) error {
	pushToken = strings.TrimSpace(pushToken)
	if len(pushToken) < 10 || len(pushToken) > 512 {
		return fmt.Errorf("invalid push token length")
	}
	return s.repo.SavePushToken(ctx, userID, deviceID, pushToken)
}

func (s *Service) RecordMatchWinLeaderboard(ctx context.Context, userID string, prize int64) {
	if s.rdb == nil || prize <= 0 {
		return
	}
	_ = s.rdb.ZIncrBy(ctx, "lb:weekly:COIN", float64(prize), userID).Err()
	_ = s.rdb.ZIncrBy(ctx, "lb:alltime:COIN", float64(prize), userID).Err()
}

func (s *Service) GetLeaderboard(ctx context.Context, period string, limit int) ([]LeaderboardEntry, error) {
	if limit <= 0 || limit > 100 {
		limit = 25
	}
	if period != "alltime" {
		period = "weekly"
	}
	if s.rdb != nil {
		zs, err := s.rdb.ZRevRangeWithScores(ctx, "lb:"+period+":COIN", 0, int64(limit-1)).Result()
		if err == nil && len(zs) > 0 {
			ids := make([]string, 0, len(zs))
			for _, z := range zs {
				if id, ok := z.Member.(string); ok {
					ids = append(ids, id)
				}
			}
			meta, _ := s.repo.ResolveUsersMeta(ctx, ids)
			out := make([]LeaderboardEntry, 0, len(zs))
			for i, z := range zs {
				id, _ := z.Member.(string)
				m := meta[id]
				name := m.Name
				if name == "" {
					name = "Player"
				}
				out = append(out, LeaderboardEntry{
					Rank:        i + 1,
					UserID:      id,
					DisplayName: name,
					AvatarID:    m.Avatar,
					Score:       int64(z.Score),
				})
			}
			return out, nil
		}
	}
	return s.repo.ListLeaderboardFallback(ctx, limit)
}
