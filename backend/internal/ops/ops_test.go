package ops

import (
	"testing"
)

func TestCollusionDetectionAndBracketGeneration(t *testing.T) {
	findings := EvaluateMatchCollusion([]PlayerTelemetry{
		{UserID: "u1", DeviceID: "dev-same", IP: "10.0.0.1", RepeatPairsLast24: 6},
		{UserID: "u2", DeviceID: "dev-same", IP: "10.0.0.1", Forfeited: true, DurationSeconds: 12},
	})

	hasDev := false
	hasIP := false
	hasRepeat := false
	hasForfeit := false
	for _, f := range findings {
		switch f.FlagType {
		case "shared_device":
			hasDev = true
		case "shared_ip":
			hasIP = true
		case "repeat_opponent":
			hasRepeat = true
		case "forfeit_abuse":
			hasForfeit = true
		}
	}
	if !hasDev || !hasIP || !hasRepeat || !hasForfeit {
		t.Fatalf("expected all 4 fraud signals, got %+v", findings)
	}

	bracket := GenerateRoundOneBracket([]string{"u1", "u2", "u3", "u4", "u5", "u6", "u7", "u8"})
	if len(bracket) != 4 || bracket[0].PlayerAID != "u1" || bracket[3].PlayerBID != "u8" {
		t.Fatalf("unexpected bracket: %+v", bracket)
	}

	if err := ValidateFlagKey("real_money_enabled"); err != nil {
		t.Fatalf("expected valid flag key, got %v", err)
	}
	if err := ValidateFlagKey("drop_tables"); err == nil {
		t.Fatalf("expected invalid flag key error")
	}
	if CanMutateConfig("player") || !CanMutateConfig("admin") {
		t.Fatalf("RBAC mutation check failed")
	}
}
