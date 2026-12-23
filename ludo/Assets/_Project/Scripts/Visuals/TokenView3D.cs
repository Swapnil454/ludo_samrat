using System;
using System.Collections;
using System.Collections.Generic;
using MobileLudo.Core;
using UnityEngine;

namespace MobileLudo.Visuals
{
    /// <summary>
    /// Seamless lathe-turned royal 3D crown pawn (single smooth curved mesh + gold rim ring).
    /// Supports silky spring-eased hops, glowing legal halos, capture arcs, and blazing SIX FIRE BOOST trails!
    /// </summary>
    public class TokenView3D : MonoBehaviour
    {
        public int Seat { get; private set; }
        public int TokenId { get; private set; }
        public bool IsLegal { get; private set; }

        private GameObject _haloRing;
        private Material _haloMat;
        private Coroutine _activeAnim;
        private float _baseScale = 1.06f;
        private Vector3 _restOffset = Vector3.zero;
        private const float RestY = LudoBoardLayout.BoardSurfaceY + 0.14f;

        private static readonly Color[] RichSeatColors =
        {
            new Color(0.88f, 0.14f, 0.21f), // Royal Ruby
            new Color(0.08f, 0.66f, 0.40f), // Deep Emerald
            new Color(0.96f, 0.72f, 0.12f), // Imperial Gold
            new Color(0.14f, 0.44f, 0.94f), // Sapphire Blue
        };

        public void Initialize(int seat, int tokenId)
        {
            Seat = seat;
            TokenId = tokenId;
            name = $"Token_S{seat}_T{tokenId}";

            var color = RichSeatColors[Mathf.Clamp(seat, 0, 3)];
            var bodyMat = MaterialFactory.CreatePBR($"TokenBody_{seat}", color, 0.86f, 0.22f, color * 0.08f);
            var goldMat = MaterialFactory.CreatePBR("TokenGoldTrim", new Color(0.98f, 0.80f, 0.30f), 0.90f, 0.94f);

            // Single silky lathe-turned royal pawn body
            var body = new GameObject("PawnMesh");
            body.transform.SetParent(transform, false);
            body.AddComponent<MeshFilter>().sharedMesh = MeshFactory.RoyalPawnMesh;
            body.AddComponent<MeshRenderer>().sharedMaterial = bodyMat;

            // Delicate brushed-gold base rim ring for crisp board contrast
            var baseRing = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            baseRing.name = "GoldRimBase";
            baseRing.transform.SetParent(transform, false);
            baseRing.transform.localPosition = new Vector3(0f, 0.025f, 0f);
            baseRing.transform.localScale = new Vector3(0.76f, 0.028f, 0.76f);
            baseRing.GetComponent<Renderer>().sharedMaterial = goldMat;
            Destroy(baseRing.GetComponent<Collider>());

            // Soft grounded contact shadow ring under pawn
            var shMat = MaterialFactory.CreateAdditiveGlow("PawnShadow", new Color(0f, 0f, 0f, 0.42f));
            if (shMat.HasProperty("_SrcBlend")) shMat.SetInt("_SrcBlend", (int)UnityEngine.Rendering.BlendMode.SrcAlpha);
            if (shMat.HasProperty("_DstBlend")) shMat.SetInt("_DstBlend", (int)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
            var shDisc = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            shDisc.name = "ContactShadow";
            shDisc.transform.SetParent(transform, false);
            shDisc.transform.localPosition = new Vector3(0f, 0.008f, 0f);
            shDisc.transform.localScale = new Vector3(0.92f, 0.005f, 0.92f);
            shDisc.GetComponent<Renderer>().sharedMaterial = shMat;
            Destroy(shDisc.GetComponent<Collider>());

            // Delicate gold collar accent
            var collar = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            collar.name = "GoldCollar";
            collar.transform.SetParent(transform, false);
            collar.transform.localPosition = new Vector3(0f, 0.65f, 0f);
            collar.transform.localScale = new Vector3(0.52f, 0.024f, 0.52f);
            collar.GetComponent<Renderer>().sharedMaterial = goldMat;
            Destroy(collar.GetComponent<Collider>());

            // Smooth emissive halo ring for clickable legal moves
            _haloMat = MaterialFactory.CreatePBR($"Halo_{seat}", Color.white, 0.8f, 0f, new Color(1f, 0.85f, 0.34f) * 3.2f);
            _haloRing = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            _haloRing.name = "LegalHalo";
            _haloRing.transform.SetParent(transform, false);
            _haloRing.transform.localPosition = new Vector3(0f, 0.015f, 0f);
            _haloRing.transform.localScale = new Vector3(0.98f, 0.018f, 0.98f);
            _haloRing.GetComponent<Renderer>().sharedMaterial = _haloMat;
            Destroy(_haloRing.GetComponent<Collider>());
            _haloRing.SetActive(false);

            var col = gameObject.AddComponent<CapsuleCollider>();
            col.center = new Vector3(0f, 0.56f, 0f);
            col.radius = 0.46f;
            col.height = 1.26f;

            transform.localScale = Vector3.one * _baseScale;
        }

        private void Update()
        {
            if (IsLegal && _haloRing != null && _activeAnim == null)
            {
                float pulse = 1.0f + Mathf.Sin(Time.time * 6.5f) * 0.14f;
                _haloRing.transform.localScale = new Vector3(0.98f * pulse, 0.018f, 0.98f * pulse);
                float bob = (0.5f - 0.5f * Mathf.Cos(Time.time * 5.0f)) * 0.19f;
                var p = transform.position;
                transform.position = new Vector3(p.x, RestY + bob, p.z);
            }
        }

        public void SetLegal(bool legal)
        {
            IsLegal = legal;
            if (_haloRing != null) _haloRing.SetActive(legal);
            if (!legal && _activeAnim == null)
            {
                var p = transform.position;
                transform.position = new Vector3(p.x, RestY, p.z);
            }
        }

        public void SnapToProgress(int progress, Vector3 offset)
        {
            StopAnim();
            _restOffset = offset;
            transform.position = LudoBoardLayout.TokenToWorld(Seat, TokenId, progress, RestY) + offset;
            transform.localScale = Vector3.one * _baseScale;
            transform.rotation = Quaternion.identity;
        }

        public void AnimatePath(List<Vector3> worldWaypoints, bool fireBoost, VfxAndAudioManager vfx, Action onComplete)
        {
            StopAnim();
            _activeAnim = StartCoroutine(HopPathRoutine(worldWaypoints, fireBoost, vfx, onComplete));
        }

        public void AnimateCaptureBackToBase(Action onComplete)
        {
            StopAnim();
            Vector3 target = LudoBoardLayout.TokenToWorld(Seat, TokenId, -1, RestY);
            _activeAnim = StartCoroutine(CaptureArcRoutine(target, onComplete));
        }

        public void AnimateHomePop()
        {
            StartCoroutine(HomePopRoutine());
        }

        private IEnumerator HopPathRoutine(List<Vector3> waypoints, bool fireBoost, VfxAndAudioManager vfx, Action onComplete)
        {
            GameObject fireTrail = null;
            if (fireBoost && vfx != null)
            {
                fireTrail = vfx.AttachFireBoostTrail(transform);
            }

            float stepDuration = fireBoost ? 0.115f : 0.155f;
            float hopHeight = fireBoost ? 1.18f : 0.66f;

            foreach (var rawDest in waypoints)
            {
                Vector3 start = transform.position;
                Vector3 dest = new Vector3(rawDest.x, RestY, rawDest.z) + _restOffset;
                Vector3 dir = dest - start;
                dir.y = 0f;
                Quaternion leanTarget = dir.sqrMagnitude > 0.001f && fireBoost
                    ? Quaternion.LookRotation(dir.normalized) * Quaternion.Euler(20f, 0f, 0f)
                    : Quaternion.identity;

                float elapsed = 0f;
                while (elapsed < stepDuration)
                {
                    elapsed += Time.deltaTime;
                    float rawT = Mathf.Clamp01(elapsed / stepDuration);
                    // Silky smoothstep horizontal easing
                    float t = rawT * rawT * (3f - 2f * rawT);
                    Vector3 pos = Vector3.Lerp(start, dest, t);
                    pos.y += Mathf.Sin(rawT * Mathf.PI) * hopHeight;
                    transform.position = pos;
                    transform.rotation = Quaternion.Slerp(transform.rotation, leanTarget, t * 0.55f);

                    float stretch = 1f + Mathf.Sin(rawT * Mathf.PI) * (fireBoost ? 0.24f : 0.14f);
                    transform.localScale = new Vector3(_baseScale / Mathf.Sqrt(stretch), _baseScale * stretch, _baseScale / Mathf.Sqrt(stretch));
                    yield return null;
                }

                // Subtle cushioned landing squash
                transform.position = dest;
                transform.localScale = new Vector3(_baseScale * 1.07f, _baseScale * 0.90f, _baseScale * 1.07f);
                yield return null;
                transform.localScale = Vector3.one * _baseScale;
            }

            // Smooth upright settle
            float settleT = 0f;
            Quaternion rotStart = transform.rotation;
            while (settleT < 0.12f)
            {
                settleT += Time.deltaTime;
                transform.rotation = Quaternion.Slerp(rotStart, Quaternion.identity, settleT / 0.12f);
                yield return null;
            }
            transform.rotation = Quaternion.identity;

            if (fireTrail != null && vfx != null)
            {
                vfx.PlayBoostImpact(transform.position);
                vfx.ReleaseFireBoostTrail(fireTrail);
            }

            _activeAnim = null;
            onComplete?.Invoke();
        }

        private IEnumerator CaptureArcRoutine(Vector3 dest, Action onComplete)
        {
            Vector3 start = transform.position;
            const float duration = 0.52f;
            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float rawT = Mathf.Clamp01(elapsed / duration);
                float t = rawT * rawT * (3f - 2f * rawT);
                Vector3 pos = Vector3.Lerp(start, dest, t);
                pos.y += Mathf.Sin(rawT * Mathf.PI) * 3.8f;
                transform.position = pos;
                transform.Rotate(660f * Time.deltaTime, 420f * Time.deltaTime, 0f);
                yield return null;
            }
            transform.position = dest;
            transform.rotation = Quaternion.identity;
            _activeAnim = null;
            onComplete?.Invoke();
        }

        private IEnumerator HomePopRoutine()
        {
            const float duration = 0.45f;
            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float s = 1f + Mathf.Sin(t * Mathf.PI) * 0.50f;
                transform.localScale = Vector3.one * (_baseScale * s);
                yield return null;
            }
            transform.localScale = Vector3.one * _baseScale;
        }

        private void StopAnim()
        {
            if (_activeAnim != null)
            {
                StopCoroutine(_activeAnim);
                _activeAnim = null;
            }
        }
    }
}
