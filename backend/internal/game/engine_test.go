package game

import (
	"errors"
	"testing"
)

func newTestGame(t *testing.T, rules RulesConfig, seats ...int) *State {
	t.Helper()
	inputs := make([]SeatInput, len(seats))
	for i, seat := range seats {
		inputs[i] = SeatInput{Seat: seat, UserID: "u-" + string(rune('a'+seat))}
	}
	st, err := NewState(rules, inputs)
	if err != nil {
		t.Fatalf("NewState failed: %v", err)
	}
	return st
}

func TestExitBaseRequiresSixInClassic(t *testing.T) {
	st := newTestGame(t, DefaultClassicRules(), 0, 2)

	roll, err := st.ApplyRoll(0, 4)
	if err != nil {
		t.Fatalf("ApplyRoll failed: %v", err)
	}
	if !roll.AutoSkip || roll.NextSeat != 2 {
		t.Fatalf("expected auto skip to seat 2, got %+v", roll)
	}

	// Seat 2 rolls a 6 and exits base.
	roll, err = st.ApplyRoll(2, 6)
	if err != nil {
		t.Fatalf("ApplyRoll(6) failed: %v", err)
	}
	if len(roll.LegalMoves) != 4 {
		t.Fatalf("expected 4 legal moves, got %v", roll.LegalMoves)
	}

	mv, err := st.ApplyMove(2, 0)
	if err != nil {
		t.Fatalf("ApplyMove failed: %v", err)
	}
	if mv.FromProgress != ProgressBase || mv.ToProgress != ProgressStart || !mv.ExtraTurn || mv.NextSeat != 2 {
		t.Fatalf("unexpected move result: %+v", mv)
	}
}

func TestCaptureAndSafeCell(t *testing.T) {
	st := newTestGame(t, DefaultClassicRules(), 0, 1)
	// Seat 0 global cell 14 (progress 14), Seat 1 global cell 14 (progress 1, NOT safe).
	st.Players[0].Tokens[0] = 10
	st.Players[1].Tokens[0] = 1 // Global cell = (13+1)%52 = 14

	if _, err := st.ApplyRoll(0, 4); err != nil {
		t.Fatal(err)
	}
	mv, err := st.ApplyMove(0, 0)
	if err != nil {
		t.Fatal(err)
	}
	if len(mv.Captured) != 1 || mv.Captured[0].Seat != 1 || mv.Captured[0].TokenID != 0 {
		t.Fatalf("expected capture of seat 1 token 0, got %+v", mv.Captured)
	}
	if st.Players[1].Tokens[0] != ProgressBase {
		t.Fatalf("captured token should return to base, got %d", st.Players[1].Tokens[0])
	}
	if !mv.ExtraTurn || mv.NextSeat != 0 {
		t.Fatalf("capture should grant extra turn, got %+v", mv)
	}

	// Verify safe cell 13 prevents capture.
	st.Players[0].Tokens[0] = 9  // +4 -> progress 13 -> global 13 (safe)
	st.Players[1].Tokens[0] = 0  // global 13 (safe)
	if _, err := st.ApplyRoll(0, 4); err != nil {
		t.Fatal(err)
	}
	mv, err = st.ApplyMove(0, 0)
	if err != nil {
		t.Fatal(err)
	}
	if len(mv.Captured) != 0 {
		t.Fatalf("safe cell must not allow capture, got %+v", mv.Captured)
	}
	if st.Players[1].Tokens[0] != 0 {
		t.Fatalf("safe token must stay at progress 0")
	}
}

func TestTripleSixPenalty(t *testing.T) {
	st := newTestGame(t, DefaultClassicRules(), 0, 2)

	// 1st six
	if _, err := st.ApplyRoll(0, 6); err != nil {
		t.Fatal(err)
	}
	if _, err := st.ApplyMove(0, 0); err != nil {
		t.Fatal(err)
	}
	// 2nd six
	if _, err := st.ApplyRoll(0, 6); err != nil {
		t.Fatal(err)
	}
	if _, err := st.ApplyMove(0, 1); err != nil {
		t.Fatal(err)
	}
	// 3rd six -> penalty skip to seat 2
	roll, err := st.ApplyRoll(0, 6)
	if err != nil {
		t.Fatal(err)
	}
	if !roll.TripleSixPenalty || !roll.AutoSkip || roll.NextSeat != 2 {
		t.Fatalf("expected triple six penalty skipping to seat 2, got %+v", roll)
	}
	if st.ConsecutiveSixes != 0 {
		t.Fatalf("consecutive sixes should reset to 0")
	}
}

func TestExactHomeRollAndQuickMatchWin(t *testing.T) {
	rules := DefaultQuickRules()
	rules.TokensPerPlayer = 1
	st := newTestGame(t, rules, 0, 1, 2, 3)

	st.Players[0].Tokens[0] = 54
	roll, err := st.ApplyRoll(0, 3) // Overshoots 56 -> auto skip
	if err != nil {
		t.Fatal(err)
	}
	if !roll.AutoSkip || roll.NextSeat != 1 {
		t.Fatalf("expected overshoot auto-skip to seat 1, got %+v", roll)
	}

	// Bring turn back to seat 0.
	st.CurrentSeat = 0
	st.Phase = PhaseAwaitingRoll
	if _, err := st.ApplyRoll(0, 2); err != nil {
		t.Fatal(err)
	}
	mv, err := st.ApplyMove(0, 0)
	if err != nil {
		t.Fatal(err)
	}
	if !mv.ReachedHome || !mv.PlayerWon || !mv.MatchFinished || mv.PlayerRank != 1 {
		t.Fatalf("expected quick match win, got %+v", mv)
	}
	ranks := st.Rankings()
	if ranks[0].Seat != 0 || ranks[0].Rank != 1 {
		t.Fatalf("unexpected rankings: %+v", ranks)
	}
}

func TestForfeitAndTurnValidation(t *testing.T) {
	st := newTestGame(t, DefaultClassicRules(), 0, 1, 2)

	if _, err := st.ApplyRoll(1, 3); !errors.Is(err, ErrNotYourTurn) {
		t.Fatalf("expected ErrNotYourTurn, got %v", err)
	}
	if _, err := st.ApplyMove(0, 0); !errors.Is(err, ErrInvalidPhase) {
		t.Fatalf("expected ErrInvalidPhase, got %v", err)
	}

	finished, err := st.ForfeitSeat(0)
	if err != nil || finished {
		t.Fatalf("unexpected forfeit result: finished=%v err=%v", finished, err)
	}
	if st.CurrentSeat != 1 {
		t.Fatalf("expected turn to advance to seat 1, got %d", st.CurrentSeat)
	}
	if st.Players[0].Rank != 3 {
		t.Fatalf("forfeited player should receive rank 3, got %d", st.Players[0].Rank)
	}

	finished, err = st.ForfeitSeat(2)
	if err != nil || !finished {
		t.Fatalf("expected match finished after 2nd forfeit, got finished=%v err=%v", finished, err)
	}
	ranks := st.Rankings()
	if ranks[0].Seat != 1 || ranks[0].Rank != 1 || ranks[1].Seat != 2 || ranks[2].Seat != 0 {
		t.Fatalf("unexpected final rankings: %+v", ranks)
	}
}

func TestAutoMovePrefersCaptureAndHome(t *testing.T) {
	st := newTestGame(t, DefaultClassicRules(), 0, 1)
	st.Players[0].Tokens = []int{53, 10, -1, -1}
	st.Players[1].Tokens = []int{0, -1, -1, -1} // global cell 13 (safe)
	st.Players[1].Tokens[1] = 1                  // global cell 14 (capturable)

	if _, err := st.ApplyRoll(0, 3); err != nil {
		t.Fatal(err)
	}
	best, err := st.ChooseAutoMove(0)
	if err != nil {
		t.Fatal(err)
	}
	if best != 0 {
		t.Fatalf("expected token 0 (reaches home 56), got %d", best)
	}

	st.Phase = PhaseAwaitingRoll
	st.Players[0].Tokens[0] = 53 // overshoot on 4 (53+4=57 > 56)
	if _, err := st.ApplyRoll(0, 4); err != nil {
		t.Fatal(err)
	}
	best, err = st.ChooseAutoMove(0)
	if err != nil {
		t.Fatal(err)
	}
	if best != 1 {
		t.Fatalf("expected token 1 (captures opponent at global cell 14), got %d", best)
	}
}
