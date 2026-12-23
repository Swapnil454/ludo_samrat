package wallet

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"testing"
)

func TestStarterBonusIdempotencyAndZeroSumInvariant(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()
	svc := NewService(repo)

	tx1, err := svc.GrantBonus(ctx, TxStarterBonus, "u1", CurrencyCOIN, 5000, "user", "u1", "user:u1:starter")
	if err != nil {
		t.Fatal(err)
	}
	// Duplicate call with same idempotency key must not double-credit.
	tx2, err := svc.GrantBonus(ctx, TxStarterBonus, "u1", CurrencyCOIN, 5000, "user", "u1", "user:u1:starter")
	if err != nil {
		t.Fatal(err)
	}
	if tx1.ID != tx2.ID {
		t.Fatalf("expected same tx ID on idempotent replay, got %s vs %s", tx1.ID, tx2.ID)
	}
	bal, err := svc.GetUserBalances(ctx, "u1", CurrencyCOIN)
	if err != nil {
		t.Fatal(err)
	}
	if bal.Bonus != 5000 || bal.Total != 5000 {
		t.Fatalf("unexpected balance: %+v", bal)
	}
	if sum := repo.TotalSum(CurrencyCOIN); sum != 0 {
		t.Fatalf("double-entry sum violated: %d", sum)
	}
}

func TestMatchEscrowLockSettleAndRefund(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()
	svc := NewService(repo)

	for _, uid := range []string{"u1", "u2", "u3", "u4"} {
		if _, err := svc.GrantBonus(ctx, TxStarterBonus, uid, CurrencyCOIN, 1000, "user", uid, "starter:"+uid); err != nil {
			t.Fatal(err)
		}
	}

	// Lock 4 players x 250 = 1000 pot.
	lock, err := svc.LockMatchEscrow(ctx, "m1", CurrencyCOIN, 250, []string{"u4", "u2", "u1", "u3"})
	if err != nil {
		t.Fatal(err)
	}
	if lock.PotTotal != 1000 {
		t.Fatalf("expected pot 1000, got %d", lock.PotTotal)
	}
	if esc := repo.BalanceOf(MatchEscrowAccount("m1", CurrencyCOIN)); esc != 1000 {
		t.Fatalf("expected escrow balance 1000, got %d", esc)
	}

	// Settle with 10% rake (1000 bps) -> house_rake=100, winner u1=900 winnings.
	settle, err := svc.SettleMatchPot(ctx, EscrowSettleRequest{
		MatchID:      "m1",
		Currency:     CurrencyCOIN,
		PotTotal:     1000,
		RakeBps:      1000,
		WinnerShares: map[string]int64{"u1": 1},
	})
	if err != nil {
		t.Fatal(err)
	}
	if settle.RakeTotal != 100 || settle.Payouts["u1"] != 900 {
		t.Fatalf("unexpected settlement: %+v", settle)
	}
	if esc := repo.BalanceOf(MatchEscrowAccount("m1", CurrencyCOIN)); esc != 0 {
		t.Fatalf("escrow must be 0 after settle, got %d", esc)
	}
	u1Bal, _ := svc.GetUserBalances(ctx, "u1", CurrencyCOIN)
	if u1Bal.Bonus != 750 || u1Bal.Winnings != 900 || u1Bal.Total != 1650 {
		t.Fatalf("unexpected u1 balance after win: %+v", u1Bal)
	}
	if rake := repo.BalanceOf(SystemAccount("house_rake", CurrencyCOIN, BucketHouseRake)); rake != 100 {
		t.Fatalf("expected house_rake=100, got %d", rake)
	}

	// Top up u2 so u2 can enter the 800-coin match (had 750 left after m1).
	if _, err := svc.GrantBonus(ctx, TxDailyBonus, "u2", CurrencyCOIN, 500, "user", "u2", "daily:u2:1"); err != nil {
		t.Fatal(err)
	}
	// Lock a second match m2 and refund exact buckets.
	lock2, err := svc.LockMatchEscrow(ctx, "m2", CurrencyCOIN, 800, []string{"u1", "u2"})
	if err != nil {
		t.Fatal(err)
	}
	// u1 spent 750 bonus + 50 winnings.
	if lock2.PlayerSplits["u1"][BucketBonus] != 750 || lock2.PlayerSplits["u1"][BucketWinnings] != 50 {
		t.Fatalf("unexpected bucket split for u1: %+v", lock2.PlayerSplits["u1"])
	}
	if _, err := svc.RefundMatchEscrow(ctx, "m2", CurrencyCOIN, lock2.PlayerSplits); err != nil {
		t.Fatal(err)
	}
	u1AfterRefund, _ := svc.GetUserBalances(ctx, "u1", CurrencyCOIN)
	if u1AfterRefund.Bonus != 750 || u1AfterRefund.Winnings != 900 {
		t.Fatalf("refund did not restore exact buckets: %+v", u1AfterRefund)
	}
	if sum := repo.TotalSum(CurrencyCOIN); sum != 0 {
		t.Fatalf("double-entry sum violated: %d", sum)
	}
}

func TestConcurrentDoubleSpendPrevention(t *testing.T) {
	ctx := context.Background()
	repo := NewMemoryRepository()
	svc := NewService(repo)

	if _, err := svc.GrantBonus(ctx, TxStarterBonus, "u1", CurrencyCOIN, 100, "user", "u1", "starter:u1"); err != nil {
		t.Fatal(err)
	}
	if _, err := svc.GrantBonus(ctx, TxStarterBonus, "u2", CurrencyCOIN, 10000, "user", "u2", "starter:u2"); err != nil {
		t.Fatal(err)
	}

	// Fire 20 concurrent matches all trying to lock 100 coins from u1 (only 1 must succeed).
	var successes atomic.Int32
	var failures atomic.Int32
	var wg sync.WaitGroup
	for i := range 20 {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			_, err := svc.LockMatchEscrow(ctx, fmt.Sprintf("race-%d", idx), CurrencyCOIN, 100, []string{"u1", "u2"})
			if err == nil {
				successes.Add(1)
			} else if errors.Is(err, ErrInsufficientBalance) {
				failures.Add(1)
			} else {
				t.Errorf("unexpected error: %v", err)
			}
		}(i)
	}
	wg.Wait()

	if successes.Load() != 1 || failures.Load() != 19 {
		t.Fatalf("expected 1 success & 19 insufficient balance, got %d / %d", successes.Load(), failures.Load())
	}
	u1Bal, _ := svc.GetUserBalances(ctx, "u1", CurrencyCOIN)
	if u1Bal.Total != 0 {
		t.Fatalf("expected u1 balance 0, got %d", u1Bal.Total)
	}
	if sum := repo.TotalSum(CurrencyCOIN); sum != 0 {
		t.Fatalf("double-entry sum violated: %d", sum)
	}
}
