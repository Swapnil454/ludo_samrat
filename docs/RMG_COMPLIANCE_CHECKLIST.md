# Real-Money Gaming (RMG) Compliance Checklist

**DO NOT flip `real_money_enabled = true` on any public build** until **every** item below is verified and signed off by legal/compliance counsel.

## 1. Licensing & Jurisdiction
- [ ] Confirm skill-vs-chance classification and required gaming licenses in every target country/state.
- [ ] Populate `economy_configs.allowed_countries` and enforce strict IP + GPS geo-fencing (block restricted jurisdictions before lobby entry & deposit).
- [ ] Publish Terms of Service, Privacy Policy, Fair Play Policy, Refund Policy, and Responsible Gaming Policy (age gate 18+/21+, deposit limits, self-exclusion).

## 2. KYC, AML & Tax
- [ ] Wire a real KYC provider into `kyc_submissions` (PAN/ID/liveness verification before withdrawals).
- [ ] Enable `kyc_required = true` and verify name/bank matching on `withdrawal_requests`.
- [ ] Configure applicable GST / VAT / TDS / tax-withholding ledger entries before settlement/payout.
- [ ] Implement AML velocity limits (`max_daily_withdrawal`, suspicious rapid deposit→withdraw alerts).

## 3. Payment Gateway & Financial Security
- [ ] Replace `PAYMENT_PROVIDER=mock` with an **RMG-approved** payment gateway & payout provider.
- [ ] Verify HMAC webhook signatures strictly using `PAYMENT_WEBHOOK_SECRET` + idempotency keys.
- [ ] Reconcile daily: `SUM(wallet_accounts.balance)` MUST equal `0` per currency and escrow matches bank settlement totals.

## 4. App Store & Play Store Compliance
- [ ] **Never hide or remotely activate real-money gaming behind a feature flag to bypass store review.**
- [ ] Submit under Google Play / Apple App Store RMG policies with required operator license documentation & geo-restrictions.
- [ ] Enable Google Play Integrity API & Apple App Attest verification hooks.

## 5. Anti-Fraud & Operational Readiness
- [ ] Enable live `fraud_flags` review workflow in `admin-web/index.html` prior to releasing large withdrawals.
- [ ] Run backup/restore drill on PostgreSQL + verify `cmd/worker` stuck-escrow refund reconciler in staging.
