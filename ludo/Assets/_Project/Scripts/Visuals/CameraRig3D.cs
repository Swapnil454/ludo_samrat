using System.Collections;
using UnityEngine;

namespace MobileLudo.Visuals
{
    /// <summary>
    /// Silky cinematic camera rig with subtle alive breathing sway, micro-shake on Six Fire Boosts
    /// & captures, and smooth eased victory orbit.
    /// </summary>
    public class CameraRig3D : MonoBehaviour
    {
        private Vector3 _basePos = new Vector3(0f, 18.6f, -15.2f);
        private Quaternion _baseRot = Quaternion.Euler(50.5f, 0f, 0f);
        private bool _celebrating;
        private float _orbitAngle;
        private Coroutine _shakeRoutine;
        private Vector3 _shakeOffset = Vector3.zero;

        private void Awake()
        {
            ApplyFramingForAspect();
            transform.position = _basePos;
            transform.rotation = _baseRot;
        }

        private void LateUpdate()
        {
            if (_celebrating)
            {
                _orbitAngle += Time.deltaTime * 16f;
                float rad = _orbitAngle * Mathf.Deg2Rad;
                const float radius = 15.6f;
                Vector3 desired = new Vector3(Mathf.Sin(rad) * radius, 13.6f, -Mathf.Cos(rad) * radius);
                transform.position = Vector3.Lerp(transform.position, desired, 1f - Mathf.Exp(-Time.deltaTime * 4.5f));
                Quaternion look = Quaternion.LookRotation((Vector3.up * 0.4f) - transform.position);
                transform.rotation = Quaternion.Slerp(transform.rotation, look, 1f - Mathf.Exp(-Time.deltaTime * 5.0f));
                return;
            }

            // Very subtle luxury breathing float so the scene feels alive
            float swayX = Mathf.Sin(Time.time * 0.55f) * 0.16f;
            float swayY = Mathf.Sin(Time.time * 0.42f) * 0.08f;
            transform.position = _basePos + new Vector3(swayX, swayY, 0f) + _shakeOffset;
            transform.rotation = _baseRot;
        }

        public void ApplyFramingForAspect()
        {
            var cam = GetComponent<Camera>();
            float aspect = cam != null && cam.aspect > 0.01f ? cam.aspect : (9f / 16f);
            float distScale = aspect < 0.78f ? Mathf.Clamp(0.92f / aspect, 1.0f, 1.62f) : 1.0f;
            _basePos = new Vector3(0f, 18.6f * distScale, -15.2f * distScale);
            _baseRot = Quaternion.Euler(50.5f, 0f, 0f);
        }

        public void ResetCamera()
        {
            _celebrating = false;
            _shakeOffset = Vector3.zero;
            ApplyFramingForAspect();
            transform.position = _basePos;
            transform.rotation = _baseRot;
        }

        public void TriggerShake(float intensity = 0.22f, float duration = 0.22f)
        {
            if (_shakeRoutine != null) StopCoroutine(_shakeRoutine);
            _shakeRoutine = StartCoroutine(ShakeRoutine(intensity, duration));
        }

        public void StartVictoryOrbit()
        {
            _celebrating = true;
            _orbitAngle = 0f;
        }

        private IEnumerator ShakeRoutine(float intensity, float duration)
        {
            float elapsed = 0f;
            while (elapsed < duration)
            {
                elapsed += Time.deltaTime;
                float falloff = Mathf.Pow(1f - Mathf.Clamp01(elapsed / duration), 2f);
                _shakeOffset = Random.insideUnitSphere * (intensity * falloff);
                yield return null;
            }
            _shakeOffset = Vector3.zero;
            _shakeRoutine = null;
        }
    }
}
