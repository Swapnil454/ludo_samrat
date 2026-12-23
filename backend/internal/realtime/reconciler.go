package realtime

import (
	"context"
	"time"

	"mobile-ludo/backend/internal/wallet"
)

// ReconcileStaleEscrows atomically refunds matches stuck in escrowed/active
// past olderThan back to each player's exact original wallet buckets.
func ReconcileStaleEscrows(ctx context.Context, repo MatchRepository, walletSvc *wallet.Service, olderThan time.Time, limit int) (int, error) {
	stale, err := repo.ListStaleEscrowedMatches(ctx, olderThan, limit)
	if err != nil {
		return 0, err
	}
	refunded := 0
	for _, rec := range stale {
		splits := make(map[string]wallet.BucketSplit)
		for _, p := range rec.Players {
			if p.EntryPaid > 0 && len(p.SourceBuckets) > 0 {
				splits[p.UserID] = p.SourceBuckets
			}
		}
		if len(splits) > 0 {
			if _, err := walletSvc.RefundMatchEscrow(ctx, rec.ID, rec.Currency, splits); err != nil {
				return refunded, err
			}
		}
		if err := repo.MarkMatchRefunded(ctx, rec.ID); err != nil {
			return refunded, err
		}
		refunded++
	}
	return refunded, nil
}
