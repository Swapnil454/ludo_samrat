using System;
using System.Runtime.InteropServices;
using UnityEngine;

namespace MobileLudo.Core
{
    /// <summary>
    /// Bidirectional typed bridge between React Native (@azesmway/react-native-unity) and Unity.
    /// GameObject name MUST stay "LudoBridge" so RN can invoke:
    ///   unityRef.current.postMessage('LudoBridge', 'ReceiveMessage', jsonString)
    /// </summary>
    public class LudoBridge : MonoBehaviour
    {
        public event Action<string, string> OnCommandReceived;
        public event Action<string> OnOutboundDebugEvent;

#if UNITY_IOS && !UNITY_EDITOR
        [DllImport("__Internal")]
        private static extern void sendMessageToMobileApp(string message);
#endif

        public void EmitReady()
        {
            SendEvent("UNITY_READY", new UnityReadyEvent());
        }

        public void EmitTapRollDice()
        {
            SendEvent("TAP_ROLL_DICE", new EmptyPayload());
        }

        public void EmitTapToken(int tokenId)
        {
            SendEvent("TAP_TOKEN", new TapTokenEvent { token_id = tokenId });
        }

        public void EmitAnimComplete(string animName)
        {
            SendEvent("ANIMATION_COMPLETE", new AnimCompleteEvent { anim = animName });
        }

        public void EmitHaptic(string kind)
        {
            SendEvent("HAPTIC_EVENT", new HapticEvent { kind = kind });
        }

        public void EmitError(string code, string message, bool fatal = false)
        {
            SendEvent("UNITY_ERROR", new UnityErrorEvent { code = code, message = message, fatal = fatal });
        }

        /// <summary>Called natively from React Native via postMessage('LudoBridge', 'ReceiveMessage', json).</summary>
        public void ReceiveMessage(string json)
        {
            if (string.IsNullOrWhiteSpace(json))
            {
                return;
            }
            try
            {
                var header = JsonUtility.FromJson<BridgeRawEnvelope>(json);
                if (header == null || header.v != 1 || string.IsNullOrEmpty(header.type))
                {
                    EmitError("INVALID_ENVELOPE", "Unsupported bridge version or missing type");
                    return;
                }
                string payloadJson = ExtractPayloadJson(json);
                OnCommandReceived?.Invoke(header.type, payloadJson);
            }
            catch (Exception ex)
            {
                EmitError("PARSE_FAILED", ex.Message);
            }
        }

        private void SendEvent<T>(string type, T payload)
        {
            string payloadJson = JsonUtility.ToJson(payload);
            string envelope = $"{{\"v\":1,\"type\":\"{type}\",\"payload\":{payloadJson}}}";
            OnOutboundDebugEvent?.Invoke(envelope);

#if UNITY_EDITOR
            Debug.Log($"[LudoBridge -> RN] {envelope}");
#elif UNITY_ANDROID
            try
            {
                using var jc = new AndroidJavaClass("com.azesmwayreactnativeunity.ReactNativeUnityViewManager");
                jc.CallStatic("sendMessageToMobileApp", envelope);
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[LudoBridge Android] {ex.Message}");
            }
#elif UNITY_IOS
            try
            {
                sendMessageToMobileApp(envelope);
            }
            catch (Exception ex)
            {
                Debug.LogWarning($"[LudoBridge iOS] {ex.Message}");
            }
#endif
        }

        /// <summary>Extracts the raw JSON substring of the top-level "payload" object without external packages.</summary>
        private static string ExtractPayloadJson(string json)
        {
            int keyIdx = json.IndexOf("\"payload\"", StringComparison.Ordinal);
            if (keyIdx < 0)
            {
                return "{}";
            }
            int colonIdx = json.IndexOf(':', keyIdx + 9);
            if (colonIdx < 0)
            {
                return "{}";
            }
            int start = colonIdx + 1;
            while (start < json.Length && char.IsWhiteSpace(json[start]))
            {
                start++;
            }
            if (start >= json.Length || json[start] != '{')
            {
                return "{}";
            }
            int depth = 0;
            bool inStr = false;
            for (int i = start; i < json.Length; i++)
            {
                char ch = json[i];
                if (ch == '"' && (i == 0 || json[i - 1] != '\\'))
                {
                    inStr = !inStr;
                }
                if (inStr)
                {
                    continue;
                }
                if (ch == '{')
                {
                    depth++;
                }
                else if (ch == '}')
                {
                    depth--;
                    if (depth == 0)
                    {
                        return json.Substring(start, i - start + 1);
                    }
                }
            }
            return "{}";
        }

        [Serializable]
        private class EmptyPayload { }
    }
}
