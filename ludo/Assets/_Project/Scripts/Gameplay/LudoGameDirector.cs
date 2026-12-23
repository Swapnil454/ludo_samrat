using System.Collections.Generic;
using MobileLudo.Core;
using MobileLudo.Visuals;
using UnityEngine;
#if ENABLE_INPUT_SYSTEM
using UnityEngine.InputSystem;
#endif

namespace MobileLudo.Gameplay
{
    /// <summary>
    /// Orchestrates the standalone Unity 3D Ludo scene from typed LudoBridge commands.
    /// Automatically fires the signature SIX-ROLL flame burst & blazing token FIRE BOOST trail!
    /// </summary>
    public class LudoGameDirector : MonoBehaviour
    {
        [SerializeField] private LudoBridge bridge;
        [SerializeField] private BoardBuilder3D boardBuilder;
        [SerializeField] private DiceController3D diceController;
        [SerializeField] private CameraRig3D cameraRig;
        [SerializeField] private VfxAndAudioManager vfxAudio;

        private readonly Dictionary<string, TokenView3D> _tokens = new Dictionary<string, TokenView3D>();
        private readonly Dictionary<string, int> _tokenProgress = new Dictionary<string, int>();
        private GameObject _tokenRoot;
        private int _mySeat = -1;
        private int _currentSeat = -1;
        private int _lastRolledValue;
        private string _phase = "awaiting_roll";
        private bool _hapticsEnabled = true;

        private void Awake()
        {
            if (bridge == null) bridge = FindAnyObjectByType<LudoBridge>();
            if (boardBuilder == null) boardBuilder = FindAnyObjectByType<BoardBuilder3D>();
            if (diceController == null) diceController = FindAnyObjectByType<DiceController3D>();
            if (cameraRig == null) cameraRig = FindAnyObjectByType<CameraRig3D>();
            if (vfxAudio == null) vfxAudio = FindAnyObjectByType<VfxAndAudioManager>();
        }

        private void Start()
        {
            if (boardBuilder != null) boardBuilder.BuildBoard();
            if (diceController != null) diceController.BuildDie(new Vector3(0f, 1.05f, 0f));
            if (bridge != null)
            {
                bridge.OnCommandReceived += HandleCommand;
                bridge.EmitReady();
            }
        }

        private void OnDestroy()
        {
            if (bridge != null) bridge.OnCommandReceived -= HandleCommand;
        }

        private void Update()
        {
            if (TryGetPointerDown(out Vector2 screenPos))
            {
                HandleTap(screenPos);
            }
        }

        public void HandleCommand(string type, string payloadJson)
        {
            switch (type)
            {
                case "INIT_MATCH":
                    ApplyInitMatch(JsonUtility.FromJson<InitMatchPayload>(payloadJson));
                    break;
                case "SET_TURN":
                    ApplySetTurn(JsonUtility.FromJson<SetTurnPayload>(payloadJson));
                    break;
                case "PLAY_DICE_ROLL":
                    ApplyDiceRoll(JsonUtility.FromJson<PlayDiceRollPayload>(payloadJson));
                    break;
                case "PLAY_TOKEN_MOVE":
                    ApplyTokenMove(JsonUtility.FromJson<PlayTokenMovePayload>(payloadJson));
                    break;
                case "SHOW_MATCH_RESULT":
                    ApplyMatchResult(JsonUtility.FromJson<ShowMatchResultPayload>(payloadJson));
                    break;
                case "SET_AUDIO":
                    var audio = JsonUtility.FromJson<SetAudioPayload>(payloadJson);
                    if (vfxAudio != null) vfxAudio.SfxEnabled = audio.sfx_enabled;
                    _hapticsEnabled = audio.haptics_enabled;
                    break;
                case "SET_PAUSED":
                    var pause = JsonUtility.FromJson<SetPausedPayload>(payloadJson);
                    Time.timeScale = pause.paused ? 0f : 1f;
                    break;
                case "TEARDOWN_MATCH":
                    ClearTokens();
                    if (cameraRig != null) cameraRig.ResetCamera();
                    break;
            }
        }

        private void ApplyInitMatch(InitMatchPayload p)
        {
            if (p == null || p.snapshot == null) return;
            _mySeat = p.my_seat;
            _lastRolledValue = p.snapshot.pending_dice;
            _hapticsEnabled = p.haptics_enabled;
            if (vfxAudio != null) vfxAudio.SfxEnabled = p.sfx_enabled;
            if (cameraRig != null) cameraRig.ResetCamera();

            ClearTokens();
            _tokenRoot = new GameObject("TokensRoot");

            if (p.snapshot.players != null)
            {
                foreach (var player in p.snapshot.players)
                {
                    if (player.tokens == null) continue;
                    for (int t = 0; t < player.tokens.Length; t++)
                    {
                        var go = new GameObject();
                        go.transform.SetParent(_tokenRoot.transform, false);
                        var tv = go.AddComponent<TokenView3D>();
                        tv.Initialize(player.seat, t);
                        string key = TokenKey(player.seat, t);
                        _tokens[key] = tv;
                        _tokenProgress[key] = player.tokens[t];
                        tv.SnapToProgress(player.tokens[t], StackOffset(t));
                    }
                }
            }

            ApplySetTurn(new SetTurnPayload
            {
                seat = p.snapshot.current_seat,
                phase = p.snapshot.phase,
                legal_moves = p.snapshot.legal_moves,
            });
        }

        private void ApplySetTurn(SetTurnPayload p)
        {
            if (p == null) return;
            _currentSeat = p.seat;
            _phase = p.phase ?? "awaiting_roll";
            if (_phase == "awaiting_roll") _lastRolledValue = 0;

            if (boardBuilder != null) boardBuilder.SetActiveTurnSeat(_currentSeat);
            bool myRoll = _currentSeat == _mySeat && _phase == "awaiting_roll";
            if (diceController != null) diceController.SetClickable(myRoll);

            foreach (var tv in _tokens.Values) tv.SetLegal(false);
            if (_currentSeat == _mySeat && _phase == "awaiting_move" && p.legal_moves != null)
            {
                foreach (int tokId in p.legal_moves)
                {
                    if (_tokens.TryGetValue(TokenKey(_mySeat, tokId), out var tv))
                    {
                        tv.SetLegal(true);
                    }
                }
            }
        }

        private void ApplyDiceRoll(PlayDiceRollPayload p)
        {
            if (p == null || diceController == null) return;
            _lastRolledValue = p.value;
            diceController.SetClickable(false);
            if (vfxAudio != null) vfxAudio.PlayDice();
            if (_hapticsEnabled && bridge != null) bridge.EmitHaptic("light");

            diceController.RollTo(p.value, () =>
            {
                // Unique fiery golden burst & shockwave whenever ANY player rolls a SIX (6)!
                if (p.value == 6)
                {
                    if (vfxAudio != null) vfxAudio.PlaySixRollBurst(diceController.transform.position);
                    if (cameraRig != null) cameraRig.TriggerShake(0.24f, 0.22f);
                    if (_hapticsEnabled && bridge != null) bridge.EmitHaptic("medium");
                }

                if (!p.auto_skip && p.seat == _mySeat && p.legal_moves != null)
                {
                    foreach (int tokId in p.legal_moves)
                    {
                        if (_tokens.TryGetValue(TokenKey(_mySeat, tokId), out var tv))
                        {
                            tv.SetLegal(true);
                        }
                    }
                }
                if (bridge != null) bridge.EmitAnimComplete("dice_roll");
            });
        }

        private void ApplyTokenMove(PlayTokenMovePayload p)
        {
            if (p == null) return;
            foreach (var tv in _tokens.Values) tv.SetLegal(false);

            string key = TokenKey(p.seat, p.token_id);
            if (!_tokens.TryGetValue(key, out var mover)) return;

            bool fireBoost = _lastRolledValue == 6;
            _lastRolledValue = 0;
            if (diceController != null) diceController.ClearSixAura();

            _tokenProgress[key] = p.to_progress;
            var path = LudoBoardLayout.BuildMovePath(p.seat, p.token_id, p.from_progress, p.to_progress);

            if (!fireBoost && vfxAudio != null) vfxAudio.PlayHop();
            if (fireBoost && cameraRig != null) cameraRig.TriggerShake(0.14f, 0.16f);

            mover.AnimatePath(path, fireBoost, vfxAudio, () =>
            {
                Vector3 endPos = LudoBoardLayout.TokenToWorld(p.seat, p.token_id, p.to_progress);

                if (p.captured != null && p.captured.Length > 0)
                {
                    if (vfxAudio != null) vfxAudio.PlayCapture(endPos);
                    if (cameraRig != null) cameraRig.TriggerShake(0.36f, 0.28f);
                    if (_hapticsEnabled && bridge != null) bridge.EmitHaptic("heavy");

                    foreach (var cap in p.captured)
                    {
                        string capKey = TokenKey(cap.seat, cap.token_id);
                        _tokenProgress[capKey] = -1;
                        if (_tokens.TryGetValue(capKey, out var victim))
                        {
                            victim.AnimateCaptureBackToBase(null);
                        }
                    }
                }

                if (p.reached_home)
                {
                    mover.AnimateHomePop();
                    if (vfxAudio != null) vfxAudio.PlayHome(endPos);
                    if (_hapticsEnabled && bridge != null) bridge.EmitHaptic("success");
                }

                if (bridge != null) bridge.EmitAnimComplete("token_move");
            });
        }

        private void ApplyMatchResult(ShowMatchResultPayload p)
        {
            if (vfxAudio != null) vfxAudio.PlayVictoryConfetti();
            if (cameraRig != null) cameraRig.StartVictoryOrbit();
            if (_hapticsEnabled && bridge != null) bridge.EmitHaptic("success");
            if (bridge != null) bridge.EmitAnimComplete("match_result");
        }

        private void HandleTap(Vector2 screenPos)
        {
            var cam = Camera.main;
            if (cam == null) return;
            Ray ray = cam.ScreenPointToRay(screenPos);
            if (!Physics.Raycast(ray, out RaycastHit hit, 100f)) return;

            var die = hit.collider.GetComponentInParent<DiceController3D>();
            if (die != null && die.IsClickable)
            {
                if (bridge != null) bridge.EmitTapRollDice();
                return;
            }

            var tok = hit.collider.GetComponentInParent<TokenView3D>();
            if (tok != null && tok.IsLegal && tok.Seat == _mySeat)
            {
                if (bridge != null) bridge.EmitTapToken(tok.TokenId);
            }
        }

        private void ClearTokens()
        {
            _tokens.Clear();
            _tokenProgress.Clear();
            if (_tokenRoot != null)
            {
                Destroy(_tokenRoot);
                _tokenRoot = null;
            }
        }

        private static string TokenKey(int seat, int tokenId) => $"{seat}_{tokenId}";

        private static Vector3 StackOffset(int tokenId)
        {
            return tokenId switch
            {
                0 => new Vector3(-0.08f, 0f, -0.08f),
                1 => new Vector3(0.08f, 0f, -0.08f),
                2 => new Vector3(-0.08f, 0f, 0.08f),
                _ => new Vector3(0.08f, 0f, 0.08f),
            };
        }

        private static bool TryGetPointerDown(out Vector2 screenPos)
        {
#if ENABLE_INPUT_SYSTEM
            if (Touchscreen.current != null && Touchscreen.current.primaryTouch.press.wasPressedThisFrame)
            {
                screenPos = Touchscreen.current.primaryTouch.position.ReadValue();
                return true;
            }
            if (Mouse.current != null && Mouse.current.leftButton.wasPressedThisFrame)
            {
                screenPos = Mouse.current.position.ReadValue();
                return true;
            }
            screenPos = Vector2.zero;
            return false;
#else
            if (Input.GetMouseButtonDown(0))
            {
                screenPos = Input.mousePosition;
                return true;
            }
            screenPos = Vector2.zero;
            return false;
#endif
        }
    }
}
