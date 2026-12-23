package wallet

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PostgresRepository implements Repository using pgx/v5 ACID transactions and FOR UPDATE locking.
type PostgresRepository struct {
	pool *pgxpool.Pool
}

func NewPostgresRepository(pool *pgxpool.Pool) *PostgresRepository {
	return &PostgresRepository{pool: pool}
}

func (p *PostgresRepository) RunInTx(ctx context.Context, fn func(tx TxRunner) error) error {
	tx, err := p.pool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		return err
	}
	runner := &pgTx{tx: tx}
	if err := fn(runner); err != nil {
		_ = tx.Rollback(ctx)
		return err
	}
	return tx.Commit(ctx)
}

func (p *PostgresRepository) GetUserBalances(ctx context.Context, userID string, cur Currency) (UserBalances, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT bucket, balance
		FROM wallet_accounts
		WHERE owner_type = 'user' AND owner_id = $1 AND currency = $2
	`, userID, string(cur))
	if err != nil {
		return UserBalances{}, err
	}
	defer rows.Close()

	out := UserBalances{Currency: cur}
	for rows.Next() {
		var bucket string
		var bal int64
		if err := rows.Scan(&bucket, &bal); err != nil {
			return UserBalances{}, err
		}
		switch Bucket(bucket) {
		case BucketBonus:
			out.Bonus = bal
		case BucketDeposit:
			out.Deposit = bal
		case BucketWinnings:
			out.Winnings = bal
		}
	}
	out.Total = out.Bonus + out.Deposit + out.Winnings
	return out, rows.Err()
}

func (p *PostgresRepository) ListUserLedger(ctx context.Context, userID string, cur Currency, limit, offset int) ([]LedgerEntryView, error) {
	rows, err := p.pool.Query(ctx, `
		SELECT e.id, e.transaction_id, t.tx_type, t.currency, a.bucket,
		       e.amount_signed, e.balance_after, t.reference_type, t.reference_id, e.created_at
		FROM ledger_entries e
		JOIN wallet_accounts a ON a.id = e.account_id
		JOIN ledger_transactions t ON t.id = e.transaction_id
		WHERE a.owner_type = 'user' AND a.owner_id = $1 AND a.currency = $2
		ORDER BY e.id DESC
		LIMIT $3 OFFSET $4
	`, userID, string(cur), limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	views := make([]LedgerEntryView, 0)
	for rows.Next() {
		var v LedgerEntryView
		var txType, currency, bucket string
		if err := rows.Scan(
			&v.ID, &v.TransactionID, &txType, &currency, &bucket,
			&v.AmountSigned, &v.BalanceAfter, &v.ReferenceType, &v.ReferenceID, &v.CreatedAt,
		); err != nil {
			return nil, err
		}
		v.TxType = TxType(txType)
		v.Currency = Currency(currency)
		v.Bucket = Bucket(bucket)
		views = append(views, v)
	}
	return views, rows.Err()
}

type pgTx struct {
	tx pgx.Tx
}

func (t *pgTx) FindTxByIdempotencyKey(ctx context.Context, key string) (*LedgerTx, bool, error) {
	var out LedgerTx
	var txType, currency string
	err := t.tx.QueryRow(ctx, `
		SELECT id, tx_type, currency, reference_type, reference_id, idempotency_key, metadata, created_at
		FROM ledger_transactions
		WHERE idempotency_key = $1
	`, key).Scan(&out.ID, &txType, &currency, &out.ReferenceType, &out.ReferenceID, &out.IdempotencyKey, &out.Metadata, &out.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, false, nil
		}
		return nil, false, err
	}
	out.TxType = TxType(txType)
	out.Currency = Currency(currency)
	return &out, true, nil
}

func (t *pgTx) LockAndGetAccount(ctx context.Context, key AccountKey, allowNegative bool) (string, int64, error) {
	newID, err := uuid.NewV7()
	if err != nil {
		return "", 0, err
	}
	// Ensure row exists before taking FOR UPDATE lock.
	_, err = t.tx.Exec(ctx, `
		INSERT INTO wallet_accounts (id, owner_type, owner_id, currency, bucket, balance, allow_negative)
		VALUES ($1, $2, $3, $4, $5, 0, $6)
		ON CONFLICT (owner_type, owner_id, currency, bucket) DO NOTHING
	`, newID.String(), string(key.OwnerType), key.OwnerID, string(key.Currency), string(key.Bucket), allowNegative)
	if err != nil {
		return "", 0, fmt.Errorf("ensure account %s: %w", key, err)
	}

	var id string
	var bal int64
	err = t.tx.QueryRow(ctx, `
		SELECT id, balance
		FROM wallet_accounts
		WHERE owner_type = $1 AND owner_id = $2 AND currency = $3 AND bucket = $4
		FOR UPDATE
	`, string(key.OwnerType), key.OwnerID, string(key.Currency), string(key.Bucket)).Scan(&id, &bal)
	if err != nil {
		return "", 0, fmt.Errorf("lock account %s: %w", key, err)
	}
	return id, bal, nil
}

func (t *pgTx) ApplyBalanceDelta(ctx context.Context, accountID string, delta int64) (int64, error) {
	var newBal int64
	err := t.tx.QueryRow(ctx, `
		UPDATE wallet_accounts
		SET balance = balance + $2, version = version + 1, updated_at = NOW()
		WHERE id = $1
		RETURNING balance
	`, accountID, delta).Scan(&newBal)
	if err != nil {
		return 0, fmt.Errorf("apply balance delta: %w", err)
	}
	return newBal, nil
}

func (t *pgTx) InsertLedgerTx(ctx context.Context, req TransferRequest) (LedgerTx, error) {
	id, err := uuid.NewV7()
	if err != nil {
		return LedgerTx{}, err
	}
	meta, err := json.Marshal(req.Metadata)
	if err != nil {
		return LedgerTx{}, err
	}
	if len(meta) == 0 || string(meta) == "null" {
		meta = []byte("{}")
	}

	var out LedgerTx
	var txType, currency string
	err = t.tx.QueryRow(ctx, `
		INSERT INTO ledger_transactions (id, tx_type, currency, reference_type, reference_id, idempotency_key, metadata)
		VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, tx_type, currency, reference_type, reference_id, idempotency_key, metadata, created_at
	`, id.String(), string(req.TxType), string(req.Currency), req.ReferenceType, req.ReferenceID, req.IdempotencyKey, meta).
		Scan(&out.ID, &txType, &currency, &out.ReferenceType, &out.ReferenceID, &out.IdempotencyKey, &out.Metadata, &out.CreatedAt)
	if err != nil {
		return LedgerTx{}, err
	}
	out.TxType = TxType(txType)
	out.Currency = Currency(currency)
	return out, nil
}

func (t *pgTx) InsertLedgerEntry(ctx context.Context, txID, accountID string, amountSigned, balanceAfter int64) error {
	_, err := t.tx.Exec(ctx, `
		INSERT INTO ledger_entries (transaction_id, account_id, amount_signed, balance_after)
		VALUES ($1, $2, $3, $4)
	`, txID, accountID, amountSigned, balanceAfter)
	return err
}
