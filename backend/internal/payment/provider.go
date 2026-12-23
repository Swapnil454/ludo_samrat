package payment

import (
	"context"
	"errors"
	"fmt"
	"time"
)

// ErrFeatureDisabled is returned when real-money payment flows are gated off.
var ErrFeatureDisabled = errors.New("real-money payments are currently disabled")

type DepositRequest struct {
	OrderID        string
	UserID         string
	Currency       string
	Amount         int64
	IdempotencyKey string
}

type DepositIntent struct {
	ProviderOrderID string
	CheckoutPayload map[string]any
	ExpiresAt       time.Time
}

type WebhookEvent struct {
	EventID         string
	ProviderOrderID string
	Status          string // "paid" | "failed" | "refunded"
	Amount          int64
	Currency        string
	RawJSON         []byte
}

type PayoutRequest struct {
	WithdrawalID    string
	UserID          string
	Currency        string
	Amount          int64
	DestinationJSON []byte
	IdempotencyKey  string
}

type PayoutResult struct {
	ProviderPayoutID string
	Status           string // "processing" | "completed" | "failed"
}

// Provider abstracts external payment gateways (e.g. Razorpay/Stripe/Cashfree).
// Activated only when economy mode is real_money and compliance checks are satisfied.
type Provider interface {
	Name() string
	CreateDepositIntent(ctx context.Context, req DepositRequest) (DepositIntent, error)
	VerifyWebhook(headers map[string]string, body []byte) (WebhookEvent, error)
	InitiatePayout(ctx context.Context, req PayoutRequest) (PayoutResult, error)
}

// DisabledProvider safely blocks real-money endpoints while running in virtual coin mode.
type DisabledProvider struct{}

func (DisabledProvider) Name() string { return "disabled" }

func (DisabledProvider) CreateDepositIntent(context.Context, DepositRequest) (DepositIntent, error) {
	return DepositIntent{}, ErrFeatureDisabled
}

func (DisabledProvider) VerifyWebhook(map[string]string, []byte) (WebhookEvent, error) {
	return WebhookEvent{}, ErrFeatureDisabled
}

func (DisabledProvider) InitiatePayout(context.Context, PayoutRequest) (PayoutResult, error) {
	return PayoutResult{}, ErrFeatureDisabled
}

// MockProvider is used in local/staging tests to simulate deposit/payout flows.
type MockProvider struct{}

func (MockProvider) Name() string { return "mock" }

func (MockProvider) CreateDepositIntent(_ context.Context, req DepositRequest) (DepositIntent, error) {
	return DepositIntent{
		ProviderOrderID: fmt.Sprintf("mock_ord_%s", req.OrderID),
		CheckoutPayload: map[string]any{
			"mock":     true,
			"order_id": req.OrderID,
			"amount":   req.Amount,
			"currency": req.Currency,
		},
		ExpiresAt: time.Now().Add(15 * time.Minute),
	}, nil
}

func (MockProvider) VerifyWebhook(_ map[string]string, body []byte) (WebhookEvent, error) {
	return WebhookEvent{
		EventID: "mock_evt",
		Status:  "paid",
		RawJSON: body,
	}, nil
}

func (MockProvider) InitiatePayout(_ context.Context, req PayoutRequest) (PayoutResult, error) {
	return PayoutResult{
		ProviderPayoutID: fmt.Sprintf("mock_pay_%s", req.WithdrawalID),
		Status:           "completed",
	}, nil
}
