package realtime

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"log/slog"
	"math/big"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/coder/websocket"
	"github.com/google/uuid"

	"mobile-ludo/backend/internal/auth"
	"mobile-ludo/backend/internal/game"
	"mobile-ludo/backend/internal/wallet"
	"mobile-ludo/backend/pkg/rng"
)

const roomCodeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

type HubOptions struct {
	NodeID              string
	AllowedOrigins      []string
	BotDelay            time.Duration
	TurnTimeoutOverride time.Duration
	CommandRatePerSec   float64 // Default: 6/s
	CommandBurst        float64 // Default: 12
	EmoteRatePerSec     float64 // Default: 1/s
	EmoteBurst          float64 // Default: 3
	Auth                *auth.Service
	MatchRepo           MatchRepository
	Wallet              *wallet.Service
	Logger              *slog.Logger
	CheckCurrencyActive func(ctx context.Context, cur wallet.Currency) bool
}

type Client struct {
	userID       string
	conn         *websocket.Conn
	send         chan []byte
	cmdLimiter   *TokenBucket
	emoteLimiter *TokenBucket
	closeOnce    sync.Once
	closed       chan struct{}
}

func newClient(userID string, conn *websocket.Conn, cmdRate, cmdBurst, emoteRate, emoteBurst float64) *Client {
	if cmdRate <= 0 {
		cmdRate = 6
	}
	if cmdBurst <= 0 {
		cmdBurst = 12
	}
	if emoteRate <= 0 {
		emoteRate = 1
	}
	if emoteBurst <= 0 {
		emoteBurst = 3
	}
	return &Client{
		userID:       userID,
		conn:         conn,
		send:         make(chan []byte, 64),
		cmdLimiter:   NewTokenBucket(cmdRate, cmdBurst),
		emoteLimiter: NewTokenBucket(emoteRate, emoteBurst),
		closed:       make(chan struct{}),
	}
}

func (c *Client) SendJSON(env ServerEnvelope) {
	data, err := json.Marshal(env)
	if err != nil {
		return
	}
	c.SendRaw(data)
}

func (c *Client) SendRaw(data []byte) {
	select {
	case <-c.closed:
		return
	case c.send <- data:
	default:
		// Drop for slow consumers rather than stalling room actors.
	}
}

func (c *Client) Close(code websocket.StatusCode, reason string) {
	c.closeOnce.Do(func() {
		close(c.closed)
		_ = c.conn.Close(code, reason)
	})
}

type privateLobby struct {
	roomCode  string
	matchID   string
	hostID    string
	config    MatchConfig
	players   []string // userIDs in join order
	createdAt time.Time
}

type Hub struct {
	opts HubOptions

	mu             sync.Mutex
	clients        map[string]*Client       // userID -> active socket
	rooms          map[string]*Room         // matchID -> active room
	userMatch      map[string]string        // userID -> active matchID
	queues         map[string][]string      // configID -> queued userIDs
	userQueue      map[string]string        // userID -> configID
	privateByCode  map[string]*privateLobby // roomCode -> lobby
	privateByUser  map[string]string        // userID -> roomCode
}

func NewHub(opts HubOptions) *Hub {
	if opts.NodeID == "" {
		opts.NodeID = "gs-node-1"
	}
	if opts.Logger == nil {
		opts.Logger = slog.Default()
	}
	return &Hub{
		opts:          opts,
		clients:       make(map[string]*Client),
		rooms:         make(map[string]*Room),
		userMatch:     make(map[string]string),
		queues:        make(map[string][]string),
		userQueue:     make(map[string]string),
		privateByCode: make(map[string]*privateLobby),
		privateByUser: make(map[string]string),
	}
}

// ActiveRooms returns count of currently running match rooms.
func (h *Hub) ActiveRooms() int {
	h.mu.Lock()
	defer h.mu.Unlock()
	return len(h.rooms)
}

// ServeWS authenticates the request BEFORE upgrading, then runs reader & writer loops.
func (h *Hub) ServeWS(w http.ResponseWriter, r *http.Request) {
	token := auth.ExtractBearerToken(r)
	if token == "" {
		token = strings.TrimSpace(r.URL.Query().Get("token"))
	}
	if token == "" {
		http.Error(w, `{"error":{"code":"UNAUTHORIZED","message":"missing bearer token"}}`, http.StatusUnauthorized)
		return
	}
	claims, err := h.opts.Auth.VerifyAccessToken(token)
	if err != nil {
		http.Error(w, `{"error":{"code":"UNAUTHORIZED","message":"invalid token"}}`, http.StatusUnauthorized)
		return
	}

	acceptOpts := &websocket.AcceptOptions{}
	if len(h.opts.AllowedOrigins) > 0 && !(len(h.opts.AllowedOrigins) == 1 && h.opts.AllowedOrigins[0] == "*") {
		acceptOpts.OriginPatterns = h.opts.AllowedOrigins
	} else {
		acceptOpts.InsecureSkipVerify = true
	}

	conn, err := websocket.Accept(w, r, acceptOpts)
	if err != nil {
		h.opts.Logger.Warn("ws accept failed", "err", err)
		return
	}
	conn.SetReadLimit(MaxFrameBytes)

	client := newClient(claims.UserID, conn, h.opts.CommandRatePerSec, h.opts.CommandBurst, h.opts.EmoteRatePerSec, h.opts.EmoteBurst)
	activeMatchID := h.registerClient(client)

	client.SendJSON(NewServerEnvelope(EvtWelcome, "", "", 0, map[string]any{
		"user_id":         client.userID,
		"server_ts_ms":    time.Now().UTC().UnixMilli(),
		"active_match_id": nullableStr(activeMatchID),
	}))

	// Writer goroutine
	go func() {
		defer client.Close(websocket.StatusNormalClosure, "")
		for {
			select {
			case <-client.closed:
				return
			case msg := <-client.send:
				writeCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
				err := conn.Write(writeCtx, websocket.MessageText, msg)
				cancel()
				if err != nil {
					return
				}
			}
		}
	}()

	// Reader loop
	defer h.unregisterClient(client)
	for {
		readCtx, cancel := context.WithTimeout(r.Context(), 90*time.Second)
		msgType, data, err := conn.Read(readCtx)
		cancel()
		if err != nil {
			return
		}
		if msgType != websocket.MessageText {
			client.SendJSON(errorEnv("", "", "INVALID_PAYLOAD", "text JSON frames required"))
			continue
		}
		if !client.cmdLimiter.Allow() {
			client.SendJSON(errorEnv("", "", "RATE_LIMITED", "too many commands"))
			continue
		}
		env, err := ParseClientEnvelope(data)
		if err != nil {
			client.SendJSON(errorEnv("", "", "INVALID_PAYLOAD", err.Error()))
			continue
		}
		h.handleCommand(r.Context(), client, env)
	}
}

func (h *Hub) registerClient(c *Client) string {
	h.mu.Lock()
	defer h.mu.Unlock()

	if prev, ok := h.clients[c.userID]; ok && prev != c {
		prev.Close(websocket.StatusPolicyViolation, "replaced by newer connection")
	}
	h.clients[c.userID] = c
	return h.userMatch[c.userID]
}

func (h *Hub) unregisterClient(c *Client) {
	c.Close(websocket.StatusNormalClosure, "")

	h.mu.Lock()
	cur, ok := h.clients[c.userID]
	if ok && cur == c {
		delete(h.clients, c.userID)
	}
	h.removeFromQueueLocked(c.userID)
	matchID := h.userMatch[c.userID]
	room := h.rooms[matchID]
	h.mu.Unlock()

	if room != nil {
		room.enqueue(roomCmd{kind: rcDetach, userID: c.userID, client: c})
	}
}

func (h *Hub) handleCommand(ctx context.Context, c *Client, env ClientEnvelope) {
	switch env.Type {
	case CmdPing:
		c.SendJSON(NewServerEnvelope(EvtPong, "", env.ReqID, 0, map[string]any{
			"server_ts_ms": time.Now().UTC().UnixMilli(),
		}))

	case CmdJoinQueue:
		p, err := DecodeStrictPayload[JoinQueuePayload](env.Payload)
		if err != nil || !ValidateConfigID(p.ConfigID) {
			c.SendJSON(errorEnv("", env.ReqID, "INVALID_PAYLOAD", "valid config_id required"))
			return
		}
		h.handleJoinQueue(ctx, c, env.ReqID, p.ConfigID)

	case CmdLeaveQueue:
		h.mu.Lock()
		h.removeFromQueueLocked(c.userID)
		h.mu.Unlock()
		c.SendJSON(NewServerEnvelope(EvtQueueLeft, "", env.ReqID, 0, map[string]any{}))

	case CmdCreatePrivate:
		p, err := DecodeStrictPayload[JoinQueuePayload](env.Payload)
		if err != nil || !ValidateConfigID(p.ConfigID) {
			c.SendJSON(errorEnv("", env.ReqID, "INVALID_PAYLOAD", "valid config_id required"))
			return
		}
		h.handleCreatePrivate(ctx, c, env.ReqID, p.ConfigID)

	case CmdJoinPrivate:
		p, err := DecodeStrictPayload[JoinPrivatePayload](env.Payload)
		if err != nil {
			c.SendJSON(errorEnv("", env.ReqID, "INVALID_PAYLOAD", "valid room_code required"))
			return
		}
		code, ok := ValidateRoomCode(p.RoomCode)
		if !ok {
			c.SendJSON(errorEnv("", env.ReqID, "INVALID_PAYLOAD", "room_code must be 6 uppercase alphanumeric chars"))
			return
		}
		h.handleJoinPrivate(c, env.ReqID, code)

	case CmdStartPrivate:
		h.handleStartPrivate(ctx, c, env.ReqID)

	case CmdRejoinMatch:
		p, err := DecodeStrictPayload[RejoinMatchPayload](env.Payload)
		if err != nil || !ValidateConfigID(p.MatchID) {
			c.SendJSON(errorEnv("", env.ReqID, "INVALID_PAYLOAD", "valid match_id required"))
			return
		}
		h.mu.Lock()
		room := h.rooms[p.MatchID]
		h.mu.Unlock()
		if room == nil {
			c.SendJSON(errorEnv(p.MatchID, env.ReqID, "MATCH_NOT_FOUND", "match not found or ended"))
			return
		}
		room.enqueue(roomCmd{kind: rcRejoin, client: c, userID: c.userID, reqID: env.ReqID})

	case CmdRollDice:
		room := h.roomForClient(c.userID, env.MatchID)
		if room == nil {
			c.SendJSON(errorEnv(env.MatchID, env.ReqID, "MATCH_NOT_FOUND", "not in an active match"))
			return
		}
		room.enqueue(roomCmd{kind: rcRollDice, client: c, userID: c.userID, reqID: env.ReqID})

	case CmdMoveToken:
		p, err := DecodeStrictPayload[MoveTokenPayload](env.Payload)
		if err != nil || !ValidateTokenID(p.TokenID) {
			c.SendJSON(errorEnv(env.MatchID, env.ReqID, "INVALID_PAYLOAD", "token_id must be 0..3"))
			return
		}
		room := h.roomForClient(c.userID, env.MatchID)
		if room == nil {
			c.SendJSON(errorEnv(env.MatchID, env.ReqID, "MATCH_NOT_FOUND", "not in an active match"))
			return
		}
		room.enqueue(roomCmd{kind: rcMoveToken, client: c, userID: c.userID, reqID: env.ReqID, tokenID: p.TokenID})

	case CmdSendEmote:
		if !c.emoteLimiter.Allow() {
			c.SendJSON(errorEnv(env.MatchID, env.ReqID, "RATE_LIMITED", "emote cooldown active"))
			return
		}
		p, err := DecodeStrictPayload[SendEmotePayload](env.Payload)
		if err != nil {
			c.SendJSON(errorEnv(env.MatchID, env.ReqID, "INVALID_PAYLOAD", "emote_id required"))
			return
		}
		emote, ok := ValidateEmoteID(p.EmoteID)
		if !ok {
			c.SendJSON(errorEnv(env.MatchID, env.ReqID, "INVALID_PAYLOAD", "unsupported emote_id"))
			return
		}
		room := h.roomForClient(c.userID, env.MatchID)
		if room == nil {
			c.SendJSON(errorEnv(env.MatchID, env.ReqID, "MATCH_NOT_FOUND", "not in an active match"))
			return
		}
		room.enqueue(roomCmd{kind: rcSendEmote, client: c, userID: c.userID, emoteID: emote})

	case CmdLeaveMatch:
		room := h.roomForClient(c.userID, env.MatchID)
		if room == nil {
			return
		}
		room.enqueue(roomCmd{kind: rcLeaveMatch, client: c, userID: c.userID})

	default:
		c.SendJSON(errorEnv(env.MatchID, env.ReqID, "INVALID_PAYLOAD", "unknown command type"))
	}
}

func (h *Hub) handleJoinQueue(ctx context.Context, c *Client, reqID, configID string) {
	cfg, err := h.opts.MatchRepo.GetMatchConfig(ctx, configID)
	if err != nil || !cfg.Enabled {
		c.SendJSON(errorEnv("", reqID, "MATCH_NOT_FOUND", "invalid or disabled tier"))
		return
	}
	if h.opts.CheckCurrencyActive != nil && !h.opts.CheckCurrencyActive(ctx, cfg.Currency) {
		c.SendJSON(errorEnv("", reqID, "FEATURE_DISABLED", "currency mode disabled"))
		return
	}
	// ACID pre-flight balance check: prevent an underfunded user from entering the queue
	// and aborting another player's escrow lock at match start.
	if cfg.EntryFee > 0 && h.opts.Wallet != nil {
		bals, err := h.opts.Wallet.GetUserBalances(ctx, c.userID, cfg.Currency)
		if err != nil {
			c.SendJSON(errorEnv("", reqID, "INTERNAL_ERROR", "failed to verify wallet balance"))
			return
		}
		if bals.Total < cfg.EntryFee {
			c.SendJSON(errorEnv("", reqID, "INSUFFICIENT_BALANCE", "insufficient coins for this table"))
			return
		}
	}

	var matchedUsers []string
	h.mu.Lock()
	if activeID := h.userMatch[c.userID]; activeID != "" {
		h.mu.Unlock()
		c.SendJSON(errorEnv(activeID, reqID, "INVALID_PHASE", "already in an active match"))
		return
	}
	h.removeFromQueueLocked(c.userID)
	q := append(h.queues[configID], c.userID)
	h.queues[configID] = q
	h.userQueue[c.userID] = configID
	pos := len(q)

	if len(q) >= cfg.PlayerCount {
		matchedUsers = append([]string(nil), q[:cfg.PlayerCount]...)
		h.queues[configID] = q[cfg.PlayerCount:]
		for _, uid := range matchedUsers {
			delete(h.userQueue, uid)
		}
	}
	h.mu.Unlock()

	if len(matchedUsers) == 0 {
		c.SendJSON(NewServerEnvelope(EvtQueueJoined, "", reqID, 0, map[string]any{
			"config_id":     configID,
			"position_hint": pos,
		}))
		return
	}

	if err := h.startMatch(ctx, cfg, matchedUsers, "", false); err != nil {
		h.opts.Logger.Warn("failed to start matched game", "err", err)
		for _, uid := range matchedUsers {
			h.sendToUser(uid, errorEnv("", "", "INSUFFICIENT_BALANCE", err.Error()))
		}
	}
}

func (h *Hub) handleCreatePrivate(ctx context.Context, c *Client, reqID, configID string) {
	cfg, err := h.opts.MatchRepo.GetMatchConfig(ctx, configID)
	if err != nil || !cfg.Enabled {
		c.SendJSON(errorEnv("", reqID, "MATCH_NOT_FOUND", "invalid or disabled tier"))
		return
	}
	code, err := generateRoomCode()
	if err != nil {
		c.SendJSON(errorEnv("", reqID, "INTERNAL_ERROR", "failed to generate room code"))
		return
	}
	matchID, _ := uuid.NewV7()

	h.mu.Lock()
	if oldCode, exists := h.privateByUser[c.userID]; exists {
		delete(h.privateByCode, oldCode)
	}
	lobby := &privateLobby{
		roomCode:  code,
		matchID:   matchID.String(),
		hostID:    c.userID,
		config:    cfg,
		players:   []string{c.userID},
		createdAt: time.Now().UTC(),
	}
	h.privateByCode[code] = lobby
	h.privateByUser[c.userID] = code
	h.mu.Unlock()

	c.SendJSON(NewServerEnvelope(EvtPrivateRoomCreated, lobby.matchID, reqID, 0, map[string]any{
		"room_code": code,
		"config_id": configID,
		"match_id":  lobby.matchID,
	}))
}

func (h *Hub) handleJoinPrivate(c *Client, reqID, code string) {
	h.mu.Lock()
	lobby, ok := h.privateByCode[code]
	if !ok {
		h.mu.Unlock()
		c.SendJSON(errorEnv("", reqID, "MATCH_NOT_FOUND", "private room not found"))
		return
	}
	for _, uid := range lobby.players {
		if uid == c.userID {
			h.mu.Unlock()
			c.SendJSON(NewServerEnvelope(EvtPrivateRoomCreated, lobby.matchID, reqID, 0, map[string]any{
				"room_code": code,
				"config_id": lobby.config.ID,
				"match_id":  lobby.matchID,
			}))
			return
		}
	}
	if len(lobby.players) >= lobby.config.PlayerCount {
		h.mu.Unlock()
		c.SendJSON(errorEnv(lobby.matchID, reqID, "INVALID_PHASE", "private room is full"))
		return
	}
	lobby.players = append(lobby.players, c.userID)
	h.privateByUser[c.userID] = code
	ready := len(lobby.players) >= lobby.config.PlayerCount
	cfg := lobby.config
	players := append([]string(nil), lobby.players...)
	if ready {
		delete(h.privateByCode, code)
		for _, uid := range players {
			delete(h.privateByUser, uid)
		}
	}
	h.mu.Unlock()

	if ready {
		if err := h.startMatch(context.Background(), cfg, players, code, true); err != nil {
			for _, uid := range players {
				h.sendToUser(uid, errorEnv("", reqID, "INSUFFICIENT_BALANCE", err.Error()))
			}
		}
	}
}

func (h *Hub) handleStartPrivate(ctx context.Context, c *Client, reqID string) {
	h.mu.Lock()
	code, ok := h.privateByUser[c.userID]
	if !ok {
		h.mu.Unlock()
		c.SendJSON(errorEnv("", reqID, "MATCH_NOT_FOUND", "not in a private room"))
		return
	}
	lobby := h.privateByCode[code]
	if lobby == nil || lobby.hostID != c.userID {
		h.mu.Unlock()
		c.SendJSON(errorEnv("", reqID, "UNAUTHORIZED", "only host can start room"))
		return
	}
	cfg := lobby.config
	players := append([]string(nil), lobby.players...)
	if len(players) < cfg.PlayerCount && !cfg.AllowBots {
		h.mu.Unlock()
		c.SendJSON(errorEnv(lobby.matchID, reqID, "INVALID_PHASE", "waiting for more players"))
		return
	}
	delete(h.privateByCode, code)
	for _, uid := range players {
		delete(h.privateByUser, uid)
	}
	h.mu.Unlock()

	if err := h.startMatch(ctx, cfg, players, code, true); err != nil {
		for _, uid := range players {
			h.sendToUser(uid, errorEnv("", reqID, "INSUFFICIENT_BALANCE", err.Error()))
		}
	}
}

func (h *Hub) startMatch(ctx context.Context, cfg MatchConfig, humanUserIDs []string, roomCode string, isPrivate bool) error {
	matchUUID, err := uuid.NewV7()
	if err != nil {
		return err
	}
	matchID := matchUUID.String()

	seed, seedHash, err := rng.NewServerSeed()
	if err != nil {
		return err
	}

	// Only charge real human players when >= 2 humans play for a prize pot.
	// Single-human vs bots runs as a zero-pot practice match so coins are never minted.
	var potTotal int64
	var escrowTxID string
	paidSplits := make(map[string]wallet.BucketSplit)
	if cfg.EntryFee > 0 && len(humanUserIDs) >= 2 && h.opts.Wallet != nil {
		lock, err := h.opts.Wallet.LockMatchEscrow(ctx, matchID, cfg.Currency, cfg.EntryFee, humanUserIDs)
		if err != nil {
			return err
		}
		potTotal = lock.PotTotal
		escrowTxID = lock.Tx.ID
		paidSplits = lock.PlayerSplits
	}

	seatOrder := seatsForCount(cfg.PlayerCount)
	seatInputs := make([]game.SeatInput, 0, cfg.PlayerCount)
	playerRecs := make([]MatchPlayerRecord, 0, cfg.PlayerCount)
	for i, seat := range seatOrder {
		if i < len(humanUserIDs) {
			uid := humanUserIDs[i]
			seatInputs = append(seatInputs, game.SeatInput{Seat: seat, UserID: uid, IsBot: false})
			var paid int64
			if potTotal > 0 {
				paid = cfg.EntryFee
			}
			playerRecs = append(playerRecs, MatchPlayerRecord{
				Seat: seat, UserID: uid, IsBot: false, EntryPaid: paid, SourceBuckets: paidSplits[uid], Status: "active",
			})
		} else {
			botID := deterministicBotID(i)
			_ = h.opts.MatchRepo.EnsureBotUser(ctx, botID, "Bot "+string(rune('A'+i)))
			seatInputs = append(seatInputs, game.SeatInput{Seat: seat, UserID: botID, IsBot: true})
			playerRecs = append(playerRecs, MatchPlayerRecord{
				Seat: seat, UserID: botID, IsBot: true, Status: "active",
			})
		}
	}

	st, err := game.NewState(cfg.ToRules(), seatInputs)
	if err != nil {
		if potTotal > 0 {
			_, _ = h.opts.Wallet.RefundMatchEscrow(ctx, matchID, cfg.Currency, paidSplits)
		}
		return err
	}

	rec := MatchRecord{
		ID:             matchID,
		ConfigID:       cfg.ID,
		RoomCode:       roomCode,
		IsPrivate:      isPrivate,
		Status:         "active",
		Currency:       cfg.Currency,
		EntryFee:       cfg.EntryFee,
		PotTotal:       potTotal,
		ServerSeedHash: seedHash,
		GameNodeID:     h.opts.NodeID,
		EscrowTxID:     escrowTxID,
		Players:        playerRecs,
	}
	if err := h.opts.MatchRepo.CreateMatch(ctx, rec); err != nil {
		if potTotal > 0 {
			_, _ = h.opts.Wallet.RefundMatchEscrow(ctx, matchID, cfg.Currency, paidSplits)
		}
		return err
	}

	room := NewRoom(RoomOptions{
		ID:             matchID,
		Config:         cfg,
		ServerSeed:     seed,
		ServerSeedHash: seedHash,
		PotTotal:       potTotal,
		BotDelay:       h.opts.BotDelay,
		TurnTimeout:    h.opts.TurnTimeoutOverride,
		OnFinished: func(finishedID string) {
			h.cleanupRoom(finishedID, humanUserIDs)
		},
	}, st, h.opts.MatchRepo, h.opts.Wallet, h.opts.Logger)

	h.mu.Lock()
	h.rooms[matchID] = room
	for _, uid := range humanUserIDs {
		h.userMatch[uid] = matchID
	}
	toAttach := make([]*Client, 0, len(humanUserIDs))
	for _, uid := range humanUserIDs {
		if cli := h.clients[uid]; cli != nil {
			toAttach = append(toAttach, cli)
		}
	}
	h.mu.Unlock()

	rakeTotal := (potTotal * int64(cfg.RakeBps)) / 10000
	foundEnv := NewServerEnvelope(EvtMatchFound, matchID, "", 0, map[string]any{
		"match_id":         matchID,
		"config_id":        cfg.ID,
		"mode":             cfg.Mode,
		"currency":         cfg.Currency,
		"entry_fee":        cfg.EntryFee,
		"pot_total":        potTotal,
		"rake_total":       rakeTotal,
		"server_seed_hash": seedHash,
	})
	for _, cli := range toAttach {
		cli.SendJSON(foundEnv)
		room.enqueue(roomCmd{kind: rcAttach, client: cli, userID: cli.userID})
	}

	room.Start()
	return nil
}

func (h *Hub) cleanupRoom(matchID string, humanUserIDs []string) {
	h.mu.Lock()
	defer h.mu.Unlock()
	delete(h.rooms, matchID)
	for _, uid := range humanUserIDs {
		if h.userMatch[uid] == matchID {
			delete(h.userMatch, uid)
		}
	}
}

func (h *Hub) roomForClient(userID, matchID string) *Room {
	h.mu.Lock()
	defer h.mu.Unlock()
	if matchID == "" {
		matchID = h.userMatch[userID]
	}
	if matchID == "" {
		return nil
	}
	return h.rooms[matchID]
}

func (h *Hub) removeFromQueueLocked(userID string) {
	cfgID, ok := h.userQueue[userID]
	if !ok {
		return
	}
	delete(h.userQueue, userID)
	q := h.queues[cfgID]
	for i, uid := range q {
		if uid == userID {
			h.queues[cfgID] = append(q[:i], q[i+1:]...)
			return
		}
	}
}

func (h *Hub) sendToUser(userID string, env ServerEnvelope) {
	h.mu.Lock()
	c := h.clients[userID]
	h.mu.Unlock()
	if c != nil {
		c.SendJSON(env)
	}
}

func seatsForCount(n int) []int {
	if n == 2 {
		return []int{0, 2}
	}
	out := make([]int, n)
	for i := range n {
		out[i] = i
	}
	return out
}

func deterministicBotID(slot int) string {
	return "00000000-0000-7000-9000-00000000000" + string(rune('1'+slot))
}

func generateRoomCode() (string, error) {
	b := make([]byte, 6)
	max := big.NewInt(int64(len(roomCodeAlphabet)))
	for i := range b {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", err
		}
		b[i] = roomCodeAlphabet[n.Int64()]
	}
	return string(b), nil
}

func errorEnv(matchID, reqID, code, msg string) ServerEnvelope {
	return NewServerEnvelope(EvtError, matchID, reqID, 0, map[string]string{
		"code":    code,
		"message": msg,
	})
}

func nullableStr(s string) any {
	if s == "" {
		return nil
	}
	return s
}

var _ = errors.New
