package social

import (
	"context"
	"strings"
	"sync"
	"time"
)

type MemoryRepository struct {
	mu       sync.Mutex
	items    map[string]StoreItemView
	owned    map[string]map[string]bool // userID -> itemID -> equipped
	friends  []friendRec
	users    map[string]memUser
	refByUID map[string]string
	redeemed map[string]string // refereeID -> referrerID
	rewards  map[string]int64
}

type memUser struct {
	id, username, displayName, avatarID string
}

type friendRec struct {
	requester, target, status string
	since                     time.Time
}

func NewMemoryRepository() *MemoryRepository {
	return &MemoryRepository{
		items: map[string]StoreItemView{
			"board_royal_wood":     {ID: "board_royal_wood", Category: "board", Title: "Royal Wood Board", Currency: "COIN", Price: 0, IsDefault: true},
			"board_emerald_velvet": {ID: "board_emerald_velvet", Category: "board", Title: "Emerald Velvet Board", Currency: "COIN", Price: 1500},
			"dice_gold_ivory":      {ID: "dice_gold_ivory", Category: "dice", Title: "Gold Ivory Dice", Currency: "COIN", Price: 0, IsDefault: true},
			"dice_ruby_flame":      {ID: "dice_ruby_flame", Category: "dice", Title: "Ruby Flame Dice", Currency: "COIN", Price: 1200},
			"token_crown_v1":       {ID: "token_crown_v1", Category: "token", Title: "Crown Tokens", Currency: "COIN", Price: 0, IsDefault: true},
		},
		owned:    make(map[string]map[string]bool),
		users:    make(map[string]memUser),
		refByUID: make(map[string]string),
		redeemed: make(map[string]string),
		rewards:  make(map[string]int64),
	}
}

func (m *MemoryRepository) SeedUser(id, username, displayName string) {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.users[id] = memUser{id: id, username: username, displayName: displayName, avatarID: "default_1"}
}

func (m *MemoryRepository) ListStoreItems(_ context.Context, userID string) ([]StoreItemView, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := make([]StoreItemView, 0, len(m.items))
	uOwned := m.owned[userID]
	for _, it := range m.items {
		cp := it
		if cp.IsDefault || (uOwned != nil && contains(uOwned, cp.ID)) {
			cp.Owned = true
		}
		if uOwned != nil {
			cp.Equipped = uOwned[cp.ID]
		}
		out = append(out, cp)
	}
	return out, nil
}

func contains(mp map[string]bool, k string) bool {
	_, ok := mp[k]
	return ok
}

func (m *MemoryRepository) GetStoreItem(_ context.Context, itemID string) (StoreItemView, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	it, ok := m.items[itemID]
	if !ok {
		return StoreItemView{}, ErrItemNotFound
	}
	return it, nil
}

func (m *MemoryRepository) IsItemOwned(_ context.Context, userID, itemID string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	_, ok := m.owned[userID][itemID]
	return ok, nil
}

func (m *MemoryRepository) GrantOwnedItem(_ context.Context, userID, itemID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.owned[userID] == nil {
		m.owned[userID] = make(map[string]bool)
	}
	if _, exists := m.owned[userID][itemID]; !exists {
		m.owned[userID][itemID] = false
	}
	return nil
}

func (m *MemoryRepository) EquipItem(_ context.Context, userID, itemID, category string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	if m.owned[userID] == nil {
		m.owned[userID] = make(map[string]bool)
	}
	for id := range m.owned[userID] {
		if m.items[id].Category == category {
			m.owned[userID][id] = false
		}
	}
	m.owned[userID][itemID] = true
	return nil
}

func (m *MemoryRepository) GetEquippedLoadout(_ context.Context, userID string) (EquippedLoadout, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	out := EquippedLoadout{BoardID: "board_royal_wood", DiceID: "dice_gold_ivory", TokenID: "token_crown_v1"}
	for id, eq := range m.owned[userID] {
		if !eq {
			continue
		}
		switch m.items[id].Category {
		case "board":
			out.BoardID = id
		case "dice":
			out.DiceID = id
		case "token":
			out.TokenID = id
		}
	}
	return out, nil
}

func (m *MemoryRepository) ListFriends(_ context.Context, userID string) ([]FriendView, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	var out []FriendView
	for _, f := range m.friends {
		if f.requester != userID && f.target != userID {
			continue
		}
		other := f.target
		status := "pending_out"
		if f.status == "accepted" {
			status = "accepted"
		}
		if f.target == userID {
			other = f.requester
			if f.status != "accepted" {
				status = "pending_in"
			}
		}
		u := m.users[other]
		out = append(out, FriendView{UserID: other, Username: u.username, DisplayName: u.displayName, AvatarID: u.avatarID, Status: status, Since: f.since})
	}
	return out, nil
}

func (m *MemoryRepository) FindUserIDByUsername(_ context.Context, username string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for _, u := range m.users {
		if strings.EqualFold(u.username, username) {
			return u.id, nil
		}
	}
	return "", ErrUserNotFound
}

func (m *MemoryRepository) UpsertFriendRequest(_ context.Context, req, tgt string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.friends = append(m.friends, friendRec{requester: req, target: tgt, status: "pending", since: time.Now().UTC()})
	return nil
}

func (m *MemoryRepository) AcceptFriendRequest(_ context.Context, userID, requesterID string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	for i := range m.friends {
		if m.friends[i].requester == requesterID && m.friends[i].target == userID && m.friends[i].status == "pending" {
			m.friends[i].status = "accepted"
			return nil
		}
	}
	return ErrFriendshipNotFound
}

func (m *MemoryRepository) RemoveFriendship(_ context.Context, u1, u2 string) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	kept := m.friends[:0]
	for _, f := range m.friends {
		if (f.requester == u1 && f.target == u2) || (f.requester == u2 && f.target == u1) {
			continue
		}
		kept = append(kept, f)
	}
	m.friends = kept
	return nil
}

func (m *MemoryRepository) GetOrCreateReferralCode(_ context.Context, userID string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	if c, ok := m.refByUID[userID]; ok {
		return c, nil
	}
	c := generateRefCode()
	m.refByUID[userID] = c
	return c, nil
}

func (m *MemoryRepository) FindUserIDByReferralCode(_ context.Context, code string) (string, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	for uid, c := range m.refByUID {
		if strings.EqualFold(c, code) {
			return uid, nil
		}
	}
	return "", ErrInvalidReferral
}

func (m *MemoryRepository) HasRedeemedReferral(_ context.Context, refereeID string) (bool, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	_, ok := m.redeemed[refereeID]
	return ok, nil
}

func (m *MemoryRepository) RecordReferral(_ context.Context, referrerID, refereeID string, reward int64) error {
	m.mu.Lock()
	defer m.mu.Unlock()
	m.redeemed[refereeID] = referrerID
	m.rewards[referrerID] += reward
	return nil
}

func (m *MemoryRepository) GetReferralStats(_ context.Context, userID string) (int, int64, error) {
	m.mu.Lock()
	defer m.mu.Unlock()
	count := 0
	for _, r := range m.redeemed {
		if r == userID {
			count++
		}
	}
	return count, m.rewards[userID], nil
}

func (m *MemoryRepository) SavePushToken(context.Context, string, string, string) error { return nil }

func (m *MemoryRepository) ListLeaderboardFallback(_ context.Context, _ int) ([]LeaderboardEntry, error) {
	return []LeaderboardEntry{}, nil
}

func (m *MemoryRepository) ResolveUsersMeta(_ context.Context, _ []string) (map[string]struct{ Name, Avatar string }, error) {
	return map[string]struct{ Name, Avatar string }{}, nil
}
