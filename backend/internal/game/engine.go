package game

import (
	"errors"
	"fmt"
	"slices"
)

// Canonical board constants matching proto/ws_protocol.md.
const (
	NumSeats        = 4
	OuterLoopSize   = 52
	ProgressBase    = -1
	ProgressStart   = 0
	ProgressLoopEnd = 50
	ProgressHomeEnd = 56
	MaxTokens       = 4
)

// SeatStartCell maps seat 0..3 (RED, GREEN, YELLOW, BLUE) to outer-loop entry cells.
var SeatStartCell = [NumSeats]int{0, 13, 26, 39}

// SafeCells contains all outer-loop squares where tokens cannot be captured.
var SafeCells = map[int]bool{
	0:  true,
	8:  true,
	13: true,
	21: true,
	26: true,
	34: true,
	39: true,
	47: true,
}

type Mode string

const (
	ModeClassic       Mode = "classic"
	ModeQuick         Mode = "quick"
	ModeOneKillWin    Mode = "one_kill_win"
	ModeTeamUpClassic Mode = "team_up_classic"
	ModeTeamUpQuick   Mode = "team_up_quick"
)

func teamOfSeat(seat int) int {
	return seat % 2 // Seats 0 & 2 -> Team 0 (T1); Seats 1 & 3 -> Team 1 (T2)
}

type Phase string

const (
	PhaseAwaitingRoll Phase = "awaiting_roll"
	PhaseAwaitingMove Phase = "awaiting_move"
	PhaseFinished     Phase = "finished"
)

type PlayerStatus string

const (
	PlayerActive    PlayerStatus = "active"
	PlayerFinished  PlayerStatus = "finished"
	PlayerForfeited PlayerStatus = "forfeited"
)

var (
	ErrNotYourTurn      = errors.New("not your turn")
	ErrInvalidPhase     = errors.New("invalid turn phase")
	ErrIllegalMove      = errors.New("illegal token move")
	ErrMatchFinished    = errors.New("match is already finished")
	ErrInvalidDiceValue = errors.New("dice value must be between 1 and 6")
	ErrInvalidConfig    = errors.New("invalid game config")
	ErrPlayerNotActive  = errors.New("player is not active")
)

// RulesConfig configures a match's ruleset.
type RulesConfig struct {
	Mode               Mode
	TokensPerPlayer    int
	RequireSixToExit   bool
	TripleSixPenalty   bool
	ExtraTurnOnSix     bool
	ExtraTurnOnCapture bool
	ExtraTurnOnHome    bool
	QuickFirstWins     bool // If true, match ends as soon as 1st player finishes all tokens.
	OneKillWins        bool // If true, first player to capture any opponent pawn wins immediately.
	TeamUp             bool // If true, 0&2 vs 1&3 (no friendly fire, both teammates must finish to win).
}

func DefaultClassicRules() RulesConfig {
	return RulesConfig{
		Mode:               ModeClassic,
		TokensPerPlayer:    4,
		RequireSixToExit:   true,
		TripleSixPenalty:   true,
		ExtraTurnOnSix:     true,
		ExtraTurnOnCapture: true,
		ExtraTurnOnHome:    true,
		QuickFirstWins:     false,
		OneKillWins:        false,
	}
}

func DefaultOneKillWinRules() RulesConfig {
	return RulesConfig{
		Mode:               ModeOneKillWin,
		TokensPerPlayer:    4,
		RequireSixToExit:   false,
		TripleSixPenalty:   true,
		ExtraTurnOnSix:     true,
		ExtraTurnOnCapture: false,
		ExtraTurnOnHome:    true,
		QuickFirstWins:     true,
		OneKillWins:        true,
	}
}

func DefaultQuickRules() RulesConfig {
	return RulesConfig{
		Mode:               ModeQuick,
		TokensPerPlayer:    2,
		RequireSixToExit:   false,
		TripleSixPenalty:   true,
		ExtraTurnOnSix:     true,
		ExtraTurnOnCapture: true,
		ExtraTurnOnHome:    true,
		QuickFirstWins:     true,
	}
}

// PlayerState holds the canonical logical state for a seated player.
type PlayerState struct {
	Seat   int          `json:"seat"`
	UserID string       `json:"user_id"`
	IsBot  bool         `json:"is_bot"`
	Status PlayerStatus `json:"status"`
	Rank   int          `json:"rank"` // 0 until assigned
	// Tokens contains logical progress (-1 base, 0..50 outer loop, 51..55 home lane, 56 home).
	Tokens []int `json:"tokens"`
}

// State is the complete deterministic Ludo match state.
type State struct {
	Rules            RulesConfig   `json:"rules"`
	Players          []PlayerState `json:"players"` // Ordered by Seat ascending
	CurrentSeat      int           `json:"current_seat"`
	Phase            Phase         `json:"phase"`
	PendingDice      int           `json:"pending_dice"`
	LegalMoves       []int         `json:"legal_moves"`
	ConsecutiveSixes int           `json:"consecutive_sixes"`
	DiceNonce        uint64        `json:"dice_nonce"`
	TurnCount        uint64        `json:"turn_count"`
}

type CapturedToken struct {
	Seat         int `json:"seat"`
	TokenID      int `json:"token_id"`
	FromProgress int `json:"from_progress"`
}

type RollResult struct {
	Seat             int   `json:"seat"`
	Value            int   `json:"value"`
	LegalMoves       []int `json:"legal_moves"`
	AutoSkip         bool  `json:"auto_skip"`
	TripleSixPenalty bool  `json:"triple_six_penalty"`
	NextSeat         int   `json:"next_seat"`
	NextPhase        Phase `json:"next_phase"`
	Nonce            uint64 `json:"nonce"`
}

type MoveResult struct {
	Seat          int             `json:"seat"`
	TokenID       int             `json:"token_id"`
	FromProgress  int             `json:"from_progress"`
	ToProgress    int             `json:"to_progress"`
	DiceValue     int             `json:"dice_value"`
	Captured      []CapturedToken `json:"captured"`
	ReachedHome   bool            `json:"reached_home"`
	PlayerWon     bool            `json:"player_won"`
	PlayerRank    int             `json:"player_rank"`
	ExtraTurn     bool            `json:"extra_turn"`
	MatchFinished bool            `json:"match_finished"`
	NextSeat      int             `json:"next_seat"`
	NextPhase     Phase           `json:"next_phase"`
}

type Ranking struct {
	Seat   int          `json:"seat"`
	UserID string       `json:"user_id"`
	Rank   int          `json:"rank"`
	Status PlayerStatus `json:"status"`
}

// SeatInput describes a player joining a match.
type SeatInput struct {
	Seat   int
	UserID string
	IsBot  bool
}

// NewState initializes a fresh deterministic Ludo game state.
func NewState(rules RulesConfig, seats []SeatInput) (*State, error) {
	if len(seats) < 2 || len(seats) > NumSeats {
		return nil, fmt.Errorf("%w: need 2..4 players, got %d", ErrInvalidConfig, len(seats))
	}
	if rules.TokensPerPlayer < 1 || rules.TokensPerPlayer > MaxTokens {
		return nil, fmt.Errorf("%w: tokens_per_player must be 1..4", ErrInvalidConfig)
	}

	seen := make(map[int]bool, len(seats))
	players := make([]PlayerState, len(seats))
	for i, s := range seats {
		if s.Seat < 0 || s.Seat >= NumSeats {
			return nil, fmt.Errorf("%w: invalid seat %d", ErrInvalidConfig, s.Seat)
		}
		if seen[s.Seat] {
			return nil, fmt.Errorf("%w: duplicate seat %d", ErrInvalidConfig, s.Seat)
		}
		seen[s.Seat] = true
		tokens := make([]int, rules.TokensPerPlayer)
		for t := range tokens {
			tokens[t] = ProgressBase
		}
		players[i] = PlayerState{
			Seat:   s.Seat,
			UserID: s.UserID,
			IsBot:  s.IsBot,
			Status: PlayerActive,
			Tokens: tokens,
		}
	}

	slices.SortFunc(players, func(a, b PlayerState) int {
		return a.Seat - b.Seat
	})

	return &State{
		Rules:       rules,
		Players:     players,
		CurrentSeat: players[0].Seat,
		Phase:       PhaseAwaitingRoll,
		LegalMoves:  []int{},
		TurnCount:   1,
	}, nil
}

// GlobalCell converts a seat and logical progress (0..50) into outer-loop cell (0..51).
// Returns -1 when the token is in base or private home stretch/finished.
func GlobalCell(seat, progress int) int {
	if progress < ProgressStart || progress > ProgressLoopEnd {
		return -1
	}
	return (SeatStartCell[seat] + progress) % OuterLoopSize
}

func (s *State) playerBySeat(seat int) (*PlayerState, int) {
	for i := range s.Players {
		if s.Players[i].Seat == seat {
			return &s.Players[i], i
		}
	}
	return nil, -1
}

// LegalMovesFor computes sorted token IDs that seat can legally move for diceValue.
func (s *State) LegalMovesFor(seat, diceValue int) []int {
	p, _ := s.playerBySeat(seat)
	if p == nil || p.Status != PlayerActive || diceValue < 1 || diceValue > 6 {
		return nil
	}
	moves := make([]int, 0, len(p.Tokens))
	for tokenID, prog := range p.Tokens {
		if prog == ProgressHomeEnd {
			continue
		}
		if prog == ProgressBase {
			if !s.Rules.RequireSixToExit || diceValue == 6 {
				moves = append(moves, tokenID)
			}
			continue
		}
		if prog+diceValue <= ProgressHomeEnd {
			moves = append(moves, tokenID)
		}
	}
	return moves
}

// ApplyRoll applies a server-generated dice value for the active seat.
func (s *State) ApplyRoll(seat, diceValue int) (RollResult, error) {
	if s.Phase == PhaseFinished {
		return RollResult{}, ErrMatchFinished
	}
	if s.Phase != PhaseAwaitingRoll {
		return RollResult{}, ErrInvalidPhase
	}
	if seat != s.CurrentSeat {
		return RollResult{}, ErrNotYourTurn
	}
	if diceValue < 1 || diceValue > 6 {
		return RollResult{}, ErrInvalidDiceValue
	}

	s.DiceNonce++
	res := RollResult{
		Seat:  seat,
		Value: diceValue,
		Nonce: s.DiceNonce,
	}

	if diceValue == 6 {
		s.ConsecutiveSixes++
		if s.Rules.TripleSixPenalty && s.ConsecutiveSixes >= 3 {
			s.ConsecutiveSixes = 0
			s.PendingDice = 0
			s.LegalMoves = []int{}
			res.TripleSixPenalty = true
			res.AutoSkip = true
			s.advanceTurn()
			res.NextSeat = s.CurrentSeat
			res.NextPhase = s.Phase
			return res, nil
		}
	} else {
		s.ConsecutiveSixes = 0
	}

	moves := s.LegalMovesFor(seat, diceValue)
	if len(moves) == 0 {
		s.PendingDice = 0
		s.LegalMoves = []int{}
		// Rolling a 6 with no legal moves still loses the turn; consecutive sixes reset.
		s.ConsecutiveSixes = 0
		res.AutoSkip = true
		s.advanceTurn()
		res.NextSeat = s.CurrentSeat
		res.NextPhase = s.Phase
		return res, nil
	}

	s.PendingDice = diceValue
	s.LegalMoves = moves
	s.Phase = PhaseAwaitingMove
	res.LegalMoves = slices.Clone(moves)
	res.NextSeat = s.CurrentSeat
	res.NextPhase = s.Phase
	return res, nil
}

// ApplyMove executes a validated token move for the active seat.
func (s *State) ApplyMove(seat, tokenID int) (MoveResult, error) {
	if s.Phase == PhaseFinished {
		return MoveResult{}, ErrMatchFinished
	}
	if s.Phase != PhaseAwaitingMove {
		return MoveResult{}, ErrInvalidPhase
	}
	if seat != s.CurrentSeat {
		return MoveResult{}, ErrNotYourTurn
	}
	if !slices.Contains(s.LegalMoves, tokenID) {
		return MoveResult{}, ErrIllegalMove
	}

	p, _ := s.playerBySeat(seat)
	dice := s.PendingDice
	from := p.Tokens[tokenID]
	var to int
	if from == ProgressBase {
		to = ProgressStart
	} else {
		to = from + dice
	}

	p.Tokens[tokenID] = to
	res := MoveResult{
		Seat:         seat,
		TokenID:      tokenID,
		FromProgress: from,
		ToProgress:   to,
		DiceValue:    dice,
		ReachedHome:  to == ProgressHomeEnd,
	}

	// Check captures on non-safe outer-loop cells.
	if destCell := GlobalCell(seat, to); destCell >= 0 && !SafeCells[destCell] {
		for i := range s.Players {
			opp := &s.Players[i]
			if opp.Seat == seat || opp.Status != PlayerActive {
				continue
			}
			// Team Up rule: teammates (0&2 or 1&3) can NEVER capture each other!
			if s.Rules.TeamUp && teamOfSeat(opp.Seat) == teamOfSeat(seat) {
				continue
			}
			for oppTokID, oppProg := range opp.Tokens {
				if GlobalCell(opp.Seat, oppProg) == destCell {
					opp.Tokens[oppTokID] = ProgressBase
					res.Captured = append(res.Captured, CapturedToken{
						Seat:         opp.Seat,
						TokenID:      oppTokID,
						FromProgress: oppProg,
					})
				}
			}
		}
	}

	// One Kill Win: first player to capture ANY opponent pawn wins immediately!
	if s.Rules.OneKillWins && len(res.Captured) > 0 {
		p.Status = PlayerFinished
		p.Rank = 1
		res.PlayerWon = true
		res.PlayerRank = 1
		s.PendingDice = 0
		s.LegalMoves = []int{}
		s.assignRemainingRanksByProgress()
		s.Phase = PhaseFinished
		res.MatchFinished = true
		res.NextSeat = s.CurrentSeat
		res.NextPhase = PhaseFinished
		return res, nil
	}

	// Check if player finished all tokens.
	if allTokensHome(p.Tokens) {
		p.Status = PlayerFinished
		p.Rank = s.nextWinnerRank()
		res.PlayerWon = true
		res.PlayerRank = p.Rank
	}

	// Reset pending roll state before determining next turn.
	s.PendingDice = 0
	s.LegalMoves = []int{}

	// Determine if match is complete.
	if s.checkMatchEnd() {
		s.Phase = PhaseFinished
		res.MatchFinished = true
		res.NextSeat = s.CurrentSeat
		res.NextPhase = PhaseFinished
		return res, nil
	}

	// Extra turn rules (only if player is still active).
	extra := false
	if p.Status == PlayerActive {
		if s.Rules.ExtraTurnOnSix && dice == 6 {
			extra = true
		}
		if s.Rules.ExtraTurnOnCapture && len(res.Captured) > 0 {
			extra = true
		}
		if s.Rules.ExtraTurnOnHome && res.ReachedHome {
			extra = true
		}
	}

	res.ExtraTurn = extra
	if extra {
		s.Phase = PhaseAwaitingRoll
		s.TurnCount++
	} else {
		s.ConsecutiveSixes = 0
		s.advanceTurn()
	}

	res.NextSeat = s.CurrentSeat
	res.NextPhase = s.Phase
	return res, nil
}

// ChooseAutoMove deterministically selects the best legal move for timeouts or bots.
// Priority: finish home > capture opponent > exit base > advance furthest token.
func (s *State) ChooseAutoMove(seat int) (int, error) {
	if s.Phase != PhaseAwaitingMove {
		return -1, ErrInvalidPhase
	}
	if seat != s.CurrentSeat {
		return -1, ErrNotYourTurn
	}
	if len(s.LegalMoves) == 0 {
		return -1, ErrIllegalMove
	}
	if len(s.LegalMoves) == 1 {
		return s.LegalMoves[0], nil
	}

	p, _ := s.playerBySeat(seat)
	dice := s.PendingDice

	bestToken := s.LegalMoves[0]
	bestScore := -1
	for _, tokID := range s.LegalMoves {
		from := p.Tokens[tokID]
		var to int
		if from == ProgressBase {
			to = ProgressStart
		} else {
			to = from + dice
		}

		score := to
		if to == ProgressHomeEnd {
			score += 1000
		}
		if from == ProgressBase {
			score += 200
		}
		if cell := GlobalCell(seat, to); cell >= 0 {
			if SafeCells[cell] {
				score += 50
			} else if s.wouldCapture(seat, cell) {
				score += 500
			}
		}
		if score > bestScore {
			bestScore = score
			bestToken = tokID
		}
	}
	return bestToken, nil
}

// ForfeitSeat marks a player as forfeited, assigns them the worst available rank,
// and finishes the match if only 1 active player remains.
func (s *State) ForfeitSeat(seat int) (matchFinished bool, err error) {
	if s.Phase == PhaseFinished {
		return true, ErrMatchFinished
	}
	p, _ := s.playerBySeat(seat)
	if p == nil {
		return false, ErrPlayerNotActive
	}
	if p.Status != PlayerActive {
		return s.Phase == PhaseFinished, nil
	}

	p.Status = PlayerForfeited
	p.Rank = s.nextForfeitRank()

	if s.checkMatchEnd() {
		s.Phase = PhaseFinished
		s.PendingDice = 0
		s.LegalMoves = []int{}
		return true, nil
	}

	if s.CurrentSeat == seat {
		s.PendingDice = 0
		s.LegalMoves = []int{}
		s.ConsecutiveSixes = 0
		s.advanceTurn()
	}
	return false, nil
}

// Rankings returns players ordered by Rank ascending.
func (s *State) Rankings() []Ranking {
	out := make([]Ranking, len(s.Players))
	for i, p := range s.Players {
		out[i] = Ranking{
			Seat:   p.Seat,
			UserID: p.UserID,
			Rank:   p.Rank,
			Status: p.Status,
		}
	}
	slices.SortFunc(out, func(a, b Ranking) int {
		if a.Rank != b.Rank {
			return a.Rank - b.Rank
		}
		return a.Seat - b.Seat
	})
	return out
}

// Clone returns a deep copy of the game state.
func (s *State) Clone() *State {
	cp := *s
	cp.LegalMoves = slices.Clone(s.LegalMoves)
	cp.Players = make([]PlayerState, len(s.Players))
	for i, p := range s.Players {
		cp.Players[i] = p
		cp.Players[i].Tokens = slices.Clone(p.Tokens)
	}
	return &cp
}

func (s *State) wouldCapture(seat, cell int) bool {
	for i := range s.Players {
		opp := &s.Players[i]
		if opp.Seat == seat || opp.Status != PlayerActive {
			continue
		}
		for _, prog := range opp.Tokens {
			if GlobalCell(opp.Seat, prog) == cell {
				return true
			}
		}
	}
	return false
}

func (s *State) advanceTurn() {
	_, idx := s.playerBySeat(s.CurrentSeat)
	n := len(s.Players)
	for step := 1; step <= n; step++ {
		next := &s.Players[(idx+step)%n]
		if next.Status == PlayerActive {
			s.CurrentSeat = next.Seat
			s.Phase = PhaseAwaitingRoll
			s.TurnCount++
			return
		}
	}
	s.Phase = PhaseFinished
}

func (s *State) nextWinnerRank() int {
	rank := 1
	for _, p := range s.Players {
		if p.Status == PlayerFinished && p.Rank >= rank {
			rank = p.Rank + 1
		}
	}
	return rank
}

func (s *State) nextForfeitRank() int {
	lowest := len(s.Players)
	for _, p := range s.Players {
		if p.Status == PlayerForfeited && p.Rank > 0 && p.Rank <= lowest {
			lowest = p.Rank - 1
		}
	}
	return lowest
}

func (s *State) checkMatchEnd() bool {
	finished := 0
	active := 0
	for _, p := range s.Players {
		switch p.Status {
		case PlayerFinished:
			finished++
		case PlayerActive:
			active++
		}
	}

	if s.Rules.TeamUp {
		teamFinished := [2]int{}
		teamForfeited := [2]int{}
		teamSize := [2]int{}
		for _, p := range s.Players {
			tm := teamOfSeat(p.Seat)
			teamSize[tm]++
			if p.Status == PlayerFinished {
				teamFinished[tm]++
			} else if p.Status == PlayerForfeited {
				teamForfeited[tm]++
			}
		}
		winTeam := -1
		if teamSize[0] > 0 && (teamFinished[0] == teamSize[0] || (teamSize[1] > 0 && teamForfeited[1] == teamSize[1])) {
			winTeam = 0
		} else if teamSize[1] > 0 && (teamFinished[1] == teamSize[1] || (teamSize[0] > 0 && teamForfeited[0] == teamSize[0])) {
			winTeam = 1
		}
		if winTeam >= 0 {
			for i := range s.Players {
				if teamOfSeat(s.Players[i].Seat) == winTeam {
					s.Players[i].Rank = 1
				} else {
					s.Players[i].Rank = 2
				}
			}
			return true
		}
		return false
	}

	if s.Rules.QuickFirstWins && finished >= 1 {
		s.assignRemainingRanksByProgress()
		return true
	}
	if active <= 1 {
		s.assignRemainingRanksByProgress()
		return true
	}
	return false
}

func (s *State) assignRemainingRanksByProgress() {
	// Rank any remaining active players by total progress descending.
	var remaining []*PlayerState
	for i := range s.Players {
		if s.Players[i].Status == PlayerActive {
			remaining = append(remaining, &s.Players[i])
		}
	}
	slices.SortFunc(remaining, func(a, b *PlayerState) int {
		pa, pb := sumProgress(a.Tokens), sumProgress(b.Tokens)
		if pa != pb {
			return pb - pa
		}
		return a.Seat - b.Seat
	})
	nextRank := s.nextWinnerRank()
	for _, p := range remaining {
		p.Rank = nextRank
		nextRank++
	}
}

func allTokensHome(tokens []int) bool {
	for _, prog := range tokens {
		if prog != ProgressHomeEnd {
			return false
		}
	}
	return true
}

func sumProgress(tokens []int) int {
	total := 0
	for _, prog := range tokens {
		if prog > 0 {
			total += prog
		}
	}
	return total
}
