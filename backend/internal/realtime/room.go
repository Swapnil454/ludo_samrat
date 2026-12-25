package realtime

import (
	"context"
	"encoding/json"
	"log/slog"
	"time"

	"mobile-ludo/backend/internal/game"
	"mobile-ludo/backend/internal/wallet"
	"mobile-ludo/backend/pkg/rng"
)

type roomCmdKind int

const (
	rcAttach roomCmdKind = iota
	rcDetach
	rcRollDice
	rcMoveToken
	rcSendEmote
	rcLeaveMatch
	rcRejoin
	rcTurnTimeout
	rcBotAct
	rcAutoMove
	rcForceAbort
)

type roomCmd struct {
	kind     roomCmdKind
	client   *Client
	userID   string
	reqID    string
	seat     int
	tokenID  int
	nonce    uint64
	emoteID  string
	replyErr func(code, msg string)
}

type RoomOptions struct {
	ID             string
	Config         MatchConfig
	ServerSeed     string
	ServerSeedHash string
	PotTotal       int64
	PaidUserIDs    map[string]bool
	BotDelay       time.Duration
	TurnTimeout    time.Duration
	OnFinished     func(matchID string)
}

// Room is a single-goroutine actor owning all mutable state for one active Ludo match.
type Room struct {
	opts        RoomOptions
	state       *game.State
	repo        MatchRepository
	walletSvc   *wallet.Service
	log         *slog.Logger

	seq         uint64
	clients     map[string]*Client // userID -> active client
	seatByUser  map[string]int
	missedTurns map[int]int
	botTakeover map[int]bool
	deadlineMs  int64
	ended       bool

	cmds      chan roomCmd
	done      chan struct{}
	turnTimer     *time.Timer
	botTimer      *time.Timer
	autoMoveTimer *time.Timer
}

func NewRoom(opts RoomOptions, state *game.State, repo MatchRepository, walletSvc *wallet.Service, log *slog.Logger) *Room {
	if opts.TurnTimeout <= 0 {
		if opts.Config.TurnTimeoutSec > 0 {
			opts.TurnTimeout = time.Duration(opts.Config.TurnTimeoutSec) * time.Second
		} else {
			opts.TurnTimeout = 15 * time.Second
		}
	}
	// Hard cap dice roll / turn timeout at 15 seconds maximum.
	if opts.TurnTimeout > 15*time.Second {
		opts.TurnTimeout = 15 * time.Second
	}
	if opts.BotDelay <= 0 {
		opts.BotDelay = 500 * time.Millisecond
	}
	seatByUser := make(map[string]int, len(state.Players))
	for _, p := range state.Players {
		seatByUser[p.UserID] = p.Seat
	}
	return &Room{
		opts:        opts,
		state:       state,
		repo:        repo,
		walletSvc:   walletSvc,
		log:         log,
		clients:     make(map[string]*Client),
		seatByUser:  seatByUser,
		missedTurns: make(map[int]int),
		botTakeover: make(map[int]bool),
		cmds:        make(chan roomCmd, 64),
		done:        make(chan struct{}),
	}
}

func (r *Room) Start() {
	go r.run()
}

func (r *Room) Done() <-chan struct{} {
	return r.done
}

func (r *Room) enqueue(cmd roomCmd) bool {
	select {
	case <-r.done:
		return false
	case r.cmds <- cmd:
		return true
	default:
		return false
	}
}

func (r *Room) run() {
	defer close(r.done)
	defer r.stopTimers()

	// Schedule initial turn timer and bot turn if seat 0 is a bot.
	r.scheduleTurn()

	for !r.ended {
		cmd := <-r.cmds
		switch cmd.kind {
		case rcAttach:
			r.handleAttach(cmd.client)
		case rcDetach:
			r.handleDetach(cmd.userID, cmd.client)
		case rcRejoin:
			r.handleRejoin(cmd.client, cmd.reqID)
		case rcRollDice:
			r.handleRollDice(cmd.userID, cmd.reqID, cmd.client, false)
		case rcMoveToken:
			r.handleMoveToken(cmd.userID, cmd.reqID, cmd.tokenID, cmd.client, false)
		case rcSendEmote:
			r.handleEmote(cmd.userID, cmd.emoteID)
		case rcLeaveMatch:
			r.handleLeave(cmd.userID)
		case rcTurnTimeout:
			r.handleTurnTimeout()
		case rcBotAct:
			r.handleBotAct()
		case rcAutoMove:
			r.handleAutoMove(cmd.seat, cmd.tokenID, cmd.nonce)
		case rcForceAbort:
			r.finishMatch("aborted")
		}
	}

	if r.opts.OnFinished != nil {
		r.opts.OnFinished(r.opts.ID)
	}
}

func (r *Room) handleAttach(c *Client) {
	if c == nil {
		return
	}
	seat, ok := r.seatByUser[c.userID]
	if !ok {
		return
	}
	r.clients[c.userID] = c
	r.sendTo(c, NewServerEnvelope(EvtRoomSnapshot, r.opts.ID, "", r.seq, r.snapshotPayload()))
	r.emit(EvtPlayerStatus, &seat, map[string]any{
		"seat":   seat,
		"status": "connected",
	})
}

func (r *Room) handleDetach(userID string, c *Client) {
	if cur, ok := r.clients[userID]; !ok || cur != c {
		return
	}
	delete(r.clients, userID)
	if seat, ok := r.seatByUser[userID]; ok {
		r.emit(EvtPlayerStatus, &seat, map[string]any{
			"seat":   seat,
			"status": "disconnected",
		})
	}
}

func (r *Room) handleRejoin(c *Client, reqID string) {
	if _, ok := r.seatByUser[c.userID]; !ok {
		r.sendError(c, reqID, "MATCH_NOT_FOUND", "you are not a player in this match")
		return
	}
	r.clients[c.userID] = c
	r.sendTo(c, NewServerEnvelope(EvtRoomSnapshot, r.opts.ID, reqID, r.seq, r.snapshotPayload()))
	seat := r.seatByUser[c.userID]
	r.emit(EvtPlayerStatus, &seat, map[string]any{
		"seat":   seat,
		"status": "connected",
	})
}

func (r *Room) handleRollDice(userID, reqID string, c *Client, isAuto bool) {
	seat, ok := r.seatByUser[userID]
	if !ok {
		r.sendError(c, reqID, "MATCH_NOT_FOUND", "player not in room")
		return
	}
	if !isAuto {
		r.missedTurns[seat] = 0
	}

	val, err := rng.RollDiceProvablyFair(r.opts.ServerSeed, r.opts.ID, r.state.DiceNonce+1)
	if err != nil {
		r.sendError(c, reqID, "INTERNAL_ERROR", "dice generation failed")
		return
	}
	res, err := r.state.ApplyRoll(seat, val)
	if err != nil {
		r.sendError(c, reqID, mapGameErrorCode(err), err.Error())
		return
	}

	r.emit(EvtDiceRolled, &seat, map[string]any{
		"seat":               res.Seat,
		"value":              res.Value,
		"legal_moves":        res.LegalMoves,
		"auto_skip":          res.AutoSkip,
		"triple_six_penalty": res.TripleSixPenalty,
		"nonce":              res.Nonce,
		"turn_deadline_ms":   time.Now().UTC().Add(r.opts.TurnTimeout).UnixMilli(),
	})

	if res.AutoSkip {
		r.emit(EvtTurnStarted, &res.NextSeat, map[string]any{
			"seat":              res.NextSeat,
			"phase":             res.NextPhase,
			"turn_deadline_ms":  time.Now().UTC().Add(r.opts.TurnTimeout).UnixMilli(),
			"consecutive_sixes": r.state.ConsecutiveSixes,
		})
	}
	r.scheduleTurn()

	// When exactly one legal pawn can move, auto-run it on the server after the 3D dice
	// landing animation finishes (~650ms) so gameplay feels snappy and effortless.
	if !res.AutoSkip && len(res.LegalMoves) == 1 {
		targetSeat := res.Seat
		targetToken := res.LegalMoves[0]
		targetNonce := res.Nonce
		r.autoMoveTimer = time.AfterFunc(650*time.Millisecond, func() {
			r.enqueue(roomCmd{
				kind:    rcAutoMove,
				seat:    targetSeat,
				tokenID: targetToken,
				nonce:   targetNonce,
			})
		})
	}
}

func (r *Room) handleMoveToken(userID, reqID string, tokenID int, c *Client, isAuto bool) {
	seat, ok := r.seatByUser[userID]
	if !ok {
		r.sendError(c, reqID, "MATCH_NOT_FOUND", "player not in room")
		return
	}
	if !isAuto {
		r.missedTurns[seat] = 0
	}

	res, err := r.state.ApplyMove(seat, tokenID)
	if err != nil {
		r.sendError(c, reqID, mapGameErrorCode(err), err.Error())
		return
	}

	r.emit(EvtTokenMoved, &seat, map[string]any{
		"seat":          res.Seat,
		"token_id":      res.TokenID,
		"from_progress": res.FromProgress,
		"to_progress":   res.ToProgress,
		"dice_value":    res.DiceValue,
		"captured":      res.Captured,
		"reached_home":  res.ReachedHome,
		"extra_turn":    res.ExtraTurn,
		"auto_moved":    isAuto,
	})

	if res.MatchFinished {
		r.finishMatch("completed")
		return
	}

	r.emit(EvtTurnStarted, &res.NextSeat, map[string]any{
		"seat":              res.NextSeat,
		"phase":             res.NextPhase,
		"turn_deadline_ms":  time.Now().UTC().Add(r.opts.TurnTimeout).UnixMilli(),
		"consecutive_sixes": r.state.ConsecutiveSixes,
	})
	r.scheduleTurn()
}

func (r *Room) handleEmote(userID, emoteID string) {
	seat, ok := r.seatByUser[userID]
	if !ok {
		return
	}
	r.broadcast(NewServerEnvelope(EvtEmoteBroadcast, r.opts.ID, "", r.seq, map[string]any{
		"seat":     seat,
		"emote_id": emoteID,
	}))
}

func (r *Room) handleLeave(userID string) {
	seat, ok := r.seatByUser[userID]
	if !ok {
		return
	}
	finished, err := r.state.ForfeitSeat(seat)
	if err != nil {
		return
	}
	r.emit(EvtPlayerStatus, &seat, map[string]any{
		"seat":   seat,
		"status": "forfeited",
	})
	if finished {
		r.finishMatch("forfeit")
		return
	}
	r.emit(EvtTurnStarted, &r.state.CurrentSeat, map[string]any{
		"seat":              r.state.CurrentSeat,
		"phase":             r.state.Phase,
		"turn_deadline_ms":  time.Now().UTC().Add(r.opts.TurnTimeout).UnixMilli(),
		"consecutive_sixes": r.state.ConsecutiveSixes,
	})
	r.scheduleTurn()
}

func (r *Room) handleAutoMove(seat, tokenID int, nonce uint64) {
	if r.ended || r.state.Phase != game.PhaseAwaitingMove {
		return
	}
	if r.state.CurrentSeat != seat || r.state.DiceNonce != nonce {
		return
	}
	p := r.playerBySeat(seat)
	if p == nil || p.Status != game.PlayerActive {
		return
	}
	r.handleMoveToken(p.UserID, "", tokenID, nil, true)
}

func (r *Room) handleTurnTimeout() {
	if r.ended {
		return
	}
	seat := r.state.CurrentSeat
	p := r.playerBySeat(seat)
	if p == nil || p.Status != game.PlayerActive {
		return
	}

	r.missedTurns[seat]++
	maxMissed := r.opts.Config.MaxMissedTurns
	if maxMissed <= 0 {
		maxMissed = 3
	}
	forfeited := r.missedTurns[seat] >= maxMissed
	r.emit(EvtTurnTimeout, &seat, map[string]any{
		"seat":         seat,
		"missed_turns": r.missedTurns[seat],
		"forfeited":    forfeited,
	})

	if forfeited {
		r.handleLeave(p.UserID)
		return
	}
	r.autoAdvanceCurrentTurn(p)
}

func (r *Room) handleBotAct() {
	if r.ended {
		return
	}
	p := r.playerBySeat(r.state.CurrentSeat)
	if p == nil || p.Status != game.PlayerActive {
		return
	}
	r.autoAdvanceCurrentTurn(p)
}

func (r *Room) autoAdvanceCurrentTurn(p *game.PlayerState) {
	switch r.state.Phase {
	case game.PhaseAwaitingRoll:
		r.handleRollDice(p.UserID, "", nil, true)
	case game.PhaseAwaitingMove:
		tok, err := r.state.ChooseAutoMove(p.Seat)
		if err != nil {
			r.finishMatch("aborted")
			return
		}
		r.handleMoveToken(p.UserID, "", tok, nil, true)
	}
}

func (r *Room) finishMatch(reason string) {
	if r.ended {
		return
	}
	r.ended = true
	r.stopTimers()

	rankings := r.state.Rankings()
	payouts := make(map[string]int64)
	var rakeTotal int64
	var settlementTxID string
	var winnerUserID string

	if len(rankings) > 0 {
		winnerUserID = rankings[0].UserID
	}

	winnerShares := make(map[string]int64)
	for _, rk := range rankings {
		if rk.Rank == 1 && rk.UserID != "" {
			winnerShares[rk.UserID] = 1
		}
	}
	if len(winnerShares) == 0 && winnerUserID != "" {
		winnerShares[winnerUserID] = 1
	}

	// Settle escrow pot strictly for paid human players so total coins always conserve.
	// In Team Up (2v2), both Rank #1 teammates split the prize pool 50/50 atomically!
	if r.opts.PotTotal > 0 && r.walletSvc != nil && len(winnerShares) > 0 {
		res, err := r.walletSvc.SettleMatchPot(context.Background(), wallet.EscrowSettleRequest{
			MatchID:      r.opts.ID,
			Currency:     r.opts.Config.Currency,
			PotTotal:     r.opts.PotTotal,
			RakeBps:      r.opts.Config.RakeBps,
			WinnerShares: winnerShares,
		})
		if err != nil {
			r.log.Error("failed to settle match escrow; worker reconciler will recover", "match_id", r.opts.ID, "err", err)
		} else {
			rakeTotal = res.RakeTotal
			payouts = res.Payouts
			settlementTxID = res.Tx.ID
		}
	}

	if r.repo != nil {
		if err := r.repo.FinalizeMatch(context.Background(), r.opts.ID, "finished", r.opts.ServerSeed, settlementTxID, winnerUserID, rakeTotal, rankings, payouts); err != nil {
			r.log.Error("failed to finalize match record", "match_id", r.opts.ID, "err", err)
		}
	}

	rankPayload := make([]map[string]any, len(rankings))
	for i, rk := range rankings {
		rankPayload[i] = map[string]any{
			"seat":    rk.Seat,
			"user_id": rk.UserID,
			"rank":    rk.Rank,
			"status":  rk.Status,
			"payout":  payouts[rk.UserID],
		}
	}

	r.emit(EvtMatchEnded, nil, map[string]any{
		"match_id":    r.opts.ID,
		"reason":      reason,
		"rankings":    rankPayload,
		"server_seed": r.opts.ServerSeed,
	})
}

func (r *Room) scheduleTurn() {
	r.stopTimers()
	if r.ended || r.state.Phase == game.PhaseFinished {
		return
	}
	now := time.Now().UTC()
	r.deadlineMs = now.Add(r.opts.TurnTimeout).UnixMilli()

	p := r.playerBySeat(r.state.CurrentSeat)
	if p != nil && (p.IsBot || r.botTakeover[p.Seat]) {
		r.botTimer = time.AfterFunc(r.opts.BotDelay, func() {
			r.enqueue(roomCmd{kind: rcBotAct})
		})
		return
	}
	r.turnTimer = time.AfterFunc(r.opts.TurnTimeout, func() {
		r.enqueue(roomCmd{kind: rcTurnTimeout})
	})
}

func (r *Room) stopTimers() {
	if r.turnTimer != nil {
		r.turnTimer.Stop()
		r.turnTimer = nil
	}
	if r.botTimer != nil {
		r.botTimer.Stop()
		r.botTimer = nil
	}
	if r.autoMoveTimer != nil {
		r.autoMoveTimer.Stop()
		r.autoMoveTimer = nil
	}
}

func (r *Room) emit(evtType string, actorSeat *int, payload any) {
	r.seq++
	env := NewServerEnvelope(evtType, r.opts.ID, "", r.seq, payload)
	if r.repo != nil {
		_ = r.repo.AppendEvent(context.Background(), MatchEventRecord{
			MatchID:   r.opts.ID,
			Seq:       r.seq,
			EventType: evtType,
			ActorSeat: actorSeat,
			Payload:   payload,
		})
	}
	r.broadcast(env)
}

func (r *Room) broadcast(env ServerEnvelope) {
	data, err := json.Marshal(env)
	if err != nil {
		return
	}
	for _, c := range r.clients {
		c.SendRaw(data)
	}
}

func (r *Room) sendTo(c *Client, env ServerEnvelope) {
	if c == nil {
		return
	}
	data, err := json.Marshal(env)
	if err != nil {
		return
	}
	c.SendRaw(data)
}

func (r *Room) sendError(c *Client, reqID, code, msg string) {
	if c == nil {
		return
	}
	r.sendTo(c, NewServerEnvelope(EvtError, r.opts.ID, reqID, 0, map[string]string{
		"code":    code,
		"message": msg,
	}))
}

func (r *Room) snapshotPayload() map[string]any {
	return map[string]any{
		"match_id":         r.opts.ID,
		"mode":             r.opts.Config.Mode,
		"currency":         r.opts.Config.Currency,
		"entry_fee":        r.opts.Config.EntryFee,
		"pot_total":        r.opts.PotTotal,
		"players":          r.state.Players,
		"current_seat":     r.state.CurrentSeat,
		"phase":            r.state.Phase,
		"pending_dice":     r.state.PendingDice,
		"legal_moves":      r.state.LegalMoves,
		"turn_deadline_ms": r.deadlineMs,
		"server_seed_hash": r.opts.ServerSeedHash,
		"last_seq":         r.seq,
	}
}

func (r *Room) playerBySeat(seat int) *game.PlayerState {
	for i := range r.state.Players {
		if r.state.Players[i].Seat == seat {
			return &r.state.Players[i]
		}
	}
	return nil
}

func mapGameErrorCode(err error) string {
	switch err {
	case game.ErrNotYourTurn:
		return "NOT_YOUR_TURN"
	case game.ErrInvalidPhase:
		return "INVALID_PHASE"
	case game.ErrIllegalMove:
		return "ILLEGAL_MOVE"
	case game.ErrMatchFinished:
		return "MATCH_NOT_FOUND"
	default:
		return "INVALID_PAYLOAD"
	}
}
