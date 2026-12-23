package wallet

import (
	"context"
	"encoding/json"
	"fmt"
	"sync"
	"time"
)

type memAccount struct {
	ID            string
	Key           AccountKey
	Balance       int64
	AllowNegative bool
}

type memEntry struct {
	ID            int64
	TransactionID string
	AccountID     string
	AmountSigned  int64
	BalanceAfter  int64
	CreatedAt     time.Time
}

// MemoryRepository is a thread-safe in-memory double-entry ledger store for unit tests.
type MemoryRepository struct {
	mu       sync.Mutex
	nextID   int64
	accounts map[string]*memAccount // AccountKey.String() -> account
	accByID  map[string]*memAccount
	txByKey  map[string]LedgerTx
	txByID   map[string]LedgerTx
	entries  []memEntry
}

func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{
		accounts: make(map[string]*memAccount),
		accByID:  make(map[string]*memAccount),
		txByKey:  make(map[string]LedgerTx),
		txByID:   make(map[string]LedgerTx),
	}
}

func (m *MemoryRepository) RunInTx(_ context.Context, fn func(tx TxRunner) error) error {
	m.mu.Lock()
	defer m.mu.Unlock()

	// Snapshot state for atomic rollback on error.
	accSnap := make(map[string]memAccount, len(m.accounts))
	for k, v := range m.accounts {
		accSnap[k] = *v
	}
	txSnapLen := len(m.entries)
	prevNextID := m.nextID
	addedTxKeys := make([]string, 0)
	addedTxIDs := make([]string, 0)

	runner := &memTx{
		repo: m,
		onTx: func(tx LedgerTx) {
			addedTxKeys = append(addedTxKeys, tx.IdempotencyKey)
			addedTxIDs = append(addedTxIDs, tx.ID)
		},
	}
	if err := fn(runner); err != nil {
		// Roll back balances and appended entries/txs.
		for k, snap := range accSnap {
			cp := snap
			m.accounts[k] = &cp
			m.accByID[cp.ID] = &cp
		}
		for k, acc := range m.accounts {
			if _, existed := accSnap[k]; !existed {
				delete(m.accByID, acc.ID)
				delete(m.accounts, k)
			}
		}
		for _, k := range addedTxKeys {
			delete(m.txByKey, k)
		}
		for _, id := range addedTxIDs {
			delete(m.txByID, id)
		}
		m.entries = m.entries[:txSnapLen]
		m.nextID = prevNextID
		return err
	}
	return nil
}

func (m *MemoryRepository) GetUserBalances(_ context.Context, userID string, cur Currency) (UserBalances, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := UserBalances{Currency: cur}
	if a, ok := m.accounts[UserAccount(userID, cur, BucketBonus).String()]; ok {
		out.Bonus = a.Balance
	}
	if a, ok := m.accounts[UserAccount(userID, cur, BucketDeposit).String()]; ok {
		out.Deposit = a.Balance
	}
	if a, ok := m.accounts[UserAccount(userID, cur, BucketWinnings).String()]; ok {
		out.Winnings = a.Balance
	}
	out.Total = out.Bonus + out.Deposit + out.Winnings
	return out, nil
}

func (m *MemoryRepository) ListUserLedger(_ context.Context, userID string, cur Currency, limit, offset int) ([]LedgerEntryView, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var views []LedgerEntryView
	for i := len(m.entries) - 1; i >= 0; i-- {
		e := m.entries[i]
		acc := m.accByID[e.AccountID]
		if acc.Key.OwnerType != OwnerUser || acc.Key.OwnerID != userID || acc.Key.Currency != cur {
			continue
		}
		tx := m.txByID[e.TransactionID]
		views = append(views, LedgerEntryView{
			ID:            e.ID,
			TransactionID: e.TransactionID,
			TxType:        tx.TxType,
			Currency:      tx.Currency,
			Bucket:        acc.Key.Bucket,
			AmountSigned:  e.AmountSigned,
			BalanceAfter:  e.BalanceAfter,
			ReferenceType: tx.ReferenceType,
			ReferenceID:   tx.ReferenceID,
			CreatedAt:     e.CreatedAt,
		})
	}
	if offset >= len(views) {
		return []LedgerEntryView{}, nil
	}
	end := min(offset+limit, len(views))
	return views[offset:end], nil
}

// TotalSum returns the net sum of all accounts for a currency (MUST always be 0!).
func (m *MemoryRepository) TotalSum(cur Currency) int64 {
	m.mu.Lock()
	defer m.mu.Unlock()
	var sum int64
	for _, a := range m.accounts {
		if a.Key.Currency == cur {
			sum += a.Balance
		}
	}
	return sum
}

func (m *MemoryRepository) BalanceOf(key AccountKey) int64 {
	m.mu.Lock()
	defer m.mu.Unlock()
	if a, ok := m.accounts[key.String()]; ok {
		return a.Balance
	}
	return 0
}

type memTx struct {
	repo *MemoryRepository
	onTx func(LedgerTx)
}

func (t *memTx) FindTxByIdempotencyKey(_ context.Context, key string) (*LedgerTx, bool, error) {
	tx, ok := t.repo.txByKey[key]
	if !ok {
		return nil, false, nil
	}
	cp := tx
	return &cp, true, nil
}

func (t *memTx) LockAndGetAccount(_ context.Context, key AccountKey, allowNegative bool) (string, int64, error) {
	ks := key.String()
	if acc, ok := t.repo.accounts[ks]; ok {
		return acc.ID, acc.Balance, nil
	}
	t.repo.nextID++
	acc := &memAccount{
		ID:            fmt.Sprintf("acc-%d", t.repo.nextID),
		Key:           key,
		Balance:       0,
		AllowNegative: allowNegative,
	}
	t.repo.accounts[ks] = acc
	t.repo.accByID[acc.ID] = acc
	return acc.ID, 0, nil
}

func (t *memTx) ApplyBalanceDelta(_ context.Context, accountID string, delta int64) (int64, error) {
	acc := t.repo.accByID[accountID]
	acc.Balance += delta
	return acc.Balance, nil
}

func (t *memTx) InsertLedgerTx(_ context.Context, req TransferRequest) (LedgerTx, error) {
	t.repo.nextID++
	meta, err := json.Marshal(req.Metadata)
	if err != nil {
		return LedgerTx{}, err
	}
	tx := LedgerTx{
		ID:             fmt.Sprintf("tx-%d", t.repo.nextID),
		TxType:         req.TxType,
		Currency:       req.Currency,
		ReferenceType:  req.ReferenceType,
		ReferenceID:    req.ReferenceID,
		IdempotencyKey: req.IdempotencyKey,
		Metadata:       meta,
		CreatedAt:      time.Now().UTC(),
	}
	t.repo.txByKey[tx.IdempotencyKey] = tx
	t.repo.txByID[tx.ID] = tx
	t.onTx(tx)
	return tx, nil
}

func (t *memTx) InsertLedgerEntry(_ context.Context, txID, accountID string, amountSigned, balanceAfter int64) error {
	t.repo.nextID++
	t.repo.entries = append(t.repo.entries, memEntry{
		ID:            t.repo.nextID,
		TransactionID: txID,
		AccountID:     accountID,
		AmountSigned:  amountSigned,
		BalanceAfter:  balanceAfter,
		CreatedAt:     time.Now().UTC(),
	})
	return nil
}
