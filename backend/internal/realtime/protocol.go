package realtime

import (
	"bytes"
	"encoding/json"
	"errors"
	"io"
	"regexp"
	"strings"
	"sync"
	"time"
)

const (
	ProtocolVersion = 1
	MaxFrameBytes   = 8192 // Hard cap per inbound WebSocket message
	MaxReqIDLen     = 64
	MaxMatchIDLen   = 64
	MaxConfigIDLen  = 64
)

var (
	roomCodeRegex = regexp.MustCompile(`^[A-Z0-9]{6}$`)
	idSafeRegex   = regexp.MustCompile(`^[a-zA-Z0-9_-]{1,64}$`)

	// Strict server-side allowlist for room emotes.
	AllowedEmotes = map[string]bool{
		"clap":      true,
		"laugh":     true,
		"angry":     true,
		"fire":      true,
		"thumbs_up": true,
		"wow":       true,
		"sad":       true,
		"gg":        true,
	}
)

// Client → Server command types matching proto/ws_protocol.md.
const (
	CmdPing          = "PING"
	CmdJoinQueue     = "JOIN_QUEUE"
	CmdLeaveQueue    = "LEAVE_QUEUE"
	CmdCreatePrivate = "CREATE_PRIVATE"
	CmdJoinPrivate   = "JOIN_PRIVATE"
	CmdStartPrivate  = "START_PRIVATE"
	CmdRejoinMatch   = "REJOIN_MATCH"
	CmdRollDice      = "ROLL_DICE"
	CmdMoveToken     = "MOVE_TOKEN"
	CmdSendEmote     = "SEND_EMOTE"
	CmdLeaveMatch    = "LEAVE_MATCH"
)

// Server → Client event types matching proto/ws_protocol.md.
const (
	EvtWelcome            = "WELCOME"
	EvtPong               = "PONG"
	EvtQueueJoined        = "QUEUE_JOINED"
	EvtQueueLeft          = "QUEUE_LEFT"
	EvtPrivateRoomCreated = "PRIVATE_ROOM_CREATED"
	EvtMatchFound         = "MATCH_FOUND"
	EvtRoomSnapshot       = "ROOM_SNAPSHOT"
	EvtTurnStarted        = "TURN_STARTED"
	EvtDiceRolled         = "DICE_ROLLED"
	EvtTokenMoved         = "TOKEN_MOVED"
	EvtTurnTimeout        = "TURN_TIMEOUT"
	EvtPlayerStatus       = "PLAYER_STATUS"
	EvtEmoteBroadcast     = "EMOTE_BROADCAST"
	EvtMatchEnded         = "MATCH_ENDED"
	EvtError              = "ERROR"
)

// ClientEnvelope is the strictly validated inbound WS envelope.
type ClientEnvelope struct {
	V       int             `json:"v"`
	Type    string          `json:"type"`
	ReqID   string          `json:"req_id,omitempty"`
	MatchID string          `json:"match_id,omitempty"`
	Payload json.RawMessage `json:"payload,omitempty"`
}

// ServerEnvelope is the outbound WS envelope.
type ServerEnvelope struct {
	V       int    `json:"v"`
	Type    string `json:"type"`
	Seq     uint64 `json:"seq,omitempty"`
	MatchID string `json:"match_id,omitempty"`
	TSMs    int64  `json:"ts_ms"`
	ReqID   string `json:"req_id,omitempty"`
	Payload any    `json:"payload"`
}

func NewServerEnvelope(evtType string, matchID, reqID string, seq uint64, payload any) ServerEnvelope {
	return ServerEnvelope{
		V:       ProtocolVersion,
		Type:    evtType,
		Seq:     seq,
		MatchID: matchID,
		TSMs:    time.Now().UTC().UnixMilli(),
		ReqID:   reqID,
		Payload: payload,
	}
}

func ParseClientEnvelope(raw []byte) (ClientEnvelope, error) {
	if len(raw) == 0 || len(raw) > MaxFrameBytes {
		return ClientEnvelope{}, errors.New("frame size out of bounds")
	}
	var env ClientEnvelope
	if err := decodeStrict(raw, &env); err != nil {
		return ClientEnvelope{}, err
	}
	if env.V != ProtocolVersion {
		return ClientEnvelope{}, errors.New("unsupported protocol version")
	}
	env.Type = strings.TrimSpace(env.Type)
	if env.Type == "" || len(env.Type) > 32 {
		return ClientEnvelope{}, errors.New("invalid command type")
	}
	if env.ReqID != "" && (len(env.ReqID) > MaxReqIDLen || !idSafeRegex.MatchString(env.ReqID)) {
		return ClientEnvelope{}, errors.New("invalid req_id format")
	}
	if env.MatchID != "" && (len(env.MatchID) > MaxMatchIDLen || !idSafeRegex.MatchString(env.MatchID)) {
		return ClientEnvelope{}, errors.New("invalid match_id format")
	}
	return env, nil
}

type JoinQueuePayload struct {
	ConfigID string `json:"config_id"`
}

type JoinPrivatePayload struct {
	RoomCode string `json:"room_code"`
}

type RejoinMatchPayload struct {
	MatchID string `json:"match_id"`
	LastSeq uint64 `json:"last_seq"`
}

type MoveTokenPayload struct {
	TokenID int `json:"token_id"`
}

type SendEmotePayload struct {
	EmoteID string `json:"emote_id"`
}

func DecodeStrictPayload[T any](raw json.RawMessage) (T, error) {
	var dst T
	if len(bytes.TrimSpace(raw)) == 0 {
		return dst, errors.New("payload is required")
	}
	if err := decodeStrict(raw, &dst); err != nil {
		return dst, err
	}
	return dst, nil
}

func decodeStrict(raw []byte, dst any) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return err
	}
	if err := dec.Decode(&struct{}{}); !errors.Is(err, io.EOF) {
		return errors.New("unexpected trailing JSON data")
	}
	return nil
}

func ValidateConfigID(id string) bool {
	return len(id) > 0 && len(id) <= MaxConfigIDLen && idSafeRegex.MatchString(id)
}

func ValidateRoomCode(code string) (string, bool) {
	norm := strings.ToUpper(strings.TrimSpace(code))
	return norm, roomCodeRegex.MatchString(norm)
}

func ValidateTokenID(id int) bool {
	return id >= 0 && id <= 3
}

func ValidateEmoteID(id string) (string, bool) {
	norm := strings.ToLower(strings.TrimSpace(id))
	return norm, AllowedEmotes[norm]
}

// TokenBucket is a lightweight thread-safe per-connection command rate limiter.
type TokenBucket struct {
	mu       sync.Mutex
	tokens   float64
	capacity float64
	rate     float64 // tokens per second
	last     time.Time
}

func NewTokenBucket(ratePerSec, burst float64) *TokenBucket {
	return &TokenBucket{
		tokens:   burst,
		capacity: burst,
		rate:     ratePerSec,
		last:     time.Now(),
	}
}

func (b *TokenBucket) Allow() bool {
	b.mu.Lock()
	defer b.mu.Unlock()
	now := time.Now()
	elapsed := now.Sub(b.last).Seconds()
	b.last = now
	b.tokens += elapsed * b.rate
	if b.tokens > b.capacity {
		b.tokens = b.capacity
	}
	if b.tokens < 1 {
		return false
	}
	b.tokens -= 1
	return true
}
