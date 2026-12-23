package rng

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/binary"
	"encoding/hex"
	"errors"
	"fmt"
	"math/big"
)

// NewServerSeed generates a cryptographically secure 32-byte seed and returns
// both the raw hex seed (kept secret until match end) and its SHA-256 commit hash.
func NewServerSeed() (seedHex string, commitHashHex string, err error) {
	var buf [32]byte
	if _, err = rand.Read(buf[:]); err != nil {
		return "", "", fmt.Errorf("read crypto/rand: %w", err)
	}
	seedHex = hex.EncodeToString(buf[:])
	sum := sha256.Sum256(buf[:])
	commitHashHex = hex.EncodeToString(sum[:])
	return seedHex, commitHashHex, nil
}

// VerifySeedCommit verifies that SHA-256(decoded seedHex) equals commitHashHex.
func VerifySeedCommit(seedHex, commitHashHex string) (bool, error) {
	raw, err := hex.DecodeString(seedHex)
	if err != nil {
		return false, err
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:]) == commitHashHex, nil
}

// RollDiceCrypto returns a uniform CSPRNG die value in [1, 6].
func RollDiceCrypto() (int, error) {
	n, err := rand.Int(rand.Reader, big.NewInt(6))
	if err != nil {
		return 0, fmt.Errorf("roll crypto dice: %w", err)
	}
	return int(n.Int64()) + 1, nil
}

// RollDiceProvablyFair derives an unbiased die value in [1, 6] from
// HMAC-SHA256(serverSeed, matchID:nonce) using rejection sampling to avoid modulo bias.
func RollDiceProvablyFair(serverSeedHex, matchID string, nonce uint64) (int, error) {
	seed, err := hex.DecodeString(serverSeedHex)
	if err != nil || len(seed) == 0 {
		return 0, errors.New("invalid server seed")
	}
	// Reject values >= limit to eliminate modulo bias (2^32 - (2^32 % 6)).
	const limit uint32 = 4294967292 // 715827882 * 6
	for attempt := uint32(0); attempt < 16; attempt++ {
		mac := hmac.New(sha256.New, seed)
		_, _ = fmt.Fprintf(mac, "%s:%d:%d", matchID, nonce, attempt)
		digest := mac.Sum(nil)
		val := binary.BigEndian.Uint32(digest[:4])
		if val < limit {
			return int(val%6) + 1, nil
		}
	}
	// Statistically unreachable (~(4/2^32)^16); fallback to CSPRNG.
	return RollDiceCrypto()
}
