package auth

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/golang-jwt/jwt/v5"
	"github.com/google/uuid"
)

var (
	ErrUnauthorized   = errors.New("unauthorized")
	ErrInvalidRefresh = errors.New("invalid or expired refresh token")
	ErrUserBanned     = errors.New("user account is banned")
)

type User struct {
	ID               string     `json:"id"`
	Username         string     `json:"username"`
	DisplayName      string     `json:"display_name"`
	AvatarID         string     `json:"avatar_id"`
	AuthProvider     string     `json:"auth_provider"`
	KYCStatus        string     `json:"kyc_status"`
	Role             string     `json:"role"`
	IsBanned         bool       `json:"-"`
	LastDailyClaimAt *time.Time `json:"last_daily_claim_at,omitempty"`
	CreatedAt        time.Time  `json:"created_at"`
}

type Session struct {
	ID               string
	UserID           string
	DeviceID         string
	RefreshTokenHash string
	ExpiresAt        time.Time
	RevokedAt        *time.Time
}

type DeviceInput struct {
	DeviceID    string `json:"device_id"`
	Platform    string `json:"platform"`
	DeviceModel string `json:"device_model,omitempty"`
	AppVersion  string `json:"app_version,omitempty"`
	IP          string `json:"-"`
}

type TokenPair struct {
	AccessToken      string `json:"access_token"`
	RefreshToken     string `json:"refresh_token"`
	AccessExpiresIn  int64  `json:"access_expires_in_sec"`
	RefreshExpiresIn int64  `json:"refresh_expires_in_sec"`
}

type Claims struct {
	UserID    string `json:"sub"`
	SessionID string `json:"sid"`
	DeviceID  string `json:"did"`
	Role      string `json:"role"`
	jwt.RegisteredClaims
}

type Repository interface {
	CreateGuestUser(ctx context.Context, user User, dev DeviceInput) (User, error)
	GetUserByID(ctx context.Context, userID string) (User, error)
	CreateSession(ctx context.Context, sess Session) error
	GetSessionByRefreshHash(ctx context.Context, hash string) (Session, error)
	RevokeSession(ctx context.Context, sessionID string) error
	RevokeAllUserSessions(ctx context.Context, userID string) error
	UpsertDevice(ctx context.Context, userID string, dev DeviceInput) error
}

type Service struct {
	repo          Repository
	accessSecret  []byte
	accessTTL     time.Duration
	refreshTTL    time.Duration
	onNewUserFunc func(ctx context.Context, userID string) error
}

func NewService(repo Repository, accessSecret string, accessTTL, refreshTTL time.Duration) *Service {
	if accessTTL <= 0 {
		accessTTL = 15 * time.Minute
	}
	if refreshTTL <= 0 {
		refreshTTL = 30 * 24 * time.Hour
	}
	return &Service{
		repo:         repo,
		accessSecret: []byte(accessSecret),
		accessTTL:    accessTTL,
		refreshTTL:   refreshTTL,
	}
}

// OnNewUser registers a hook invoked after a new user account is created (e.g. starter bonus).
func (s *Service) OnNewUser(fn func(ctx context.Context, userID string) error) {
	s.onNewUserFunc = fn
}

func (s *Service) GuestLogin(ctx context.Context, displayName string, dev DeviceInput) (User, TokenPair, error) {
	id, err := uuid.NewV7()
	if err != nil {
		return User{}, TokenPair{}, err
	}
	short := strings.ReplaceAll(id.String(), "-", "")
	if len(short) > 10 {
		short = short[len(short)-10:]
	}
	username := "guest_" + short
	displayName = strings.TrimSpace(displayName)
	if displayName == "" {
		displayName = "Player " + strings.ToUpper(short[:4])
	}
	if len(displayName) > 32 {
		displayName = displayName[:32]
	}
	if dev.DeviceID == "" {
		dev.DeviceID = "dev_" + short
	}
	if dev.Platform != "android" && dev.Platform != "ios" && dev.Platform != "web" {
		dev.Platform = "android"
	}

	user := User{
		ID:           id.String(),
		Username:     username,
		DisplayName:  displayName,
		AvatarID:     "default_1",
		AuthProvider: "guest",
		KYCStatus:    "unverified",
		Role:         "player",
		CreatedAt:    time.Now().UTC(),
	}
	created, err := s.repo.CreateGuestUser(ctx, user, dev)
	if err != nil {
		return User{}, TokenPair{}, err
	}
	if s.onNewUserFunc != nil {
		if err := s.onNewUserFunc(ctx, created.ID); err != nil {
			return User{}, TokenPair{}, fmt.Errorf("new user hook: %w", err)
		}
	}

	tokens, err := s.issueSessionAndTokens(ctx, created, dev.DeviceID)
	if err != nil {
		return User{}, TokenPair{}, err
	}
	return created, tokens, nil
}

func (s *Service) Refresh(ctx context.Context, rawRefreshToken string) (User, TokenPair, error) {
	if strings.TrimSpace(rawRefreshToken) == "" {
		return User{}, TokenPair{}, ErrInvalidRefresh
	}
	hash := HashToken(rawRefreshToken)
	sess, err := s.repo.GetSessionByRefreshHash(ctx, hash)
	if err != nil {
		return User{}, TokenPair{}, ErrInvalidRefresh
	}
	// Reuse of a revoked refresh token indicates possible token theft -> revoke all sessions.
	if sess.RevokedAt != nil {
		_ = s.repo.RevokeAllUserSessions(ctx, sess.UserID)
		return User{}, TokenPair{}, ErrInvalidRefresh
	}
	if time.Now().UTC().After(sess.ExpiresAt) {
		return User{}, TokenPair{}, ErrInvalidRefresh
	}

	user, err := s.repo.GetUserByID(ctx, sess.UserID)
	if err != nil {
		return User{}, TokenPair{}, ErrInvalidRefresh
	}
	if user.IsBanned {
		return User{}, TokenPair{}, ErrUserBanned
	}

	if err := s.repo.RevokeSession(ctx, sess.ID); err != nil {
		return User{}, TokenPair{}, err
	}
	tokens, err := s.issueSessionAndTokens(ctx, user, sess.DeviceID)
	if err != nil {
		return User{}, TokenPair{}, err
	}
	return user, tokens, nil
}

func (s *Service) Logout(ctx context.Context, sessionID string) error {
	if sessionID == "" {
		return nil
	}
	return s.repo.RevokeSession(ctx, sessionID)
}

func (s *Service) VerifyAccessToken(tokenString string) (*Claims, error) {
	tok, err := jwt.ParseWithClaims(tokenString, &Claims{}, func(t *jwt.Token) (any, error) {
		if _, ok := t.Method.(*jwt.SigningMethodHMAC); !ok {
			return nil, fmt.Errorf("unexpected signing method: %v", t.Header["alg"])
		}
		return s.accessSecret, nil
	})
	if err != nil || !tok.Valid {
		return nil, ErrUnauthorized
	}
	claims, ok := tok.Claims.(*Claims)
	if !ok || claims.UserID == "" {
		return nil, ErrUnauthorized
	}
	return claims, nil
}

func (s *Service) issueSessionAndTokens(ctx context.Context, user User, deviceID string) (TokenPair, error) {
	sessID, err := uuid.NewV7()
	if err != nil {
		return TokenPair{}, err
	}
	rawRefresh, err := generateOpaqueToken(32)
	if err != nil {
		return TokenPair{}, err
	}

	now := time.Now().UTC()
	sess := Session{
		ID:               sessID.String(),
		UserID:           user.ID,
		DeviceID:         deviceID,
		RefreshTokenHash: HashToken(rawRefresh),
		ExpiresAt:        now.Add(s.refreshTTL),
	}
	if err := s.repo.CreateSession(ctx, sess); err != nil {
		return TokenPair{}, err
	}

	claims := Claims{
		UserID:    user.ID,
		SessionID: sess.ID,
		DeviceID:  deviceID,
		Role:      user.Role,
		RegisteredClaims: jwt.RegisteredClaims{
			Subject:   user.ID,
			IssuedAt:  jwt.NewNumericDate(now),
			ExpiresAt: jwt.NewNumericDate(now.Add(s.accessTTL)),
			Issuer:    "mobile-ludo",
		},
	}
	jwtTok := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	access, err := jwtTok.SignedString(s.accessSecret)
	if err != nil {
		return TokenPair{}, err
	}

	return TokenPair{
		AccessToken:      access,
		RefreshToken:     rawRefresh,
		AccessExpiresIn:  int64(s.accessTTL.Seconds()),
		RefreshExpiresIn: int64(s.refreshTTL.Seconds()),
	}, nil
}

func HashToken(raw string) string {
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func generateOpaqueToken(numBytes int) (string, error) {
	b := make([]byte, numBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(b), nil
}
