package api

import (
	"log/slog"
	"net"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"mobile-ludo/backend/internal/auth"
	"mobile-ludo/backend/internal/ops"
	"mobile-ludo/backend/internal/payment"
	"mobile-ludo/backend/internal/social"
	"mobile-ludo/backend/internal/wallet"
	"mobile-ludo/backend/pkg/httpx"
)

type RateLimiter func(r *http.Request) (allowed bool, err error)

type Dependencies struct {
	Logger        *slog.Logger
	AppEnv        string
	CORSOrigins   []string
	Auth          *auth.Service
	AuthRepo      auth.Repository
	Wallet        *wallet.Service
	Store         Store
	Social        *social.Service
	Ops           ops.Repository
	Payment       payment.Provider
	GlobalLimiter RateLimiter
	AuthLimiter   RateLimiter
}

func NewRouter(d Dependencies) http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(middleware.Timeout(15 * time.Second))
	r.Use(corsMiddleware(d.CORSOrigins))
	if d.Logger != nil {
		r.Use(requestLogMiddleware(d.Logger))
	}

	payProvider := d.Payment
	if payProvider == nil {
		payProvider = payment.DisabledProvider{}
	}

	// Health & bootstrap (public)
	r.Get("/healthz", func(w http.ResponseWriter, _ *http.Request) {
		httpx.JSON(w, http.StatusOK, map[string]any{
			"status":  "ok",
			"service": "api",
			"env":     d.AppEnv,
		})
	})

	r.Get("/v1/bootstrap", func(w http.ResponseWriter, r *http.Request) {
		boot, err := d.Store.GetBootstrap(r.Context())
		if err != nil {
			httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load bootstrap config")
			return
		}
		httpx.JSON(w, http.StatusOK, boot)
	})

	// Auth routes (public, tighter rate limit)
	r.Route("/v1/auth", func(ar chi.Router) {
		if d.AuthLimiter != nil {
			ar.Use(rateLimitMiddleware(d.AuthLimiter))
		}
		ar.Post("/guest", func(w http.ResponseWriter, r *http.Request) {
			var body struct {
				DisplayName string           `json:"display_name"`
				Device      auth.DeviceInput `json:"device"`
			}
			if err := httpx.DecodeJSON(r, &body); err != nil {
				httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "invalid JSON body")
				return
			}
			body.Device.IP = parseClientIP(r.RemoteAddr)
			user, tokens, err := d.Auth.GuestLogin(r.Context(), body.DisplayName, body.Device)
			if err != nil {
				if d.Logger != nil {
					d.Logger.Error("guest login failed", "err", err, "ip", body.Device.IP)
				}
				httpx.Error(w, http.StatusInternalServerError, "AUTH_FAILED", "could not create guest session")
				return
			}
			httpx.JSON(w, http.StatusCreated, map[string]any{
				"user":   user,
				"tokens": tokens,
			})
		})

		ar.Post("/refresh", func(w http.ResponseWriter, r *http.Request) {
			var body struct {
				RefreshToken string `json:"refresh_token"`
			}
			if err := httpx.DecodeJSON(r, &body); err != nil {
				httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "invalid JSON body")
				return
			}
			user, tokens, err := d.Auth.Refresh(r.Context(), body.RefreshToken)
			if err != nil {
				httpx.Error(w, http.StatusUnauthorized, "INVALID_REFRESH", err.Error())
				return
			}
			httpx.JSON(w, http.StatusOK, map[string]any{
				"user":   user,
				"tokens": tokens,
			})
		})

		// Reserved auth provider hooks for future OAuth/OTP keys
		notImpl := func(w http.ResponseWriter, _ *http.Request) {
			httpx.Error(w, http.StatusNotImplemented, "NOT_IMPLEMENTED", "provider not yet configured")
		}
		ar.Post("/email", notImpl)
		ar.Post("/phone", notImpl)
		ar.Post("/google", notImpl)
	})

	// Authenticated routes
	r.Group(func(pr chi.Router) {
		if d.GlobalLimiter != nil {
			pr.Use(rateLimitMiddleware(d.GlobalLimiter))
		}
		pr.Use(d.Auth.Middleware(func(w http.ResponseWriter) {
			httpx.Error(w, http.StatusUnauthorized, "UNAUTHORIZED", "valid bearer access token required")
		}))

		pr.Post("/v1/auth/logout", func(w http.ResponseWriter, r *http.Request) {
			claims, _ := auth.ClaimsFromContext(r.Context())
			if err := d.Auth.Logout(r.Context(), claims.SessionID); err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "logout failed")
				return
			}
			httpx.JSON(w, http.StatusOK, map[string]bool{"ok": true})
		})

		pr.Get("/v1/me", func(w http.ResponseWriter, r *http.Request) {
			claims, _ := auth.ClaimsFromContext(r.Context())
			user, err := d.AuthRepo.GetUserByID(r.Context(), claims.UserID)
			if err != nil {
				httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "user not found")
				return
			}
			httpx.JSON(w, http.StatusOK, user)
		})

		pr.Patch("/v1/me", func(w http.ResponseWriter, r *http.Request) {
			claims, _ := auth.ClaimsFromContext(r.Context())
			var body struct {
				DisplayName string `json:"display_name"`
				AvatarID    string `json:"avatar_id"`
			}
			if err := httpx.DecodeJSON(r, &body); err != nil {
				httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "invalid JSON body")
				return
			}
			body.DisplayName = strings.TrimSpace(body.DisplayName)
			body.AvatarID = strings.TrimSpace(body.AvatarID)
			if body.DisplayName != "" && (len(body.DisplayName) < 2 || len(body.DisplayName) > 32) {
				httpx.Error(w, http.StatusBadRequest, "INVALID_DISPLAY_NAME", "display_name must be 2..32 characters")
				return
			}
			updated, err := d.Store.UpdateProfile(r.Context(), claims.UserID, body.DisplayName, body.AvatarID)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to update profile")
				return
			}
			httpx.JSON(w, http.StatusOK, updated)
		})

		// Lobby
		pr.Get("/v1/lobby/tiers", func(w http.ResponseWriter, r *http.Request) {
			boot, err := d.Store.GetBootstrap(r.Context())
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load config")
				return
			}
			currency := r.URL.Query().Get("currency")
			if currency == "" {
				currency = boot.Economy.ActiveCurrency
			}
			if currency != string(wallet.CurrencyCOIN) && !boot.Economy.RealMoneyEnabled {
				httpx.Error(w, http.StatusForbidden, "FEATURE_DISABLED", "real-money lobbies are disabled")
				return
			}
			tiers, err := d.Store.ListLobbyTiers(r.Context(), currency)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load tiers")
				return
			}
			httpx.JSON(w, http.StatusOK, map[string]any{
				"currency": currency,
				"tiers":    tiers,
			})
		})

		pr.Get("/v1/lobby/active-match", func(w http.ResponseWriter, r *http.Request) {
			claims, _ := auth.ClaimsFromContext(r.Context())
			active, err := d.Store.FindActiveMatch(r.Context(), claims.UserID)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to check active match")
				return
			}
			httpx.JSON(w, http.StatusOK, map[string]any{"active_match": active})
		})

		// Wallet (Virtual + gated real-money)
		pr.Get("/v1/wallet/balances", func(w http.ResponseWriter, r *http.Request) {
			claims, _ := auth.ClaimsFromContext(r.Context())
			boot, err := d.Store.GetBootstrap(r.Context())
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load config")
				return
			}
			coinBal, err := d.Wallet.GetUserBalances(r.Context(), claims.UserID, wallet.CurrencyCOIN)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load balances")
				return
			}
			resp := map[string]any{
				"active_currency": boot.Economy.ActiveCurrency,
				"COIN":            coinBal,
			}
			if boot.Economy.RealMoneyEnabled && boot.Economy.ActiveCurrency != string(wallet.CurrencyCOIN) {
				cur := wallet.Currency(boot.Economy.ActiveCurrency)
				rmBal, err := d.Wallet.GetUserBalances(r.Context(), claims.UserID, cur)
				if err == nil {
					resp[string(cur)] = rmBal
				}
			}
			httpx.JSON(w, http.StatusOK, resp)
		})

		pr.Get("/v1/wallet/ledger", func(w http.ResponseWriter, r *http.Request) {
			claims, _ := auth.ClaimsFromContext(r.Context())
			cur := wallet.Currency(r.URL.Query().Get("currency"))
			if cur == "" {
				cur = wallet.CurrencyCOIN
			}
			limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
			offset, _ := strconv.Atoi(r.URL.Query().Get("offset"))
			items, err := d.Wallet.ListUserLedger(r.Context(), claims.UserID, cur, limit, offset)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load ledger")
				return
			}
			httpx.JSON(w, http.StatusOK, map[string]any{
				"currency": cur,
				"entries":  items,
			})
		})

		pr.Post("/v1/wallet/daily-claim", func(w http.ResponseWriter, r *http.Request) {
			claims, _ := auth.ClaimsFromContext(r.Context())
			boot, err := d.Store.GetBootstrap(r.Context())
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load config")
				return
			}
			claimDay, err := d.Store.TryClaimDailyBonus(r.Context(), claims.UserID, time.Now().UTC())
			if err != nil {
				if err == ErrDailyAlreadyClaimed {
					httpx.Error(w, http.StatusTooManyRequests, "ALREADY_CLAIMED", "daily bonus already claimed; try again tomorrow")
					return
				}
				if d.Logger != nil {
					d.Logger.Error("daily claim failed", "err", err, "user_id", claims.UserID)
				}
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "daily claim failed")
				return
			}
			amount := boot.Economy.DailyBonus
			if amount <= 0 {
				amount = 500
			}
			tx, err := d.Wallet.GrantBonus(
				r.Context(),
				wallet.TxDailyBonus,
				claims.UserID,
				wallet.CurrencyCOIN,
				amount,
				"daily_claim",
				claimDay,
				"daily:"+claims.UserID+":"+claimDay,
			)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to credit daily bonus")
				return
			}
			bal, _ := d.Wallet.GetUserBalances(r.Context(), claims.UserID, wallet.CurrencyCOIN)
			httpx.JSON(w, http.StatusOK, map[string]any{
				"credited": amount,
				"tx_id":    tx.ID,
				"balance":  bal,
			})
		})

		// Virtual Coin Top-Up (strictly disabled when real_money_enabled is true!)
		pr.Post("/v1/wallet/virtual-topup", func(w http.ResponseWriter, r *http.Request) {
			boot, err := d.Store.GetBootstrap(r.Context())
			if err != nil || boot.Economy.RealMoneyEnabled {
				httpx.Error(w, http.StatusForbidden, "FEATURE_DISABLED", "virtual top-up is disabled in real-money mode")
				return
			}
			var body struct {
				Amount int64 `json:"amount"`
			}
			if err := httpx.DecodeJSON(r, &body); err != nil || body.Amount < 1 || body.Amount > 100000 {
				httpx.Error(w, http.StatusBadRequest, "INVALID_AMOUNT", "amount must be between 1 and 100000 coins")
				return
			}
			claims, _ := auth.ClaimsFromContext(r.Context())
			refID := uuid.NewString()
			tx, err := d.Wallet.GrantBonus(
				r.Context(),
				wallet.TxDeposit,
				claims.UserID,
				wallet.CurrencyCOIN,
				body.Amount,
				"virtual_topup",
				refID,
				"vtopup:"+claims.UserID+":"+refID,
			)
			if err != nil {
				httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to credit virtual coins")
				return
			}
			bal, _ := d.Wallet.GetUserBalances(r.Context(), claims.UserID, wallet.CurrencyCOIN)
			httpx.JSON(w, http.StatusCreated, map[string]any{
				"credited": body.Amount,
				"tx_id":    tx.ID,
				"balance":  bal,
			})
		})

		// Dormant Real-Money Endpoints (dynamically gated by DB feature_flags)
		pr.Post("/v1/wallet/deposits", func(w http.ResponseWriter, r *http.Request) {
			boot, err := d.Store.GetBootstrap(r.Context())
			if err != nil || !boot.Economy.RealMoneyEnabled || !boot.Economy.DepositsEnabled {
				httpx.Error(w, http.StatusForbidden, "FEATURE_DISABLED", "real-money deposits are currently disabled")
				return
			}
			var body struct {
				Amount   int64  `json:"amount"`
				Currency string `json:"currency"`
			}
			if err := httpx.DecodeJSON(r, &body); err != nil || body.Amount <= 0 {
				httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "valid positive amount required")
				return
			}
			claims, _ := auth.ClaimsFromContext(r.Context())
			orderID := uuid.NewString()
			intent, err := payProvider.CreateDepositIntent(r.Context(), payment.DepositRequest{
				OrderID:        orderID,
				UserID:         claims.UserID,
				Currency:       body.Currency,
				Amount:         body.Amount,
				IdempotencyKey: "dep:" + orderID,
			})
			if err != nil {
				httpx.Error(w, http.StatusForbidden, "FEATURE_DISABLED", err.Error())
				return
			}
			httpx.JSON(w, http.StatusCreated, intent)
		})

		pr.Post("/v1/wallet/withdrawals", func(w http.ResponseWriter, r *http.Request) {
			boot, err := d.Store.GetBootstrap(r.Context())
			if err != nil || !boot.Economy.RealMoneyEnabled || !boot.Economy.WithdrawalsEnabled {
				httpx.Error(w, http.StatusForbidden, "FEATURE_DISABLED", "real-money withdrawals are currently disabled")
				return
			}
			httpx.Error(w, http.StatusNotImplemented, "NOT_IMPLEMENTED", "withdrawal workflow activates in Batch 8")
		})

		pr.Post("/v1/kyc/submit", func(w http.ResponseWriter, r *http.Request) {
			boot, err := d.Store.GetBootstrap(r.Context())
			if err != nil || !boot.Economy.RealMoneyEnabled {
				httpx.Error(w, http.StatusForbidden, "FEATURE_DISABLED", "KYC is not enabled in virtual coin mode")
				return
			}
			httpx.Error(w, http.StatusNotImplemented, "NOT_IMPLEMENTED", "KYC submission workflow activates in Batch 8")
		})

		// ---- Batch 7: Store, Cosmetics, Friends, Referrals, Leaderboards & Push ----
		if d.Social != nil {
			pr.Get("/v1/store/items", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				items, loadout, err := d.Social.ListStore(r.Context(), claims.UserID)
				if err != nil {
					httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load store")
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]any{"items": items, "loadout": loadout})
			})

			pr.Post("/v1/store/buy", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				var body struct {
					ItemID string `json:"item_id"`
				}
				if err := httpx.DecodeJSON(r, &body); err != nil {
					httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "item_id required")
					return
				}
				item, bal, err := d.Social.BuyItem(r.Context(), claims.UserID, body.ItemID)
				if err != nil {
					switch err {
					case social.ErrItemNotFound:
						httpx.Error(w, http.StatusNotFound, "NOT_FOUND", err.Error())
					case social.ErrAlreadyOwned:
						httpx.Error(w, http.StatusConflict, "ALREADY_OWNED", err.Error())
					case wallet.ErrInsufficientBalance:
						httpx.Error(w, http.StatusPaymentRequired, "INSUFFICIENT_BALANCE", err.Error())
					default:
						httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "purchase failed")
					}
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]any{"item": item, "balance": bal})
			})

			pr.Post("/v1/store/equip", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				var body struct {
					ItemID string `json:"item_id"`
				}
				if err := httpx.DecodeJSON(r, &body); err != nil {
					httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "item_id required")
					return
				}
				loadout, err := d.Social.EquipItem(r.Context(), claims.UserID, body.ItemID)
				if err != nil {
					httpx.Error(w, http.StatusBadRequest, "EQUIP_FAILED", err.Error())
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]any{"loadout": loadout})
			})

			pr.Get("/v1/friends", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				friends, err := d.Social.ListFriends(r.Context(), claims.UserID)
				if err != nil {
					httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to list friends")
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]any{"friends": friends})
			})

			pr.Post("/v1/friends/request", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				var body struct {
					Username string `json:"username"`
				}
				if err := httpx.DecodeJSON(r, &body); err != nil {
					httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "username required")
					return
				}
				if err := d.Social.SendFriendRequest(r.Context(), claims.UserID, body.Username); err != nil {
					httpx.Error(w, http.StatusBadRequest, "FRIEND_REQUEST_FAILED", err.Error())
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]bool{"ok": true})
			})

			pr.Post("/v1/friends/accept", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				var body struct {
					UserID string `json:"user_id"`
				}
				if err := httpx.DecodeJSON(r, &body); err != nil {
					httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "user_id required")
					return
				}
				if err := d.Social.AcceptFriendRequest(r.Context(), claims.UserID, body.UserID); err != nil {
					httpx.Error(w, http.StatusBadRequest, "ACCEPT_FAILED", err.Error())
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]bool{"ok": true})
			})

			pr.Get("/v1/referrals/me", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				sum, err := d.Social.GetReferralSummary(r.Context(), claims.UserID)
				if err != nil {
					httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load referral")
					return
				}
				httpx.JSON(w, http.StatusOK, sum)
			})

			pr.Post("/v1/referrals/redeem", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				var body struct {
					Code string `json:"code"`
				}
				if err := httpx.DecodeJSON(r, &body); err != nil {
					httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "code required")
					return
				}
				reward, err := d.Social.RedeemReferral(r.Context(), claims.UserID, body.Code)
				if err != nil {
					httpx.Error(w, http.StatusBadRequest, "REFERRAL_FAILED", err.Error())
					return
				}
				bal, _ := d.Wallet.GetUserBalances(r.Context(), claims.UserID, wallet.CurrencyCOIN)
				httpx.JSON(w, http.StatusOK, map[string]any{"reward": reward, "balance": bal})
			})

			pr.Get("/v1/leaderboards", func(w http.ResponseWriter, r *http.Request) {
				period := r.URL.Query().Get("period")
				limit, _ := strconv.Atoi(r.URL.Query().Get("limit"))
				entries, err := d.Social.GetLeaderboard(r.Context(), period, limit)
				if err != nil {
					httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load leaderboard")
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]any{"period": period, "entries": entries})
			})

			pr.Post("/v1/devices/push-token", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				var body struct {
					PushToken string `json:"push_token"`
				}
				if err := httpx.DecodeJSON(r, &body); err != nil {
					httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "push_token required")
					return
				}
				if err := d.Social.RegisterPushToken(r.Context(), claims.UserID, claims.DeviceID, body.PushToken); err != nil {
					httpx.Error(w, http.StatusBadRequest, "INVALID_PUSH_TOKEN", err.Error())
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]bool{"ok": true})
			})
		}

		// ---- Batch 8: Tournaments & RBAC Admin Ops ----
		if d.Ops != nil {
			pr.Get("/v1/tournaments", func(w http.ResponseWriter, r *http.Request) {
				list, err := d.Ops.ListTournaments(r.Context())
				if err != nil {
					httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load tournaments")
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]any{"tournaments": list})
			})

			pr.Post("/v1/tournaments/{id}/join", func(w http.ResponseWriter, r *http.Request) {
				claims, _ := auth.ClaimsFromContext(r.Context())
				tid := chi.URLParam(r, "id")
				tv, err := d.Ops.JoinTournament(r.Context(), tid, claims.UserID)
				if err != nil {
					httpx.Error(w, http.StatusBadRequest, "JOIN_FAILED", err.Error())
					return
				}
				httpx.JSON(w, http.StatusOK, map[string]any{"tournament": tv})
			})

			// Strict RBAC admin endpoints (never accessible to normal player role!)
			pr.Route("/v1/admin", func(adm chi.Router) {
				adm.Use(func(next http.Handler) http.Handler {
					return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
						claims, ok := auth.ClaimsFromContext(r.Context())
						if !ok || !ops.IsAdminRole(claims.Role) {
							httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "admin privileges required")
							return
						}
						next.ServeHTTP(w, r)
					})
				})

				adm.Get("/overview", func(w http.ResponseWriter, r *http.Request) {
					ov, err := d.Ops.GetAdminOverview(r.Context())
					if err != nil {
						httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to load overview")
						return
					}
					httpx.JSON(w, http.StatusOK, ov)
				})

				adm.Patch("/feature-flags/{key}", func(w http.ResponseWriter, r *http.Request) {
					claims, _ := auth.ClaimsFromContext(r.Context())
					if !ops.CanMutateConfig(claims.Role) {
						httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "only admin role may modify feature flags")
						return
					}
					var body struct {
						Enabled bool `json:"enabled"`
					}
					if err := httpx.DecodeJSON(r, &body); err != nil {
						httpx.Error(w, http.StatusBadRequest, "INVALID_PAYLOAD", "enabled boolean required")
						return
					}
					key := chi.URLParam(r, "key")
					if err := d.Ops.SetFeatureFlag(r.Context(), claims.UserID, key, body.Enabled); err != nil {
						httpx.Error(w, http.StatusBadRequest, "FLAG_UPDATE_FAILED", err.Error())
						return
					}
					httpx.JSON(w, http.StatusOK, map[string]any{"key": key, "enabled": body.Enabled})
				})

				adm.Get("/fraud-flags", func(w http.ResponseWriter, r *http.Request) {
					flags, err := d.Ops.ListFraudFlags(r.Context(), true, 50)
					if err != nil {
						httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "failed to list fraud flags")
						return
					}
					httpx.JSON(w, http.StatusOK, map[string]any{"flags": flags})
				})

				adm.Post("/fraud-flags/{id}/resolve", func(w http.ResponseWriter, r *http.Request) {
					claims, _ := auth.ClaimsFromContext(r.Context())
					if !ops.CanMutateConfig(claims.Role) {
						httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "only admin role may resolve fraud flags")
						return
					}
					if err := d.Ops.ResolveFraudFlag(r.Context(), claims.UserID, chi.URLParam(r, "id")); err != nil {
						httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "resolve failed")
						return
					}
					httpx.JSON(w, http.StatusOK, map[string]bool{"ok": true})
				})

				adm.Get("/matches/{id}/replay", func(w http.ResponseWriter, r *http.Request) {
					replay, err := d.Ops.GetMatchReplay(r.Context(), chi.URLParam(r, "id"))
					if err != nil {
						httpx.Error(w, http.StatusNotFound, "NOT_FOUND", "match replay not found")
						return
					}
					httpx.JSON(w, http.StatusOK, replay)
				})

				adm.Post("/users/{id}/ban", func(w http.ResponseWriter, r *http.Request) {
					claims, _ := auth.ClaimsFromContext(r.Context())
					if !ops.CanMutateConfig(claims.Role) {
						httpx.Error(w, http.StatusForbidden, "FORBIDDEN", "only admin role may ban users")
						return
					}
					var body struct {
						Reason string `json:"reason"`
					}
					_ = httpx.DecodeJSON(r, &body)
					if err := d.Ops.BanUser(r.Context(), claims.UserID, chi.URLParam(r, "id"), body.Reason); err != nil {
						httpx.Error(w, http.StatusInternalServerError, "INTERNAL_ERROR", "ban failed")
						return
					}
					httpx.JSON(w, http.StatusOK, map[string]bool{"ok": true})
				})
			})
		}
	})

	return r
}

func corsMiddleware(allowed []string) func(http.Handler) http.Handler {
	allowAll := len(allowed) == 0 || (len(allowed) == 1 && allowed[0] == "*")
	set := make(map[string]bool, len(allowed))
	for _, o := range allowed {
		set[o] = true
	}
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			origin := r.Header.Get("Origin")
			if allowAll {
				w.Header().Set("Access-Control-Allow-Origin", "*")
			} else if origin != "" && set[origin] {
				w.Header().Set("Access-Control-Allow-Origin", origin)
				w.Header().Set("Vary", "Origin")
			}
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Request-ID")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS")
			if r.Method == http.MethodOptions {
				w.WriteHeader(http.StatusNoContent)
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func requestLogMiddleware(log *slog.Logger) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			start := time.Now()
			ww := middleware.NewWrapResponseWriter(w, r.ProtoMajor)
			next.ServeHTTP(ww, r)
			log.Info("http",
				"method", r.Method,
				"path", r.URL.Path,
				"status", ww.Status(),
				"dur_ms", time.Since(start).Milliseconds(),
				"req_id", middleware.GetReqID(r.Context()),
			)
		})
	}
}

func rateLimitMiddleware(limiter RateLimiter) func(http.Handler) http.Handler {
	return func(next http.Handler) http.Handler {
		return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			ok, err := limiter(r)
			if err != nil {
				// Fail open on transient Redis blips so valid gameplay isn't hard-downed.
				next.ServeHTTP(w, r)
				return
			}
			if !ok {
				httpx.Error(w, http.StatusTooManyRequests, "RATE_LIMITED", "too many requests")
				return
			}
			next.ServeHTTP(w, r)
		})
	}
}

func parseClientIP(addr string) string {
	host := addr
	if h, _, err := net.SplitHostPort(addr); err == nil {
		host = h
	}
	ip := net.ParseIP(strings.Trim(host, "[]"))
	if ip == nil {
		return ""
	}
	return ip.String()
}
