using System;
using UnityEngine;

namespace MobileLudo.Core
{
    /// <summary>
    /// Typed bridge DTOs matching proto/unity_bridge.md (v1).
    /// Unity holds zero credentials, zero wallet logic, and zero network sockets.
    /// </summary>
    [Serializable]
    public class BridgeEnvelope
    {
        public int v = 1;
        public string type;
        public string payload; // Raw JSON object string extracted before typed deserialization
    }

    [Serializable]
    public class BridgeRawEnvelope
    {
        public int v;
        public string type;
    }

    [Serializable]
    public class InitMatchPayload
    {
        public int my_seat;
        public string mode = "classic";
        public string theme_id = "royal_wood";
        public string dice_skin_id = "gold_ivory";
        public string token_skin_id = "crown_v1";
        public bool sfx_enabled = true;
        public bool haptics_enabled = true;
        public RoomSnapshotDto snapshot;
    }

    [Serializable]
    public class RoomSnapshotDto
    {
        public string match_id;
        public string mode;
        public string currency;
        public long entry_fee;
        public long pot_total;
        public PlayerStateDto[] players;
        public int current_seat;
        public string phase;
        public int pending_dice;
        public int[] legal_moves;
        public long turn_deadline_ms;
        public string server_seed_hash;
        public long last_seq;
    }

    [Serializable]
    public class PlayerStateDto
    {
        public int seat;
        public string user_id;
        public bool is_bot;
        public string status;
        public int rank;
        public int[] tokens; // -1 base, 0..50 outer loop, 51..55 home lane, 56 home
    }

    [Serializable]
    public class SetTurnPayload
    {
        public int seat;
        public string phase; // awaiting_roll | awaiting_move
        public int[] legal_moves;
        public long turn_deadline_ms;
        public long server_ts_ms;
    }

    [Serializable]
    public class PlayDiceRollPayload
    {
        public int seat;
        public int value; // 1..6 dictated authoritatively by Go server
        public int[] legal_moves;
        public bool auto_skip;
        public bool triple_six_penalty;
    }

    [Serializable]
    public class CapturedTokenDto
    {
        public int seat;
        public int token_id;
        public int from_progress;
    }

    [Serializable]
    public class PlayTokenMovePayload
    {
        public int seat;
        public int token_id;
        public int from_progress;
        public int to_progress;
        public CapturedTokenDto[] captured;
        public bool reached_home;
        public bool extra_turn;
    }

    [Serializable]
    public class UpdatePlayerStatusPayload
    {
        public int seat;
        public string status;
    }

    [Serializable]
    public class PlayEmotePayload
    {
        public int seat;
        public string emote_id;
    }

    [Serializable]
    public class RankingDto
    {
        public int seat;
        public string user_id;
        public int rank;
        public long payout;
    }

    [Serializable]
    public class ShowMatchResultPayload
    {
        public RankingDto[] rankings;
        public string currency;
        public string reason;
    }

    [Serializable]
    public class SetAudioPayload
    {
        public bool sfx_enabled = true;
        public bool haptics_enabled = true;
    }

    [Serializable]
    public class SetPausedPayload
    {
        public bool paused;
    }

    // ---- Outbound Unity -> React Native helper payloads ----
    [Serializable]
    public class UnityReadyEvent
    {
        public int bridge_version = 1;
        public string scene = "LudoBoard3D";
    }

    [Serializable]
    public class TapTokenEvent
    {
        public int token_id;
    }

    [Serializable]
    public class AnimCompleteEvent
    {
        public string anim; // dice_roll | token_move | match_result
    }

    [Serializable]
    public class HapticEvent
    {
        public string kind; // light | medium | heavy | success | error
    }

    [Serializable]
    public class UnityErrorEvent
    {
        public string code;
        public string message;
        public bool fatal;
    }
}
