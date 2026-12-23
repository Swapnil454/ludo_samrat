using System.Collections;
using MobileLudo.Core;
using UnityEngine;

namespace MobileLudo.Gameplay
{
    /// <summary>
    /// Standalone Editor demo driver that replays a full scripted 3D showcase sequence
    /// (base exit, hops, capture explosion, home pop, victory confetti!) using the exact
    /// same LudoBridge contract React Native will use in Batch 6.
    /// </summary>
    public class MockEventDriver : MonoBehaviour
    {
        [SerializeField] private bool playOnStart = true;
        [SerializeField] private LudoBridge bridge;

        private IEnumerator Start()
        {
            if (!playOnStart)
            {
                yield break;
            }
#if !UNITY_EDITOR
            // Never auto-run mock script in embedded mobile builds.
            yield break;
#endif
            if (bridge == null)
            {
                bridge = FindAnyObjectByType<LudoBridge>();
            }
            yield return new WaitForSeconds(0.5f);

            while (true)
            {
                // 1. Initialize 4-player match with royal tokens
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"INIT_MATCH\",\"payload\":{\"my_seat\":0,\"mode\":\"classic\",\"sfx_enabled\":true,\"haptics_enabled\":true,\"snapshot\":{\"match_id\":\"mock-1\",\"mode\":\"classic\",\"currency\":\"COIN\",\"entry_fee\":250,\"pot_total\":1000,\"current_seat\":0,\"phase\":\"awaiting_roll\",\"pending_dice\":0,\"legal_moves\":[],\"turn_deadline_ms\":0,\"server_seed_hash\":\"demo\",\"last_seq\":1,\"players\":[{\"seat\":0,\"user_id\":\"u0\",\"is_bot\":false,\"status\":\"active\",\"rank\":0,\"tokens\":[-1,-1,-1,-1]},{\"seat\":1,\"user_id\":\"u1\",\"is_bot\":true,\"status\":\"active\",\"rank\":0,\"tokens\":[1,-1,-1,-1]},{\"seat\":2,\"user_id\":\"u2\",\"is_bot\":true,\"status\":\"active\",\"rank\":0,\"tokens\":[12,-1,-1,-1]},{\"seat\":3,\"user_id\":\"u3\",\"is_bot\":true,\"status\":\"active\",\"rank\":0,\"tokens\":[50,-1,-1,-1]}]}}}");
                yield return new WaitForSeconds(1.1f);

                // 2. Seat 0 rolls 6 (flame burst!) and rockets out with FIRE BOOST TRAIL
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_DICE_ROLL\",\"payload\":{\"seat\":0,\"value\":6,\"legal_moves\":[0,1,2,3],\"auto_skip\":false,\"triple_six_penalty\":false}}");
                yield return new WaitForSeconds(1.6f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_TOKEN_MOVE\",\"payload\":{\"seat\":0,\"token_id\":0,\"from_progress\":-1,\"to_progress\":0,\"captured\":[],\"reached_home\":false,\"extra_turn\":true}}");
                yield return new WaitForSeconds(1.3f);

                // 3. Seat 0 rolls 5 and moves ahead
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_DICE_ROLL\",\"payload\":{\"seat\":0,\"value\":5,\"legal_moves\":[0],\"auto_skip\":false,\"triple_six_penalty\":false}}");
                yield return new WaitForSeconds(1.3f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_TOKEN_MOVE\",\"payload\":{\"seat\":0,\"token_id\":0,\"from_progress\":0,\"to_progress\":5,\"captured\":[],\"reached_home\":false,\"extra_turn\":false}}");
                yield return new WaitForSeconds(1.7f);

                // 4. Seat 1 rolls 4 and advances
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"SET_TURN\",\"payload\":{\"seat\":1,\"phase\":\"awaiting_roll\",\"legal_moves\":[]}}");
                yield return new WaitForSeconds(0.5f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_DICE_ROLL\",\"payload\":{\"seat\":1,\"value\":4,\"legal_moves\":[0],\"auto_skip\":false,\"triple_six_penalty\":false}}");
                yield return new WaitForSeconds(1.3f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_TOKEN_MOVE\",\"payload\":{\"seat\":1,\"token_id\":0,\"from_progress\":1,\"to_progress\":5,\"captured\":[],\"reached_home\":false,\"extra_turn\":false}}");
                yield return new WaitForSeconds(1.7f);

                // 5. Seat 0 rolls 6 -> FIRE BOOST LEAP + CAPTURE BLAST + SHAKE!
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"SET_TURN\",\"payload\":{\"seat\":0,\"phase\":\"awaiting_roll\",\"legal_moves\":[]}}");
                yield return new WaitForSeconds(0.5f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_DICE_ROLL\",\"payload\":{\"seat\":0,\"value\":6,\"legal_moves\":[0],\"auto_skip\":false,\"triple_six_penalty\":false}}");
                yield return new WaitForSeconds(1.6f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_TOKEN_MOVE\",\"payload\":{\"seat\":0,\"token_id\":0,\"from_progress\":5,\"to_progress\":18,\"captured\":[{\"seat\":1,\"token_id\":0,\"from_progress\":5}],\"reached_home\":false,\"extra_turn\":true}}");
                yield return new WaitForSeconds(2.8f);

                // 6. Seat 3 rolls 6 -> FIRE BOOST INTO HOME + GOLD PILLAR BEAM + VICTORY CONFETTI!
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"SET_TURN\",\"payload\":{\"seat\":3,\"phase\":\"awaiting_roll\",\"legal_moves\":[]}}");
                yield return new WaitForSeconds(0.5f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_DICE_ROLL\",\"payload\":{\"seat\":3,\"value\":6,\"legal_moves\":[0],\"auto_skip\":false,\"triple_six_penalty\":false}}");
                yield return new WaitForSeconds(1.6f);
                bridge.ReceiveMessage("{\"v\":1,\"type\":\"PLAY_TOKEN_MOVE\",\"payload\":{\"seat\":3,\"token_id\":0,\"from_progress\":50,\"to_progress\":56,\"captured\":[],\"reached_home\":true,\"extra_turn\":true}}");
                yield return new WaitForSeconds(2.0f);

                bridge.ReceiveMessage("{\"v\":1,\"type\":\"SHOW_MATCH_RESULT\",\"payload\":{\"currency\":\"COIN\",\"reason\":\"completed\",\"rankings\":[{\"seat\":3,\"user_id\":\"u3\",\"rank\":1,\"payout\":900}]}}");
                yield return new WaitForSeconds(5.0f);
            }
        }
    }
}
