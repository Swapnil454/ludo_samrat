package social

import (
	"context"
	"errors"
	"testing"

	"mobile-ludo/backend/internal/wallet"
)

func TestStoreBuyEquipFriendsAndReferrals(t *testing.T) {
	ctx := context.Background()
	wRepo := wallet.NewMemoryRepository()
	wSvc := wallet.NewService(wRepo)
	repo := NewMemoryRepository()
	repo.SeedUser("u1", "swapnil_1", "Swapnil")
	repo.SeedUser("u2", "rahul_2", "Rahul")
	svc := NewService(repo, wSvc, nil)

	// Fund u1 with 2000 coins
	if _, err := wSvc.GrantBonus(ctx, wallet.TxStarterBonus, "u1", wallet.CurrencyCOIN, 2000, "user", "u1", "st:u1"); err != nil {
		t.Fatal(err)
	}

	// Buy emerald board (1500) -> 500 left
	_, bal, err := svc.BuyItem(ctx, "u1", "board_emerald_velvet")
	if err != nil {
		t.Fatal(err)
	}
	if bal.Total != 500 {
		t.Fatalf("expected 500 remaining coins, got %d", bal.Total)
	}
	// Duplicate purchase must fail
	if _, _, err := svc.BuyItem(ctx, "u1", "board_emerald_velvet"); !errors.Is(err, ErrAlreadyOwned) {
		t.Fatalf("expected ErrAlreadyOwned, got %v", err)
	}
	// Equipping owned item updates loadout
	loadout, err := svc.EquipItem(ctx, "u1", "board_emerald_velvet")
	if err != nil || loadout.BoardID != "board_emerald_velvet" {
		t.Fatalf("unexpected loadout: %+v err=%v", loadout, err)
	}
	// Equipping unowned item fails
	if _, err := svc.EquipItem(ctx, "u1", "dice_ruby_flame"); !errors.Is(err, ErrNotOwned) {
		t.Fatalf("expected ErrNotOwned, got %v", err)
	}

	// Friend request -> accept flow
	if err := svc.SendFriendRequest(ctx, "u1", "swapnil_1"); !errors.Is(err, ErrSelfAction) {
		t.Fatalf("expected self friend error, got %v", err)
	}
	if err := svc.SendFriendRequest(ctx, "u1", "rahul_2"); err != nil {
		t.Fatal(err)
	}
	if err := svc.AcceptFriendRequest(ctx, "u2", "u1"); err != nil {
		t.Fatal(err)
	}
	friends, err := svc.ListFriends(ctx, "u1")
	if err != nil || len(friends) != 1 || friends[0].Status != "accepted" {
		t.Fatalf("unexpected friends list: %+v err=%v", friends, err)
	}

	// Referral code flow + double-redeem & self-referral guards
	sum, err := svc.GetReferralSummary(ctx, "u1")
	if err != nil || sum.ReferralCode == "" {
		t.Fatalf("unexpected referral summary: %+v err=%v", sum, err)
	}
	if _, err := svc.RedeemReferral(ctx, "u1", sum.ReferralCode); !errors.Is(err, ErrSelfAction) {
		t.Fatalf("expected ErrSelfAction on self referral, got %v", err)
	}
	if _, err := svc.RedeemReferral(ctx, "u2", sum.ReferralCode); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.RedeemReferral(ctx, "u2", sum.ReferralCode); !errors.Is(err, ErrAlreadyReferred) {
		t.Fatalf("expected ErrAlreadyReferred, got %v", err)
	}
	if sum := wRepo.TotalSum(wallet.CurrencyCOIN); sum != 0 {
		t.Fatalf("double-entry invariant broken: %d", sum)
	}
}
