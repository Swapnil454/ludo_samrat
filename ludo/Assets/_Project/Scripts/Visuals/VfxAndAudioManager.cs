using System.Collections;
using UnityEngine;

namespace MobileLudo.Visuals
{
    /// <summary>
    /// Signature AAA-style procedural VFX & synthesized SFX manager:
    /// - Unique SIX-ROLL Flame Burst + expanding golden shockwave + point light flash
    /// - Attachable live Fire Boost Trail for supercharged token launches after rolling 6
    /// - Fiery Capture Shockwave + ember explosion
    /// - Golden Pillar Light Beam on reaching HOME
    /// - Multi-color royal confetti finale
    /// </summary>
    public class VfxAndAudioManager : MonoBehaviour
    {
        public bool SfxEnabled { get; set; } = true;

        private AudioSource _audioSource;
        private AudioClip _hopClip;
        private AudioClip _diceClip;
        private AudioClip _sixFanfareClip;
        private AudioClip _fireBoostClip;
        private AudioClip _captureClip;
        private AudioClip _homeClip;
        private AudioClip _winClip;

        private void Awake()
        {
            _audioSource = gameObject.GetComponent<AudioSource>();
            if (_audioSource == null) _audioSource = gameObject.AddComponent<AudioSource>();
            _audioSource.playOnAwake = false;

            _hopClip = CreateToneClip("Hop", 520f, 700f, 0.08f, 0.16f);
            _diceClip = CreateToneClip("Dice", 260f, 440f, 0.15f, 0.16f);
            _sixFanfareClip = CreateChordClip("SixFanfare", new[] { 523.25f, 659.25f, 783.99f, 1046.5f }, 0.42f, 0.26f);
            _fireBoostClip = CreateWhooshClip("FireBoost", 0.45f, 0.30f);
            _captureClip = CreateToneClip("Capture", 260f, 65f, 0.30f, 0.34f);
            _homeClip = CreateChordClip("Home", new[] { 587.33f, 880f, 1174.66f }, 0.50f, 0.28f);
            _winClip = CreateChordClip("Win", new[] { 523.25f, 659.25f, 783.99f, 1046.5f, 1318.5f }, 0.90f, 0.30f);
        }

        public void PlayHop() => PlayClip(_hopClip);
        public void PlayDice() => PlayClip(_diceClip);

        /// <summary>Unique fiery golden celebration right when the die lands on SIX (6)!</summary>
        public void PlaySixRollBurst(Vector3 pos)
        {
            PlayClip(_sixFanfareClip);
            SpawnFireBurst(pos, 55, 8.2f);
            SpawnShockwaveRing(pos, new Color(1.0f, 0.65f, 0.12f), 6.2f, 0.52f);
            SpawnFlashLight(pos + Vector3.up * 0.9f, new Color(1.0f, 0.68f, 0.18f), 14f, 0.55f);
        }

        /// <summary>Creates a live blazing Fire Boost trail attached to a moving token after rolling a 6.</summary>
        public GameObject AttachFireBoostTrail(Transform target)
        {
            PlayClip(_fireBoostClip);

            var go = new GameObject("FireBoostTrail");
            go.transform.SetParent(target, false);
            go.transform.localPosition = new Vector3(0f, 0.22f, 0f);

            var ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.loop = true;
            main.simulationSpace = ParticleSystemSimulationSpace.World;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.20f, 0.42f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(0.4f, 1.8f);
            main.startSize = new ParticleSystem.MinMaxCurve(0.28f, 0.65f);
            main.maxParticles = 140;

            var colorOverLife = ps.colorOverLifetime;
            colorOverLife.enabled = true;
            var grad = new Gradient();
            grad.SetKeys(
                new[]
                {
                    new GradientColorKey(new Color(1.0f, 0.96f, 0.65f), 0f),
                    new GradientColorKey(new Color(1.0f, 0.48f, 0.08f), 0.35f),
                    new GradientColorKey(new Color(0.85f, 0.10f, 0.05f), 0.85f),
                    new GradientColorKey(new Color(0.25f, 0.05f, 0.02f), 1f),
                },
                new[]
                {
                    new GradientAlphaKey(0.95f, 0f),
                    new GradientAlphaKey(0.85f, 0.45f),
                    new GradientAlphaKey(0f, 1f),
                });
            colorOverLife.color = grad;

            var sizeOverLife = ps.sizeOverLifetime;
            sizeOverLife.enabled = true;
            sizeOverLife.size = new ParticleSystem.MinMaxCurve(1f, new AnimationCurve(
                new Keyframe(0f, 1f), new Keyframe(1f, 0.1f)));

            var emission = ps.emission;
            emission.rateOverTime = 85f;

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Sphere;
            shape.radius = 0.22f;

            var renderer = go.GetComponent<ParticleSystemRenderer>();
            renderer.material = MaterialFactory.CreateAdditiveGlow("FireTrailMat", new Color(1f, 0.72f, 0.25f, 1f));

            // Warm fiery point light riding along with the boosted token
            var light = go.AddComponent<Light>();
            light.type = LightType.Point;
            light.color = new Color(1f, 0.52f, 0.14f);
            light.intensity = 6.5f;
            light.range = 4.5f;

            ps.Play();
            return go;
        }

        public void ReleaseFireBoostTrail(GameObject trail)
        {
            if (trail == null) return;
            var ps = trail.GetComponent<ParticleSystem>();
            if (ps != null) ps.Stop(true, ParticleSystemStopBehavior.StopEmitting);
            var light = trail.GetComponent<Light>();
            if (light != null) Destroy(light);
            Destroy(trail, 0.65f);
        }

        public void PlayBoostImpact(Vector3 pos)
        {
            SpawnFireBurst(pos, 26, 5.2f);
            SpawnShockwaveRing(pos, new Color(1f, 0.55f, 0.10f), 3.4f, 0.36f);
        }

        public void PlayCapture(Vector3 pos)
        {
            PlayClip(_captureClip);
            SpawnFireBurst(pos, 48, 8.8f);
            SpawnShockwaveRing(pos, new Color(1f, 0.25f, 0.16f), 5.0f, 0.48f);
            SpawnFlashLight(pos + Vector3.up * 0.8f, new Color(1f, 0.32f, 0.12f), 14f, 0.45f);
        }

        public void PlayHome(Vector3 pos)
        {
            PlayClip(_homeClip);
            SpawnFireBurst(pos, 52, 8.5f);
            SpawnShockwaveRing(pos, new Color(1f, 0.84f, 0.25f), 5.5f, 0.55f);
            StartCoroutine(HomeLightBeamRoutine(pos));
        }

        public void PlayVictoryConfetti()
        {
            PlayClip(_winClip);
            Color[] colors =
            {
                new Color(1f, 0.82f, 0.20f),
                new Color(0.95f, 0.22f, 0.28f),
                new Color(0.18f, 0.82f, 0.52f),
                new Color(0.24f, 0.58f, 1.0f),
            };
            for (int i = 0; i < 4; i++)
            {
                Vector3 origin = new Vector3((i - 1.5f) * 2.8f, 2.8f, (i % 2 == 0 ? -1.5f : 1.5f));
                SpawnColorBurst(origin, colors[i], 48, 10.5f);
            }
            SpawnShockwaveRing(Vector3.up * 0.45f, new Color(1f, 0.82f, 0.25f), 12f, 0.9f);
        }

        private void PlayClip(AudioClip clip)
        {
            if (SfxEnabled && _audioSource != null && clip != null)
            {
                _audioSource.PlayOneShot(clip);
            }
        }

        private void SpawnFireBurst(Vector3 pos, int count, float speed)
        {
            var go = new GameObject("FireBurstVfx");
            go.transform.position = pos + Vector3.up * 0.35f;

            var ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.duration = 0.6f;
            main.loop = false;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.32f, 0.72f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(speed * 0.4f, speed);
            main.startSize = new ParticleSystem.MinMaxCurve(0.25f, 0.58f);
            main.gravityModifier = 0.5f;
            main.stopAction = ParticleSystemStopAction.Destroy;

            var colLife = ps.colorOverLifetime;
            colLife.enabled = true;
            var grad = new Gradient();
            grad.SetKeys(
                new[]
                {
                    new GradientColorKey(new Color(1f, 0.98f, 0.72f), 0f),
                    new GradientColorKey(new Color(1f, 0.50f, 0.08f), 0.40f),
                    new GradientColorKey(new Color(0.90f, 0.12f, 0.05f), 1f),
                },
                new[]
                {
                    new GradientAlphaKey(1f, 0f),
                    new GradientAlphaKey(0f, 1f),
                });
            colLife.color = grad;

            var em = ps.emission;
            em.rateOverTime = 0f;
            em.SetBursts(new[] { new ParticleSystem.Burst(0f, (short)count) });

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Sphere;
            shape.radius = 0.30f;

            go.GetComponent<ParticleSystemRenderer>().material =
                MaterialFactory.CreateAdditiveGlow("FireBurstMat", new Color(1f, 0.72f, 0.25f, 1f));
            ps.Play();
        }

        private void SpawnColorBurst(Vector3 pos, Color color, int count, float speed)
        {
            var go = new GameObject("ConfettiBurst");
            go.transform.position = pos;
            var ps = go.AddComponent<ParticleSystem>();
            var main = ps.main;
            main.duration = 0.8f;
            main.loop = false;
            main.startLifetime = new ParticleSystem.MinMaxCurve(0.9f, 1.8f);
            main.startSpeed = new ParticleSystem.MinMaxCurve(speed * 0.45f, speed);
            main.startSize = new ParticleSystem.MinMaxCurve(0.18f, 0.34f);
            main.startColor = color;
            main.gravityModifier = 1.4f;
            main.stopAction = ParticleSystemStopAction.Destroy;

            var em = ps.emission;
            em.rateOverTime = 0f;
            em.SetBursts(new[] { new ParticleSystem.Burst(0f, (short)count) });

            var shape = ps.shape;
            shape.shapeType = ParticleSystemShapeType.Cone;
            shape.angle = 32f;
            shape.radius = 0.35f;

            go.GetComponent<ParticleSystemRenderer>().material =
                MaterialFactory.CreatePBR("ConfettiMat", color, 0.9f, 0.2f, color * 1.4f);
            ps.Play();
        }

        private void SpawnShockwaveRing(Vector3 pos, Color color, float maxScale, float duration)
        {
            StartCoroutine(ShockwaveRoutine(pos + Vector3.up * 0.38f, color, maxScale, duration));
        }

        private IEnumerator ShockwaveRoutine(Vector3 pos, Color color, float maxScale, float duration)
        {
            var ring = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            ring.name = "ShockwaveRing";
            ring.transform.position = pos;
            Destroy(ring.GetComponent<Collider>());

            var mat = MaterialFactory.CreateAdditiveGlow("ShockwaveMat", color);
            ring.GetComponent<Renderer>().sharedMaterial = mat;

            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float ease = 1f - Mathf.Pow(1f - t, 3f);
                float s = Mathf.Lerp(0.5f, maxScale, ease);
                ring.transform.localScale = new Vector3(s, 0.025f, s);
                Color c = color;
                c.a = Mathf.Lerp(0.9f, 0f, t);
                if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", c);
                if (mat.HasProperty("_Color")) mat.SetColor("_Color", c);
                yield return null;
            }
            Destroy(ring);
            Destroy(mat);
        }

        private void SpawnFlashLight(Vector3 pos, Color color, float peakIntensity, float duration)
        {
            StartCoroutine(FlashLightRoutine(pos, color, peakIntensity, duration));
        }

        private IEnumerator FlashLightRoutine(Vector3 pos, Color color, float peakIntensity, float duration)
        {
            var go = new GameObject("FlashLight");
            go.transform.position = pos;
            var light = go.AddComponent<Light>();
            light.type = LightType.Point;
            light.color = color;
            light.range = 10f;

            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                light.intensity = Mathf.Lerp(peakIntensity, 0f, t * t);
                yield return null;
            }
            Destroy(go);
        }

        private IEnumerator HomeLightBeamRoutine(Vector3 pos)
        {
            var beam = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            beam.name = "HomeLightPillar";
            beam.transform.position = pos + Vector3.up * 5.0f;
            Destroy(beam.GetComponent<Collider>());

            var mat = MaterialFactory.CreateAdditiveGlow("HomeBeamMat", new Color(1f, 0.85f, 0.25f, 0.85f));
            beam.GetComponent<Renderer>().sharedMaterial = mat;

            const float duration = 0.85f;
            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float t = Mathf.Clamp01(elapsed / duration);
                float width = Mathf.Lerp(0.95f, 0.05f, t);
                beam.transform.localScale = new Vector3(width, 5.5f, width);
                yield return null;
            }
            Destroy(beam);
            Destroy(mat);
        }

        private static AudioClip CreateToneClip(string name, float startHz, float endHz, float durationSec, float volume)
        {
            const int sr = 22050;
            int n = Mathf.Max(1, Mathf.CeilToInt(sr * durationSec));
            var data = new float[n];
            float phase = 0f;
            for (int i = 0; i < n; i++)
            {
                float t = (float)i / n;
                phase += 2f * Mathf.PI * Mathf.Lerp(startHz, endHz, t) / sr;
                data[i] = Mathf.Sin(phase) * (1f - t) * Mathf.Min(1f, t * 18f) * volume;
            }
            var clip = AudioClip.Create(name, n, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateChordClip(string name, float[] freqs, float durationSec, float volume)
        {
            const int sr = 22050;
            int n = Mathf.Max(1, Mathf.CeilToInt(sr * durationSec));
            var data = new float[n];
            for (int i = 0; i < n; i++)
            {
                float t = (float)i / n;
                float env = Mathf.Pow(1f - t, 1.4f) * Mathf.Min(1f, t * 24f);
                float sum = 0f;
                for (int f = 0; f < freqs.Length; f++)
                {
                    float delay = f * 0.06f;
                    if (t < delay) continue;
                    sum += Mathf.Sin(2f * Mathf.PI * freqs[f] * (t - delay) * durationSec);
                }
                data[i] = (sum / freqs.Length) * env * volume;
            }
            var clip = AudioClip.Create(name, n, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip CreateWhooshClip(string name, float durationSec, float volume)
        {
            const int sr = 22050;
            int n = Mathf.Max(1, Mathf.CeilToInt(sr * durationSec));
            var data = new float[n];
            float smooth = 0f;
            float phase = 0f;
            for (int i = 0; i < n; i++)
            {
                float t = (float)i / n;
                float env = Mathf.Sin(t * Mathf.PI);
                float noise = Random.Range(-1f, 1f);
                smooth = Mathf.Lerp(smooth, noise, Mathf.Lerp(0.08f, 0.35f, env));
                phase += 2f * Mathf.PI * Mathf.Lerp(180f, 640f, t) / sr;
                data[i] = (smooth * 0.65f + Mathf.Sin(phase) * 0.35f) * env * volume;
            }
            var clip = AudioClip.Create(name, n, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }
    }
}
