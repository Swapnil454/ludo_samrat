package realtime

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"

	"github.com/coder/websocket"

	"mobile-ludo/backend/internal/auth"
	"mobile-ludo/backend/internal/game"
	"mobile-ludo/backend/internal/wallet"
	"mobile-ludo/backend/pkg/rng"
)

func setupTestWS(t *testing.T, tier MatchConfig) (*httptest.Server, *Hub, *auth.Service, *wallet.Service, *wallet.MemoryRepository, *MemoryMatchRepository) {
	t.Helper()
	authRepo := auth.NewMemoryRepository()
	authSvc := auth.NewService(authRepo, "test-ws-secret-key-at-least-32-chars!!", 15*time.Minute, 24*time.Hour)
	walletRepo := wallet.NewMemoryRepository()
	walletSvc := wallet.NewService(walletRepo)
	matchRepo := NewMemoryMatchRepository(tier)

	hub := NewHub(HubOptions{
		NodeID:              "test-node",
		BotDelay:            2 * time.Millisecond,
		TurnTimeoutOverride: 5 * time.Second,
		CommandRatePerSec:   1000,
		CommandBurst:        1000,
		Auth:                authSvc,
		MatchRepo:           matchRepo,
		Wallet:              walletSvc,
	})

	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/ws", hub.ServeWS)
	srv := httptest.NewServer(mux)
	t.Cleanup(srv.Close)
	return srv, hub, authSvc, walletSvc, walletRepo, matchRepo
}

func dialWS(t *testing.T, srvURL, token string) *websocket.Conn {
	t.Helper()
	wsURL := "ws" + strings.TrimPrefix(srvURL, "http") + "/v1/ws"
	hdr := http.Header{}
	if token != "" {
		hdr.Set("Authorization", "Bearer "+token)
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	conn, _, err := websocket.Dial(ctx, wsURL, &websocket.DialOptions{HTTPHeader: hdr})
	if err != nil {
		t.Fatalf("dial ws failed: %v", err)
	}
	conn.SetReadLimit(65536)
	return conn
}

func writeRaw(ctx context.Context, conn *websocket.Conn, s string) error {
	return conn.Write(ctx, websocket.MessageText, []byte(s))
}

func writeCmd(ctx context.Context, conn *websocket.Conn, cmdType, matchID string, payload any) error {
	var raw json.RawMessage
	if payload != nil {
		b, err := json.Marshal(payload)
		if err != nil {
			return err
		}
		raw = b
	}
	b, err := json.Marshal(ClientEnvelope{V: 1, Type: cmdType, MatchID: matchID, Payload: raw})
	if err != nil {
		return err
	}
	return conn.Write(ctx, websocket.MessageText, b)
}

func readEnv(ctx context.Context, conn *websocket.Conn) (struct {
	V       int             `json:"v"`
	Type    string          `json:"type"`
	Seq     uint64          `json:"seq"`
	MatchID string          `json:"match_id"`
	Payload json.RawMessage `json:"payload"`
}, error) {
	var out struct {
		V       int             `json:"v"`
		Type    string          `json:"type"`
		Seq     uint64          `json:"seq"`
		MatchID string          `json:"match_id"`
		Payload json.RawMessage `json:"payload"`
	}
	_, data, err := conn.Read(ctx)
	if err != nil {
		return out, err
	}
	err = json.Unmarshal(data, &out)
	return out, err
}

func TestSecurityValidationAndAuthGuard(t *testing.T) {
	tier := MatchConfig{
		ID: "tier-sec", Mode: game.ModeQuick, PlayerCount: 2, TokensPerPlayer: 1,
		Currency: wallet.CurrencyCOIN, EntryFee: 100, RakeBps: 1000, QuickFirstWins: true, AllowBots: true, Enabled: true,
	}
	srv, _, authSvc, _, _, _ := setupTestWS(t, tier)

	// 1. Unauthenticated upgrade MUST fail with 401.
	wsURL := "ws" + strings.TrimPrefix(srv.URL, "http") + "/v1/ws"
	_, resp, err := websocket.Dial(context.Background(), wsURL, nil)
	if err == nil || resp == nil || resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 on unauth WS upgrade, got resp=%v err=%v", resp, err)
	}

	// 2. Connect authenticated and send malformed/injection inputs.
	_, tokens, err := authSvc.GuestLogin(context.Background(), "SecTester", auth.DeviceInput{DeviceID: "d1", Platform: "android"})
	if err != nil {
		t.Fatal(err)
	}
	conn := dialWS(t, srv.URL, tokens.AccessToken)
	defer conn.Close(websocket.StatusNormalClosure, "")

	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	welcome, err := readEnv(ctx, conn)
	if err != nil || welcome.Type != EvtWelcome {
		t.Fatalf("expected WELCOME, got %+v err=%v", welcome, err)
	}

	badFrames := []string{
		`{"v":2,"type":"PING"}`,                                          // wrong version
		`{"v":1,"type":"PING","extra":"evil"}`,                           // unknown field
		`{"v":1,"type":"JOIN_PRIVATE","payload":{"room_code":"DROP;1"}}`, // invalid room code
		`{"v":1,"type":"MOVE_TOKEN","payload":{"token_id":99}}`,          // out-of-range token_id
		`{"v":1,"type":"SEND_EMOTE","payload":{"emote_id":"<script>"}}`,  // non-allowlisted emote
	}
	for _, bf := range badFrames {
		if err := writeRaw(ctx, conn, bf); err != nil {
			t.Fatal(err)
		}
		reply, err := readEnv(ctx, conn)
		if err != nil || reply.Type != EvtError {
			t.Fatalf("expected ERROR for bad frame %s, got %+v err=%v", bf, reply, err)
		}
	}
}

func TestConcurrent50MatchesZeroSumAndProvablyFair(t *testing.T) {
	const numMatches = 50
	const playersPerMatch = 4
	tier := MatchConfig{
		ID: "tier-load", Mode: game.ModeQuick, PlayerCount: playersPerMatch, TokensPerPlayer: 1,
		Currency: wallet.CurrencyCOIN, EntryFee: 100, RakeBps: 1000, TurnTimeoutSec: 5,
		MaxMissedTurns: 3, RequireSixToExit: false, QuickFirstWins: true, AllowBots: false, Enabled: true,
	}
	srv, hub, authSvc, walletSvc, walletRepo, _ := setupTestWS(t, tier)

	var wg sync.WaitGroup
	errs := make(chan error, numMatches*playersPerMatch)

	// Launch 50 concurrent 4-player matches (200 real WS clients!).
	for m := range numMatches {
		_ = m
		// Create 4 funded players.
		type pClient struct {
			uid  string
			conn *websocket.Conn
		}
		players := make([]pClient, playersPerMatch)
		for i := range playersPerMatch {
			user, tokens, err := authSvc.GuestLogin(context.Background(), "BotPlayer", auth.DeviceInput{DeviceID: "load-dev", Platform: "android"})
			if err != nil {
				t.Fatal(err)
			}
			if _, err := walletSvc.GrantBonus(context.Background(), wallet.TxStarterBonus, user.ID, wallet.CurrencyCOIN, 1000, "user", user.ID, "starter:"+user.ID); err != nil {
				t.Fatal(err)
			}
			conn := dialWS(t, srv.URL, tokens.AccessToken)
			players[i] = pClient{uid: user.ID, conn: conn}
		}

		for _, pc := range players {
			wg.Add(1)
			go func(p pClient) {
				defer wg.Done()
				defer p.conn.Close(websocket.StatusNormalClosure, "")

				ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
				defer cancel()

				var mySeat = -1
				var matchID string
				var seedHash string

				// Read WELCOME, then join queue.
				_, err := readEnv(ctx, p.conn)
				if err != nil {
					errs <- err
					return
				}
				if err := writeCmd(ctx, p.conn, CmdJoinQueue, "", JoinQueuePayload{ConfigID: tier.ID}); err != nil {
					errs <- err
					return
				}

				for {
					env, err := readEnv(ctx, p.conn)
					if err != nil {
						errs <- err
						return
					}
					switch env.Type {
					case EvtMatchFound:
						var pl struct {
							MatchID        string `json:"match_id"`
							ServerSeedHash string `json:"server_seed_hash"`
						}
						_ = json.Unmarshal(env.Payload, &pl)
						matchID = pl.MatchID
						seedHash = pl.ServerSeedHash

					case EvtRoomSnapshot:
						var pl struct {
							CurrentSeat int `json:"current_seat"`
							Players     []struct {
								Seat   int    `json:"seat"`
								UserID string `json:"user_id"`
							} `json:"players"`
						}
						_ = json.Unmarshal(env.Payload, &pl)
						for _, sp := range pl.Players {
							if sp.UserID == p.uid {
								mySeat = sp.Seat
							}
						}
						if pl.CurrentSeat == mySeat {
							_ = writeCmd(ctx, p.conn, CmdRollDice, matchID, nil)
						}

					case EvtTurnStarted:
						var pl struct {
							Seat  int    `json:"seat"`
							Phase string `json:"phase"`
						}
						_ = json.Unmarshal(env.Payload, &pl)
						if pl.Seat == mySeat && pl.Phase == string(game.PhaseAwaitingRoll) {
							_ = writeCmd(ctx, p.conn, CmdRollDice, matchID, nil)
						}

					case EvtDiceRolled:
						var pl struct {
							Seat       int   `json:"seat"`
							LegalMoves []int `json:"legal_moves"`
							AutoSkip   bool  `json:"auto_skip"`
						}
						_ = json.Unmarshal(env.Payload, &pl)
						if pl.Seat == mySeat && !pl.AutoSkip && len(pl.LegalMoves) > 0 {
							_ = writeCmd(ctx, p.conn, CmdMoveToken, matchID, MoveTokenPayload{TokenID: pl.LegalMoves[0]})
						}

					case EvtError:
						t.Errorf("unexpected WS error for match %s: %s", matchID, string(env.Payload))

					case EvtMatchEnded:
						var pl struct {
							ServerSeed string `json:"server_seed"`
						}
						_ = json.Unmarshal(env.Payload, &pl)
						if ok, err := rng.VerifySeedCommit(pl.ServerSeed, seedHash); err != nil || !ok {
							t.Errorf("provably-fair seed verify failed for match %s", matchID)
						}
						return
					}
				}
			}(pc)
		}
	}

	wg.Wait()
	close(errs)
	for err := range errs {
		t.Fatalf("client error during load test: %v", err)
	}

	// Give room cleanup callbacks a tiny window to finish deleting map entries.
	deadline := time.Now().Add(2 * time.Second)
	for hub.ActiveRooms() > 0 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	if active := hub.ActiveRooms(); active != 0 {
		t.Fatalf("expected 0 leaked rooms, got %d", active)
	}
	if sum := walletRepo.TotalSum(wallet.CurrencyCOIN); sum != 0 {
		t.Fatalf("double-entry zero-sum invariant violated: %d", sum)
	}
	// 50 matches * 400 pot * 10% rake = 2000 house rake.
	if rake := walletRepo.BalanceOf(wallet.SystemAccount("house_rake", wallet.CurrencyCOIN, wallet.BucketHouseRake)); rake != 2000 {
		t.Fatalf("expected house_rake=2000, got %d", rake)
	}
}

func TestStuckEscrowReconciler(t *testing.T) {
	ctx := context.Background()
	walletRepo := wallet.NewMemoryRepository()
	walletSvc := wallet.NewService(walletRepo)
	matchRepo := NewMemoryMatchRepository()

	for _, uid := range []string{"p1", "p2"} {
		if _, err := walletSvc.GrantBonus(ctx, wallet.TxStarterBonus, uid, wallet.CurrencyCOIN, 500, "user", uid, "starter:"+uid); err != nil {
			t.Fatal(err)
		}
	}
	lock, err := walletSvc.LockMatchEscrow(ctx, "stuck-1", wallet.CurrencyCOIN, 200, []string{"p1", "p2"})
	if err != nil {
		t.Fatal(err)
	}
	if err := matchRepo.CreateMatch(ctx, MatchRecord{
		ID: "stuck-1", ConfigID: "c1", Status: "escrowed", Currency: wallet.CurrencyCOIN,
		EntryFee: 200, PotTotal: 400, UpdatedAt: time.Now().UTC().Add(-3 * time.Hour),
		Players: []MatchPlayerRecord{
			{Seat: 0, UserID: "p1", EntryPaid: 200, SourceBuckets: lock.PlayerSplits["p1"]},
			{Seat: 2, UserID: "p2", EntryPaid: 200, SourceBuckets: lock.PlayerSplits["p2"]},
		},
	}); err != nil {
		t.Fatal(err)
	}

	refunded, err := ReconcileStaleEscrows(ctx, matchRepo, walletSvc, time.Now().UTC().Add(-2*time.Hour), 10)
	if err != nil || refunded != 1 {
		t.Fatalf("expected 1 refunded match, got %d err=%v", refunded, err)
	}
	b1, _ := walletSvc.GetUserBalances(ctx, "p1", wallet.CurrencyCOIN)
	if b1.Bonus != 500 {
		t.Fatalf("expected p1 refunded to 500 bonus, got %+v", b1)
	}
	if sum := walletRepo.TotalSum(wallet.CurrencyCOIN); sum != 0 {
		t.Fatalf("zero-sum invariant violated: %d", sum)
	}
}
