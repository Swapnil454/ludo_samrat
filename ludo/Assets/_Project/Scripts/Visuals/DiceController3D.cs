using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace MobileLudo.Visuals
{
    /// <summary>
    /// Flagship Luxury Casino-Grade 3D Die:
    /// - High-subdivision smooth rounded pearl-ivory body
    /// - Flattened inlaid cabochon pips (gold bezel rings on the 6 face!)
    /// - Dynamic ground contact shadow disc that scales/fades with bounce height
    /// - Live golden sparkle ribbon trail during air tumbles
    /// - Emissive 6-face golden flare + persistent aura ring until token moves
    /// </summary>
    public class DiceController3D : MonoBehaviour
    {
        public bool IsClickable { get; private set; }

        private Coroutine _rollRoutine;
        private Vector3 _restPos;
        private Transform _dieVisual;
        private GameObject _readyRing;
        private GameObject _shadowDisc;
        private Material _shadowMat;
        private Material _sixPipMat;
        private readonly List<GameObject> _sixFlames = new List<GameObject>();
        private ParticleSystem _airTrail;

        private static Quaternion RotationForTopFace(int value)
        {
            return value switch
            {
                1 => Quaternion.identity,
                6 => Quaternion.Euler(180f, 0f, 0f),
                2 => Quaternion.Euler(-90f, 0f, 0f),
                5 => Quaternion.Euler(90f, 0f, 0f),
                3 => Quaternion.Euler(0f, 0f, 90f),
                4 => Quaternion.Euler(0f, 0f, -90f),
                _ => Quaternion.identity,
            };
        }

        public void BuildDie(Vector3 restPosition)
        {
            _restPos = restPosition;
            transform.position = restPosition;

            if (_dieVisual != null) Destroy(_dieVisual.gameObject);
            if (_readyRing != null) Destroy(_readyRing);
            if (_shadowDisc != null) Destroy(_shadowDisc);
            _sixFlames.Clear();

            _dieVisual = new GameObject("DieVisual").transform;
            _dieVisual.SetParent(transform, false);

            var bodyMat = MaterialFactory.CreatePBR("DicePearlIvory", new Color(0.99f, 0.96f, 0.90f), 0.90f, 0.06f);
            var pipMat = MaterialFactory.CreatePBR("DicePipObsidian", new Color(0.06f, 0.08f, 0.12f), 0.94f, 0.65f);
            var bezelMat = MaterialFactory.CreatePBR("DiceBezelGold", new Color(0.95f, 0.74f, 0.24f), 0.92f, 0.95f);
            _sixPipMat = MaterialFactory.CreatePBR("DicePipSixGold", new Color(1.0f, 0.76f, 0.18f), 0.95f, 0.94f, new Color(0.55f, 0.30f, 0.04f));
            var redPipMat = MaterialFactory.CreatePBR("DicePipRuby", new Color(0.90f, 0.14f, 0.20f), 0.94f, 0.24f, new Color(0.28f, 0.03f, 0.05f));

            // High-poly smooth rounded die mesh
            var body = new GameObject("PearlDieBody");
            body.transform.SetParent(_dieVisual, false);
            body.AddComponent<MeshFilter>().sharedMesh = MeshFactory.BeveledDieMesh;
            body.AddComponent<MeshRenderer>().sharedMaterial = bodyMat;

            // Grounded soft contact shadow disc sitting directly on the center velvet altar
            _shadowDisc = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            _shadowDisc.name = "DiceContactShadow";
            _shadowDisc.transform.position = new Vector3(_restPos.x, 0.455f, _restPos.z);
            _shadowDisc.transform.localScale = new Vector3(1.38f, 0.008f, 1.38f);
            _shadowMat = MaterialFactory.CreateAdditiveGlow("DiceShadowMat", new Color(0f, 0f, 0f, 0.55f));
            // Switch shadow material to standard alpha blending instead of additive so it darkens nicely
            if (_shadowMat.HasProperty("_SrcBlend")) _shadowMat.SetInt("_SrcBlend", (int)UnityEngine.Rendering.BlendMode.SrcAlpha);
            if (_shadowMat.HasProperty("_DstBlend")) _shadowMat.SetInt("_DstBlend", (int)UnityEngine.Rendering.BlendMode.OneMinusSrcAlpha);
            _shadowDisc.GetComponent<Renderer>().sharedMaterial = _shadowMat;
            Destroy(_shadowDisc.GetComponent<Collider>());

            // Subtle clickable golden halo under die when waiting for player's roll
            _readyRing = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            _readyRing.name = "DiceReadyRing";
            _readyRing.transform.SetParent(transform, false);
            _readyRing.transform.localPosition = new Vector3(0f, -0.58f, 0f);
            _readyRing.transform.localScale = new Vector3(1.88f, 0.02f, 1.88f);
            _readyRing.GetComponent<Renderer>().sharedMaterial =
                MaterialFactory.CreatePBR("DiceReadyGlow", new Color(1f, 0.80f, 0.25f), 0.85f, 0.2f, new Color(1f, 0.78f, 0.22f) * 2.8f);
            Destroy(_readyRing.GetComponent<Collider>());
            _readyRing.SetActive(false);

            // Live golden sparkle air-trail emitted while die tumbles
            var trailGo = new GameObject("DiceAirTrail");
            trailGo.transform.SetParent(transform, false);
            _airTrail = trailGo.AddComponent<ParticleSystem>();
            var tMain = _airTrail.main;
            tMain.loop = true;
            tMain.playOnAwake = false;
            tMain.simulationSpace = ParticleSystemSimulationSpace.World;
            tMain.startLifetime = new ParticleSystem.MinMaxCurve(0.22f, 0.42f);
            tMain.startSpeed = new ParticleSystem.MinMaxCurve(0.1f, 0.6f);
            tMain.startSize = new ParticleSystem.MinMaxCurve(0.10f, 0.24f);
            tMain.startColor = new Color(1f, 0.86f, 0.40f, 0.85f);
            var tEm = _airTrail.emission;
            tEm.rateOverTime = 0f;
            var tShape = _airTrail.shape;
            tShape.shapeType = ParticleSystemShapeType.Sphere;
            tShape.radius = 0.45f;
            trailGo.GetComponent<ParticleSystemRenderer>().material =
                MaterialFactory.CreateAdditiveGlow("DiceTrailGlow", new Color(1f, 0.80f, 0.28f, 1f));

            var col = gameObject.GetComponent<BoxCollider>();
            if (col == null) col = gameObject.AddComponent<BoxCollider>();
            col.size = Vector3.one * 1.62f;

            // Flattened inlaid cabochon pips on all 6 faces (opposite faces sum to 7)
            const float faceDist = 0.602f;
            AddInlaidPips(Vector3.up, Vector3.right, Vector3.forward, faceDist, 1, redPipMat, bezelMat);
            AddInlaidPips(Vector3.down, Vector3.right, Vector3.back, faceDist, 6, _sixPipMat, bezelMat);
            AddInlaidPips(Vector3.forward, Vector3.right, Vector3.down, faceDist, 2, pipMat, null);
            AddInlaidPips(Vector3.back, Vector3.right, Vector3.up, faceDist, 5, pipMat, null);
            AddInlaidPips(Vector3.right, Vector3.forward, Vector3.down, faceDist, 3, pipMat, null);
            AddInlaidPips(Vector3.left, Vector3.forward, Vector3.up, faceDist, 4, pipMat, null);
        }

        private void AddInlaidPips(Vector3 normal, Vector3 u, Vector3 v, float dist, int count, Material pipMat, Material bezelMat)
        {
            const float o = 0.295f;
            Vector2[] coords = count switch
            {
                1 => new[] { Vector2.zero },
                2 => new[] { new Vector2(-o, -o), new Vector2(o, o) },
                3 => new[] { new Vector2(-o, -o), Vector2.zero, new Vector2(o, o) },
                4 => new[] { new Vector2(-o, -o), new Vector2(o, -o), new Vector2(-o, o), new Vector2(o, o) },
                5 => new[] { new Vector2(-o, -o), new Vector2(o, -o), Vector2.zero, new Vector2(-o, o), new Vector2(o, o) },
                6 => new[] { new Vector2(-o, -o), new Vector2(o, -o), new Vector2(-o, 0), new Vector2(o, 0), new Vector2(-o, o), new Vector2(o, o) },
                _ => Array.Empty<Vector2>(),
            };

            Quaternion align = Quaternion.FromToRotation(Vector3.up, normal);
            float pipDia = count == 1 ? 0.25f : 0.19f;

            foreach (var c in coords)
            {
                Vector3 localPos = normal * dist + u * c.x + v * c.y;

                if (bezelMat != null)
                {
                    var bezel = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                    bezel.name = $"PipBezel_{count}";
                    bezel.transform.SetParent(_dieVisual, false);
                    bezel.transform.localPosition = localPos - normal * 0.008f;
                    bezel.transform.localRotation = align;
                    bezel.transform.localScale = new Vector3(pipDia * 1.24f, 0.018f, pipDia * 1.24f);
                    bezel.GetComponent<Renderer>().sharedMaterial = bezelMat;
                    Destroy(bezel.GetComponent<Collider>());
                }

                var pip = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                pip.name = $"Pip_{count}";
                pip.transform.SetParent(_dieVisual, false);
                pip.transform.localPosition = localPos;
                pip.transform.localRotation = align;
                pip.transform.localScale = new Vector3(pipDia, 0.022f, pipDia);
                pip.GetComponent<Renderer>().sharedMaterial = pipMat;
                Destroy(pip.GetComponent<Collider>());
            }
        }

        public void SetClickable(bool clickable)
        {
            IsClickable = clickable;
            if (_readyRing != null) _readyRing.SetActive(clickable);
            if (!clickable && _rollRoutine == null)
            {
                transform.position = _restPos;
                UpdateShadow(0f);
            }
        }

        public void ClearSixAura()
        {
            if (_sixPipMat != null && _sixPipMat.HasProperty("_EmissionColor"))
            {
                _sixPipMat.SetColor("_EmissionColor", new Color(0.55f, 0.30f, 0.04f));
            }
        }

        private void Update()
        {
            if (IsClickable && _rollRoutine == null)
            {
                float hover = (0.5f - 0.5f * Mathf.Cos(Time.time * 3.8f)) * 0.24f;
                transform.position = _restPos + Vector3.up * (0.28f + hover);
                UpdateShadow(0.28f + hover);
                if (_readyRing != null)
                {
                    float p = 1f + Mathf.Sin(Time.time * 5.2f) * 0.08f;
                    _readyRing.transform.localScale = new Vector3(1.88f * p, 0.02f, 1.88f * p);
                }
            }
        }

        private void UpdateShadow(float height)
        {
            if (_shadowDisc == null || _shadowMat == null) return;
            float factor = Mathf.Clamp01(1f - height / 4.2f);
            float scale = Mathf.Lerp(0.75f, 1.42f, factor);
            _shadowDisc.transform.position = new Vector3(transform.position.x, 0.455f, transform.position.z);
            _shadowDisc.transform.localScale = new Vector3(scale, 0.008f, scale);
            Color c = new Color(0f, 0f, 0f, Mathf.Lerp(0.14f, 0.56f, factor));
            if (_shadowMat.HasProperty("_BaseColor")) _shadowMat.SetColor("_BaseColor", c);
            if (_shadowMat.HasProperty("_Color")) _shadowMat.SetColor("_Color", c);
        }

        public void RollTo(int serverValue, Action onComplete)
        {
            ClearSixAura();
            if (_rollRoutine != null) StopCoroutine(_rollRoutine);
            _rollRoutine = StartCoroutine(RollRoutine(Mathf.Clamp(serverValue, 1, 6), onComplete));
        }

        private IEnumerator RollRoutine(int targetValue, Action onComplete)
        {
            Quaternion targetRot = RotationForTopFace(targetValue) * Quaternion.Euler(0f, UnityEngine.Random.Range(-8f, 8f), 0f);
            Vector3 spinAxis = new Vector3(UnityEngine.Random.Range(3.2f, 4.5f), UnityEngine.Random.Range(1.5f, 2.8f), UnityEngine.Random.Range(3.2f, 4.5f)) * 360f;
            const float duration = 0.94f;
            float elapsed = 0f;

            if (_airTrail != null)
            {
                var em = _airTrail.emission;
                em.rateOverTime = 65f;
                _airTrail.Play();
            }

            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);

                float bounce;
                if (t < 0.55f) bounce = Mathf.Sin((t / 0.55f) * Mathf.PI) * 3.5f;
                else if (t < 0.80f) bounce = Mathf.Sin(((t - 0.55f) / 0.25f) * Mathf.PI) * 1.05f;
                else bounce = Mathf.Sin(((t - 0.80f) / 0.20f) * Mathf.PI) * 0.26f;

                float wobble = Mathf.Pow(1f - t, 1.9f) * Mathf.Sin(t * 22f) * 0.42f;
                transform.position = _restPos + new Vector3(wobble, bounce, wobble * 0.55f);
                UpdateShadow(bounce);

                if (t < 0.58f)
                {
                    float speed = Mathf.Lerp(1f, 0.52f, t / 0.58f);
                    _dieVisual.Rotate(spinAxis * (Time.deltaTime * speed), Space.World);
                }
                else
                {
                    float s = (t - 0.58f) / 0.42f;
                    float rate = 1f - Mathf.Exp(-Time.deltaTime * Mathf.Lerp(9f, 24f, s));
                    _dieVisual.localRotation = Quaternion.Slerp(_dieVisual.localRotation, targetRot, rate);
                }

                yield return null;
            }

            if (_airTrail != null)
            {
                var em = _airTrail.emission;
                em.rateOverTime = 0f;
            }

            transform.position = _restPos;
            _dieVisual.localRotation = targetRot;
            UpdateShadow(0f);

            // Brief celebratory pop scale & golden pip flare on SIX (6)!
            if (targetValue == 6 && _sixPipMat != null && _sixPipMat.HasProperty("_EmissionColor"))
            {
                _sixPipMat.SetColor("_EmissionColor", new Color(1.0f, 0.72f, 0.14f) * 4.2f);
                float popT = 0f;
                while (popT < 0.24f)
                {
                    popT += Time.deltaTime;
                    float s = 1f + Mathf.Sin((popT / 0.24f) * Mathf.PI) * 0.18f;
                    _dieVisual.localScale = Vector3.one * s;
                    yield return null;
                }
                _dieVisual.localScale = Vector3.one;
            }

            _rollRoutine = null;
            onComplete?.Invoke();
        }
    }
}
