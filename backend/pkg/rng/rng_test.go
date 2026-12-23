package rng

import "testing"

func TestServerSeedCommitAndProvablyFairRoll(t *testing.T) {
	seed, hash, err := NewServerSeed()
	if err != nil {
		t.Fatalf("NewServerSeed: %v", err)
	}
	ok, err := VerifySeedCommit(seed, hash)
	if err != nil || !ok {
		t.Fatalf("VerifySeedCommit failed: ok=%v err=%v", ok, err)
	}
	ok, err = VerifySeedCommit(seed, "deadbeef")
	if err != nil || ok {
		t.Fatalf("expected invalid commit hash to fail")
	}

	// Deterministic for same inputs
	a, err := RollDiceProvablyFair(seed, "match-1", 1)
	if err != nil {
		t.Fatal(err)
	}
	b, err := RollDiceProvablyFair(seed, "match-1", 1)
	if err != nil {
		t.Fatal(err)
	}
	if a != b {
		t.Fatalf("expected deterministic roll, got %d vs %d", a, b)
	}

	counts := make(map[int]int)
	for nonce := uint64(1); nonce <= 600; nonce++ {
		v, err := RollDiceProvablyFair(seed, "match-1", nonce)
		if err != nil || v < 1 || v > 6 {
			t.Fatalf("invalid die value %d err=%v", v, err)
		}
		counts[v]++
	}
	for face := 1; face <= 6; face++ {
		if counts[face] == 0 {
			t.Fatalf("face %d never appeared in 600 rolls", face)
		}
	}
}
