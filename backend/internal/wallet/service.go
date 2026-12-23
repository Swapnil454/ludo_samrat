package wallet

import (
	"context"
	"fmt"
	"slices"
	"sort"
)

// DebitPriority defines the order player buckets are consumed for match entry fees.
// Bonus is spent first, then deposit, then withdrawable winnings.
var DebitPriority = []Bucket{BucketBonus, BucketDeposit, BucketWinnings}

type Service struct {
	repo Repository
}

func NewService(repo Repository) *Service {
	return &Service{repo: repo}
}

// Transfer executes a balanced, idempotent, deadlock-free double-entry transfer.
func (s *Service) Transfer(ctx context.Context, req TransferRequest) (LedgerTx, error) {
	if len(req.Postings) < 2 {
		return LedgerTx{}, ErrEmptyTx
	}
	if req.IdempotencyKey == "" {
		return LedgerTx{}, fmt.Errorf("idempotency_key is required")
	}

	var sum int64
	for _, p := range req.Postings {
		if p.AmountSigned == 0 {
			return LedgerTx{}, ErrInvalidAmount
		}
		if p.Account.Currency != req.Currency {
			return LedgerTx{}, fmt.Errorf("currency mismatch for account %s", p.Account)
		}
		sum += p.AmountSigned
	}
	if sum != 0 {
		return LedgerTx{}, fmt.Errorf("%w: net sum = %d", ErrUnbalancedTx, sum)
	}

	var result LedgerTx
	err := s.repo.RunInTx(ctx, func(tx TxRunner) error {
		if existing, ok, err := tx.FindTxByIdempotencyKey(ctx, req.IdempotencyKey); err != nil {
			return err
		} else if ok {
			result = *existing
			return nil
		}

		// Lock accounts in deterministic sorted order to prevent deadlocks under concurrency.
		uniqueKeys := make(map[string]AccountKey, len(req.Postings))
		sorted := make([]string, 0, len(req.Postings))
		for _, p := range req.Postings {
			ks := p.Account.String()
			if _, seen := uniqueKeys[ks]; !seen {
				uniqueKeys[ks] = p.Account
				sorted = append(sorted, ks)
			}
		}
		sort.Strings(sorted)

		type accState struct {
			id      string
			balance int64
			allowN  bool
		}
		states := make(map[string]*accState, len(sorted))
		for _, ks := range sorted {
			key := uniqueKeys[ks]
			allowNeg := key.OwnerType == OwnerSystem && (key.Bucket == BucketTreasury || key.Bucket == BucketExternalClearing)
			id, bal, err := tx.LockAndGetAccount(ctx, key, allowNeg)
			if err != nil {
				return err
			}
			states[ks] = &accState{id: id, balance: bal, allowN: allowNeg}
		}

		// Compute net delta per account to validate sufficiency cleanly.
		net := make(map[string]int64, len(sorted))
		for _, p := range req.Postings {
			net[p.Account.String()] += p.AmountSigned
		}
		for _, ks := range sorted {
			st := states[ks]
			if !st.allowN && st.balance+net[ks] < 0 {
				return fmt.Errorf("%w: account=%s balance=%d delta=%d", ErrInsufficientBalance, ks, st.balance, net[ks])
			}
		}

		created, err := tx.InsertLedgerTx(ctx, req)
		if err != nil {
			return err
		}

		for _, p := range req.Postings {
			ks := p.Account.String()
			st := states[ks]
			newBal, err := tx.ApplyBalanceDelta(ctx, st.id, p.AmountSigned)
			if err != nil {
				return err
			}
			st.balance = newBal
			if err := tx.InsertLedgerEntry(ctx, created.ID, st.id, p.AmountSigned, newBal); err != nil {
				return err
			}
		}

		result = created
		return nil
	})
	if err != nil {
		return LedgerTx{}, err
	}
	return result, nil
}

// GrantBonus credits virtual bonus coins from system:treasury to user bonus bucket.
func (s *Service) GrantBonus(ctx context.Context, txType TxType, userID string, cur Currency, amount int64, refType, refID, idemKey string) (LedgerTx, error) {
	if amount <= 0 {
		return LedgerTx{}, ErrInvalidAmount
	}
	return s.Transfer(ctx, TransferRequest{
		TxType:         txType,
		Currency:       cur,
		ReferenceType:  refType,
		ReferenceID:    refID,
		IdempotencyKey: idemKey,
		Postings: []Posting{
			{Account: SystemAccount("treasury", cur, BucketTreasury), AmountSigned: -amount},
			{Account: UserAccount(userID, cur, BucketBonus), AmountSigned: amount},
		},
	})
}

// LockMatchEscrow atomically debits entryFee from each player (spending bonus -> deposit -> winnings)
// into match:<matchID>:escrow.
func (s *Service) LockMatchEscrow(ctx context.Context, matchID string, cur Currency, entryFee int64, userIDs []string) (EscrowLockResult, error) {
	if entryFee <= 0 {
		return EscrowLockResult{}, ErrInvalidAmount
	}
	if len(userIDs) < 2 {
		return EscrowLockResult{}, fmt.Errorf("need at least 2 players to lock escrow")
	}

	sortedUsers := slices.Clone(userIDs)
	sort.Strings(sortedUsers)
	idemKey := fmt.Sprintf("match:%s:escrow_lock", matchID)
	escrowKey := MatchEscrowAccount(matchID, cur)

	var out EscrowLockResult
	err := s.repo.RunInTx(ctx, func(tx TxRunner) error {
		if existing, ok, err := tx.FindTxByIdempotencyKey(ctx, idemKey); err != nil {
			return err
		} else if ok {
			out.Tx = *existing
			out.PotTotal = entryFee * int64(len(sortedUsers))
			return nil
		}

		splits := make(map[string]BucketSplit, len(sortedUsers))
		postings := make([]Posting, 0, len(sortedUsers)*2+1)
		type accMeta struct {
			id      string
			balance int64
		}
		accountIDs := make(map[string]accMeta, len(sortedUsers)*3+1)

		// Lock player accounts in deterministic sorted user+bucket order.
		for _, uid := range sortedUsers {
			remaining := entryFee
			split := make(BucketSplit)
			for _, bucket := range DebitPriority {
				key := UserAccount(uid, cur, bucket)
				id, bal, err := tx.LockAndGetAccount(ctx, key, false)
				if err != nil {
					return err
				}
				accountIDs[key.String()] = accMeta{id: id, balance: bal}
				if remaining > 0 && bal > 0 {
					take := min(remaining, bal)
					split[bucket] = take
					remaining -= take
					postings = append(postings, Posting{Account: key, AmountSigned: -take})
				}
			}
			if remaining > 0 {
				return fmt.Errorf("%w: user=%s missing=%d", ErrInsufficientBalance, uid, remaining)
			}
			splits[uid] = split
		}

		potTotal := entryFee * int64(len(sortedUsers))
		escrowID, escrowBal, err := tx.LockAndGetAccount(ctx, escrowKey, false)
		if err != nil {
			return err
		}
		accountIDs[escrowKey.String()] = accMeta{id: escrowID, balance: escrowBal}
		postings = append(postings, Posting{Account: escrowKey, AmountSigned: potTotal})

		req := TransferRequest{
			TxType:         TxMatchEntryLock,
			Currency:       cur,
			ReferenceType:  "match",
			ReferenceID:    matchID,
			IdempotencyKey: idemKey,
			Metadata: map[string]any{
				"entry_fee": entryFee,
				"splits":    splits,
			},
			Postings: postings,
		}
		created, err := tx.InsertLedgerTx(ctx, req)
		if err != nil {
			return err
		}

		for _, p := range postings {
			meta := accountIDs[p.Account.String()]
			newBal, err := tx.ApplyBalanceDelta(ctx, meta.id, p.AmountSigned)
			if err != nil {
				return err
			}
			meta.balance = newBal
			accountIDs[p.Account.String()] = meta
			if err := tx.InsertLedgerEntry(ctx, created.ID, meta.id, p.AmountSigned, newBal); err != nil {
				return err
			}
		}

		out = EscrowLockResult{
			Tx:           created,
			PlayerSplits: splits,
			PotTotal:     potTotal,
		}
		return nil
	})
	if err != nil {
		return EscrowLockResult{}, err
	}
	return out, nil
}

// SettleMatchPot splits the match escrow into house rake and winner winnings atomically.
func (s *Service) SettleMatchPot(ctx context.Context, req EscrowSettleRequest) (EscrowSettleResult, error) {
	if req.PotTotal <= 0 {
		return EscrowSettleResult{}, ErrInvalidAmount
	}
	if req.RakeBps < 0 || req.RakeBps > 5000 {
		return EscrowSettleResult{}, ErrInvalidRake
	}
	if len(req.WinnerShares) == 0 {
		return EscrowSettleResult{}, fmt.Errorf("at least one winner is required")
	}

	rake := (req.PotTotal * int64(req.RakeBps)) / 10000
	prizePool := req.PotTotal - rake

	winners := make([]string, 0, len(req.WinnerShares))
	var weightSum int64
	for uid, w := range req.WinnerShares {
		winners = append(winners, uid)
		weightSum += w
	}
	sort.Strings(winners)

	payouts := make(map[string]int64, len(winners))
	var distributed int64
	for i, uid := range winners {
		var amt int64
		if i == len(winners)-1 {
			amt = prizePool - distributed // Give rounding remainder to first/last sorted cleanly
		} else if weightSum > 0 {
			amt = (prizePool * req.WinnerShares[uid]) / weightSum
		} else {
			amt = prizePool / int64(len(winners))
		}
		payouts[uid] = amt
		distributed += amt
	}

	postings := make([]Posting, 0, len(winners)+2)
	postings = append(postings, Posting{
		Account:      MatchEscrowAccount(req.MatchID, req.Currency),
		AmountSigned: -req.PotTotal,
	})
	if rake > 0 {
		postings = append(postings, Posting{
			Account:      SystemAccount("house_rake", req.Currency, BucketHouseRake),
			AmountSigned: rake,
		})
	}
	for _, uid := range winners {
		if payouts[uid] > 0 {
			postings = append(postings, Posting{
				Account:      UserAccount(uid, req.Currency, BucketWinnings),
				AmountSigned: payouts[uid],
			})
		}
	}

	tx, err := s.Transfer(ctx, TransferRequest{
		TxType:         TxMatchSettlement,
		Currency:       req.Currency,
		ReferenceType:  "match",
		ReferenceID:    req.MatchID,
		IdempotencyKey: fmt.Sprintf("match:%s:settle", req.MatchID),
		Metadata: map[string]any{
			"pot_total":  req.PotTotal,
			"rake_bps":   req.RakeBps,
			"rake_total": rake,
			"payouts":    payouts,
		},
		Postings: postings,
	})
	if err != nil {
		return EscrowSettleResult{}, err
	}
	return EscrowSettleResult{
		Tx:        tx,
		RakeTotal: rake,
		Payouts:   payouts,
	}, nil
}

// RefundMatchEscrow returns escrowed funds to players' exact original buckets.
func (s *Service) RefundMatchEscrow(ctx context.Context, matchID string, cur Currency, playerSplits map[string]BucketSplit) (LedgerTx, error) {
	var total int64
	postings := make([]Posting, 0, len(playerSplits)*2+1)

	users := make([]string, 0, len(playerSplits))
	for uid := range playerSplits {
		users = append(users, uid)
	}
	sort.Strings(users)

	for _, uid := range users {
		split := playerSplits[uid]
		for _, bucket := range DebitPriority {
			amt := split[bucket]
			if amt > 0 {
				total += amt
				postings = append(postings, Posting{
					Account:      UserAccount(uid, cur, bucket),
					AmountSigned: amt,
				})
			}
		}
	}
	if total <= 0 {
		return LedgerTx{}, ErrInvalidAmount
	}

	postings = append([]Posting{{
		Account:      MatchEscrowAccount(matchID, cur),
		AmountSigned: -total,
	}}, postings...)

	return s.Transfer(ctx, TransferRequest{
		TxType:         TxMatchRefund,
		Currency:       cur,
		ReferenceType:  "match",
		ReferenceID:    matchID,
		IdempotencyKey: fmt.Sprintf("match:%s:refund", matchID),
		Metadata:       map[string]any{"refund_total": total},
		Postings:       postings,
	})
}

func (s *Service) GetUserBalances(ctx context.Context, userID string, cur Currency) (UserBalances, error) {
	return s.repo.GetUserBalances(ctx, userID, cur)
}

func (s *Service) ListUserLedger(ctx context.Context, userID string, cur Currency, limit, offset int) ([]LedgerEntryView, error) {
	if limit <= 0 || limit > 100 {
		limit = 20
	}
	if offset < 0 {
		offset = 0
	}
	return s.repo.ListUserLedger(ctx, userID, cur, limit, offset)
}
