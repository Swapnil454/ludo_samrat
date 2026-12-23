package wallet

import (
	"context"
	"encoding/json"
	"errors"
	"time"
)

type Currency string

const (
	CurrencyCOIN Currency = "COIN"
	CurrencyINR  Currency = "INR"
	CurrencyUSD  Currency = "USD"
)

type OwnerType string

const (
	OwnerUser   OwnerType = "user"
	OwnerMatch  OwnerType = "match"
	OwnerSystem OwnerType = "system"
)

type Bucket string

const (
	BucketDeposit          Bucket = "deposit"
	BucketBonus            Bucket = "bonus"
	BucketWinnings         Bucket = "winnings"
	BucketEscrow           Bucket = "escrow"
	BucketTreasury         Bucket = "treasury"
	BucketHouseRake        Bucket = "house_rake"
	BucketExternalClearing Bucket = "external_clearing"
)

type TxType string

const (
	TxStarterBonus    TxType = "starter_bonus"
	TxDailyBonus      TxType = "daily_bonus"
	TxReferralBonus   TxType = "referral_bonus"
	TxMatchEntryLock  TxType = "match_entry_lock"
	TxMatchSettlement TxType = "match_settlement"
	TxMatchRefund     TxType = "match_refund"
	TxStorePurchase   TxType = "store_purchase"
	TxDeposit         TxType = "deposit"
	TxWithdrawal      TxType = "withdrawal"
	TxAdminAdjustment TxType = "admin_adjustment"
)

var (
	ErrInsufficientBalance = errors.New("insufficient wallet balance")
	ErrUnbalancedTx        = errors.New("ledger transaction entries must sum to zero")
	ErrEmptyTx             = errors.New("ledger transaction must contain at least two postings")
	ErrInvalidAmount       = errors.New("amount must be positive")
	ErrInvalidRake         = errors.New("rake bps must be between 0 and 5000")
)

// AccountKey uniquely identifies a wallet account.
type AccountKey struct {
	OwnerType OwnerType `json:"owner_type"`
	OwnerID   string    `json:"owner_id"`
	Currency  Currency  `json:"currency"`
	Bucket    Bucket    `json:"bucket"`
}

func (k AccountKey) String() string {
	return string(k.OwnerType) + ":" + k.OwnerID + ":" + string(k.Currency) + ":" + string(k.Bucket)
}

func UserAccount(userID string, cur Currency, bucket Bucket) AccountKey {
	return AccountKey{OwnerType: OwnerUser, OwnerID: userID, Currency: cur, Bucket: bucket}
}

func MatchEscrowAccount(matchID string, cur Currency) AccountKey {
	return AccountKey{OwnerType: OwnerMatch, OwnerID: matchID, Currency: cur, Bucket: BucketEscrow}
}

func SystemAccount(name string, cur Currency, bucket Bucket) AccountKey {
	return AccountKey{OwnerType: OwnerSystem, OwnerID: name, Currency: cur, Bucket: bucket}
}

type Posting struct {
	Account      AccountKey
	AmountSigned int64 // negative = debit, positive = credit
}

type TransferRequest struct {
	TxType         TxType
	Currency       Currency
	ReferenceType  string
	ReferenceID    string
	IdempotencyKey string
	Metadata       map[string]any
	Postings       []Posting
}

type LedgerTx struct {
	ID             string          `json:"id"`
	TxType         TxType          `json:"tx_type"`
	Currency       Currency        `json:"currency"`
	ReferenceType  string          `json:"reference_type"`
	ReferenceID    string          `json:"reference_id"`
	IdempotencyKey string          `json:"idempotency_key"`
	Metadata       json.RawMessage `json:"metadata"`
	CreatedAt      time.Time       `json:"created_at"`
}

type LedgerEntryView struct {
	ID            int64      `json:"id"`
	TransactionID string     `json:"transaction_id"`
	TxType        TxType     `json:"tx_type"`
	Currency      Currency   `json:"currency"`
	Bucket        Bucket     `json:"bucket"`
	AmountSigned  int64      `json:"amount_signed"`
	BalanceAfter  int64      `json:"balance_after"`
	ReferenceType string     `json:"reference_type"`
	ReferenceID   string     `json:"reference_id"`
	CreatedAt     time.Time  `json:"created_at"`
}

type UserBalances struct {
	Currency Currency `json:"currency"`
	Bonus    int64    `json:"bonus"`
	Deposit  int64    `json:"deposit"`
	Winnings int64    `json:"winnings"`
	Total    int64    `json:"total"`
}

// BucketSplit records exact amounts taken from a player's buckets during escrow lock
// so refunds can restore the player's exact original buckets.
type BucketSplit map[Bucket]int64

type EscrowLockResult struct {
	Tx           LedgerTx               `json:"tx"`
	PlayerSplits map[string]BucketSplit `json:"player_splits"`
	PotTotal     int64                  `json:"pot_total"`
}

type EscrowSettleRequest struct {
	MatchID      string
	Currency     Currency
	PotTotal     int64
	RakeBps      int
	WinnerShares map[string]int64 // userID -> weight/payout; if sum==0 split evenly across keys
}

type EscrowSettleResult struct {
	Tx        LedgerTx         `json:"tx"`
	RakeTotal int64            `json:"rake_total"`
	Payouts   map[string]int64 `json:"payouts"`
}

// TxRunner is a storage-agnostic atomic unit of work (Postgres tx or in-memory mutex).
type TxRunner interface {
	FindTxByIdempotencyKey(ctx context.Context, key string) (*LedgerTx, bool, error)
	LockAndGetAccount(ctx context.Context, key AccountKey, allowNegative bool) (accountID string, balance int64, err error)
	ApplyBalanceDelta(ctx context.Context, accountID string, delta int64) (newBalance int64, err error)
	InsertLedgerTx(ctx context.Context, req TransferRequest) (LedgerTx, error)
	InsertLedgerEntry(ctx context.Context, txID, accountID string, amountSigned, balanceAfter int64) error
}

// Repository provides atomic transactional access to the double-entry ledger.
type Repository interface {
	RunInTx(ctx context.Context, fn func(tx TxRunner) error) error
	GetUserBalances(ctx context.Context, userID string, cur Currency) (UserBalances, error)
	ListUserLedger(ctx context.Context, userID string, cur Currency, limit, offset int) ([]LedgerEntryView, error)
}
