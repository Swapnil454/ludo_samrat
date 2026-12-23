package api

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"mobile-ludo/backend/internal/auth"
	"mobile-ludo/backend/internal/payment"
	"mobile-ludo/backend/internal/wallet"
)

func newTestServer(t *testing.T) (http.Handler, *MemoryStore) {
	t.Helper()
	authRepo := auth.NewMemoryRepository()
	walletRepo := wallet.NewMemoryRepository()
	walletSvc := wallet.NewService(walletRepo)
	store := NewMemoryStore(authRepo)

	authSvc := auth.NewService(authRepo, "test-secret-key-at-least-32-chars-long!", 15*time.Minute, 24*time.Hour)
	authSvc.OnNewUser(func(ctx context.Context, userID string) error {
		_, err := walletSvc.GrantBonus(ctx, wallet.TxStarterBonus, userID, wallet.CurrencyCOIN, 5000, "user", userID, "starter:"+userID)
		return err
	})

	h := NewRouter(Dependencies{
		AppEnv:   "test",
		Auth:     authSvc,
		AuthRepo: authRepo,
		Wallet:   walletSvc,
		Store:    store,
		Payment:  payment.MockProvider{},
	})
	return h, store
}

func doJSON(t *testing.T, h http.Handler, method, path, bearer string, body any) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatal(err)
		}
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	rec := httptest.NewRecorder()
	h.ServeHTTP(rec, req)
	return rec
}

func TestEndToEndAuthLobbyWalletAndFeatureGate(t *testing.T) {
	h, store := newTestServer(t)

	// 1. Bootstrap starts in virtual coin mode with real_money disabled.
	rec := doJSON(t, h, http.MethodGet, "/v1/bootstrap", "", nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("bootstrap status %d: %s", rec.Code, rec.Body.String())
	}
	var boot BootstrapResponse
	if err := json.Unmarshal(rec.Body.Bytes(), &boot); err != nil {
		t.Fatal(err)
	}
	if boot.Economy.Mode != "virtual" || boot.Economy.RealMoneyEnabled {
		t.Fatalf("unexpected bootstrap economy: %+v", boot.Economy)
	}

	// 2. Guest login creates user + grants 5000 starter coins.
	rec = doJSON(t, h, http.MethodPost, "/v1/auth/guest", "", map[string]any{
		"display_name": "Swapnil",
		"device":       map[string]any{"device_id": "dev-1", "platform": "android"},
	})
	if rec.Code != http.StatusCreated {
		t.Fatalf("guest login status %d: %s", rec.Code, rec.Body.String())
	}
	var loginResp struct {
		User   auth.User      `json:"user"`
		Tokens auth.TokenPair `json:"tokens"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &loginResp); err != nil {
		t.Fatal(err)
	}
	access := loginResp.Tokens.AccessToken
	refresh := loginResp.Tokens.RefreshToken

	// 3. Unauthenticated request to /v1/me is rejected.
	if rec := doJSON(t, h, http.MethodGet, "/v1/me", "", nil); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on /v1/me without token, got %d", rec.Code)
	}

	// 4. Refresh rotates token and old refresh token is rejected on reuse.
	rec = doJSON(t, h, http.MethodPost, "/v1/auth/refresh", "", map[string]string{"refresh_token": refresh})
	if rec.Code != http.StatusOK {
		t.Fatalf("refresh status %d: %s", rec.Code, rec.Body.String())
	}
	if rec := doJSON(t, h, http.MethodPost, "/v1/auth/refresh", "", map[string]string{"refresh_token": refresh}); rec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on reused refresh token, got %d", rec.Code)
	}

	// 5. Profile update & lobby tiers.
	rec = doJSON(t, h, http.MethodPatch, "/v1/me", access, map[string]string{"display_name": "Ludo King"})
	if rec.Code != http.StatusOK {
		t.Fatalf("patch /v1/me status %d: %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, h, http.MethodGet, "/v1/lobby/tiers", access, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("lobby tiers status %d: %s", rec.Code, rec.Body.String())
	}

	// 6. Balances show 5000 starter coins; daily claim adds 500 once then blocks with 429.
	rec = doJSON(t, h, http.MethodPost, "/v1/wallet/daily-claim", access, nil)
	if rec.Code != http.StatusOK {
		t.Fatalf("daily claim status %d: %s", rec.Code, rec.Body.String())
	}
	rec = doJSON(t, h, http.MethodPost, "/v1/wallet/daily-claim", access, nil)
	if rec.Code != http.StatusTooManyRequests {
		t.Fatalf("expected 429 on second daily claim, got %d", rec.Code)
	}
	rec = doJSON(t, h, http.MethodGet, "/v1/wallet/balances", access, nil)
	var balResp map[string]any
	if err := json.Unmarshal(rec.Body.Bytes(), &balResp); err != nil {
		t.Fatal(err)
	}
	coin := balResp["COIN"].(map[string]any)
	if int64(coin["total"].(float64)) != 5500 {
		t.Fatalf("expected 5500 coins, got %v", coin["total"])
	}

	// 7. Ledger shows starter + daily entries.
	rec = doJSON(t, h, http.MethodGet, "/v1/wallet/ledger", access, nil)
	var ledResp struct {
		Entries []wallet.LedgerEntryView `json:"entries"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &ledResp); err != nil {
		t.Fatal(err)
	}
	if len(ledResp.Entries) != 2 {
		t.Fatalf("expected 2 ledger entries, got %d", len(ledResp.Entries))
	}

	// 8. Real-money deposit endpoint is blocked when flag is off.
	rec = doJSON(t, h, http.MethodPost, "/v1/wallet/deposits", access, map[string]any{"amount": 10000, "currency": "INR"})
	if rec.Code != http.StatusForbidden {
		t.Fatalf("expected 403 FEATURE_DISABLED while flag is off, got %d", rec.Code)
	}

	// 9. Flipping server-side feature flags dynamically unlocks deposit intent without rebuild.
	store.Flags["real_money_enabled"] = true
	store.Flags["deposits_enabled"] = true
	rec = doJSON(t, h, http.MethodPost, "/v1/wallet/deposits", access, map[string]any{"amount": 10000, "currency": "INR"})
	if rec.Code != http.StatusCreated {
		t.Fatalf("expected 201 after enabling flags, got %d: %s", rec.Code, rec.Body.String())
	}
}
