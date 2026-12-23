package ops

// PlayerTelemetry captures connection & match signals for collusion scoring.
type PlayerTelemetry struct {
	UserID            string
	DeviceID          string
	IP                string
	Forfeited         bool
	DurationSeconds   int
	RepeatPairsLast24 int
}

// FraudFinding describes a suspicious collusion or abuse pattern detected in a match.
type FraudFinding struct {
	UserID   string         `json:"user_id"`
	FlagType string         `json:"flag_type"` // shared_device | shared_ip | repeat_opponent | forfeit_abuse
	Severity string         `json:"severity"`  // low | medium | high | critical
	Details  map[string]any `json:"details"`
}

// EvaluateMatchCollusion inspects all human players in a completed match and flags
// high-risk collusion patterns (same device, same IP, excessive repeat pairings, fast forfeits).
func EvaluateMatchCollusion(players []PlayerTelemetry) []FraudFinding {
	if len(players) < 2 {
		return nil
	}
	var findings []FraudFinding
	seenDev := make(map[string][]string)
	seenIP := make(map[string][]string)

	for _, p := range players {
		if p.DeviceID != "" {
			seenDev[p.DeviceID] = append(seenDev[p.DeviceID], p.UserID)
		}
		if p.IP != "" {
			seenIP[p.IP] = append(seenIP[p.IP], p.UserID)
		}
		if p.RepeatPairsLast24 >= 5 {
			findings = append(findings, FraudFinding{
				UserID:   p.UserID,
				FlagType: "repeat_opponent",
				Severity: "medium",
				Details:  map[string]any{"repeat_pairs_24h": p.RepeatPairsLast24},
			})
		}
		if p.Forfeited && p.DurationSeconds > 0 && p.DurationSeconds < 25 {
			findings = append(findings, FraudFinding{
				UserID:   p.UserID,
				FlagType: "forfeit_abuse",
				Severity: "low",
				Details:  map[string]any{"duration_sec": p.DurationSeconds},
			})
		}
	}

	for dev, uids := range seenDev {
		if len(uids) >= 2 {
			for _, uid := range uids {
				findings = append(findings, FraudFinding{
					UserID:   uid,
					FlagType: "shared_device",
					Severity: "critical",
					Details:  map[string]any{"device_id": dev, "matched_users": uids},
				})
			}
		}
	}

	for ip, uids := range seenIP {
		if len(uids) >= 2 {
			for _, uid := range uids {
				findings = append(findings, FraudFinding{
					UserID:   uid,
					FlagType: "shared_ip",
					Severity: "high",
					Details:  map[string]any{"ip": ip, "matched_users": uids},
				})
			}
		}
	}

	return findings
}
