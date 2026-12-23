#if UNITY_EDITOR
using System.IO;
using MobileLudo.Core;
using MobileLudo.Gameplay;
using MobileLudo.Visuals;
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;
using UnityEngine.Rendering;
using UnityEngine.Rendering.Universal;

namespace MobileLudo.Editor
{
    /// <summary>
    /// One-click scene generator: Tools -> Ludo -> Build 3D Scene.
    /// Tuned for museum-grade URP lighting: zero table glare, crisp MSAA/SMAA anti-aliasing,
    /// restrained emissive Bloom, ACES Tonemapping, and Vignette.
    /// </summary>
    public static class LudoSceneBuilder
    {
        [MenuItem("Tools/Ludo/Build 3D Scene")]
        public static void BuildScene()
        {
            QualitySettings.antiAliasing = 4;
            QualitySettings.shadows = UnityEngine.ShadowQuality.All;
            QualitySettings.shadowResolution = UnityEngine.ShadowResolution.High;
            QualitySettings.shadowDistance = 42f;
            var scene = EditorSceneManager.NewScene(NewSceneSetup.EmptyScene, NewSceneMode.Single);

            // Studio Camera with Post-Processing & Smooth Anti-Aliasing
            var camGo = new GameObject("Main Camera");
            camGo.tag = "MainCamera";
            var cam = camGo.AddComponent<Camera>();
            cam.clearFlags = CameraClearFlags.SolidColor;
            cam.backgroundColor = new Color(0.025f, 0.040f, 0.075f);
            cam.fieldOfView = 40f;
            cam.nearClipPlane = 0.3f;
            cam.farClipPlane = 120f;
            cam.allowMSAA = true;
            var camData = camGo.AddComponent<UniversalAdditionalCameraData>();
            camData.renderPostProcessing = true;
            camData.antialiasing = AntialiasingMode.SubpixelMorphologicalAntiAliasing;
            camData.antialiasingQuality = AntialiasingQuality.High;
            camGo.AddComponent<AudioListener>();
            camGo.AddComponent<CameraRig3D>();

            // Warm Key Directional Light (crisp soft shadows)
            var keyLightGo = new GameObject("Key Directional Light");
            var keyLight = keyLightGo.AddComponent<Light>();
            keyLight.type = LightType.Directional;
            keyLight.color = new Color(1.0f, 0.94f, 0.85f);
            keyLight.intensity = 1.45f;
            keyLight.shadows = LightShadows.Soft;
            keyLightGo.transform.rotation = Quaternion.Euler(54f, -34f, 0f);

            // Subtle Rear Rim Light (angled so it NEVER creates a bright glare blob on the table!)
            var fillLightGo = new GameObject("Rim Fill Light");
            var fillLight = fillLightGo.AddComponent<Light>();
            fillLight.type = LightType.Directional;
            fillLight.color = new Color(0.62f, 0.78f, 1.0f);
            fillLight.intensity = 0.42f;
            fillLight.shadows = LightShadows.None;
            fillLightGo.transform.rotation = Quaternion.Euler(18f, 172f, 0f);

            // Warm Jewel Center Altar Light (gentle warmth over the dice & center wedges)
            var altarLightGo = new GameObject("Center Altar Glow Light");
            altarLightGo.transform.position = new Vector3(0f, 3.8f, 0f);
            var altarLight = altarLightGo.AddComponent<Light>();
            altarLight.type = LightType.Point;
            altarLight.color = new Color(1.0f, 0.83f, 0.48f);
            altarLight.intensity = 5.2f;
            altarLight.range = 10.5f;

            // Restrained Luxury Post-Processing (ONLY true emissive gold/fire/halos bloom!)
            var profile = ScriptableObject.CreateInstance<VolumeProfile>();
            var bloom = profile.Add<Bloom>(true);
            bloom.threshold.overrideState = true;
            bloom.threshold.value = 1.24f;
            bloom.intensity.overrideState = true;
            bloom.intensity.value = 0.36f;
            bloom.scatter.overrideState = true;
            bloom.scatter.value = 0.62f;

            var tone = profile.Add<Tonemapping>(true);
            tone.mode.overrideState = true;
            tone.mode.value = TonemappingMode.ACES;

            var vignette = profile.Add<Vignette>(true);
            vignette.intensity.overrideState = true;
            vignette.intensity.value = 0.30f;
            vignette.smoothness.overrideState = true;
            vignette.smoothness.value = 0.52f;

            const string settingsDir = "Assets/_Project/Settings";
            if (!Directory.Exists(settingsDir)) Directory.CreateDirectory(settingsDir);
            const string profilePath = settingsDir + "/LudoVolumeProfile.asset";
            if (File.Exists(profilePath)) AssetDatabase.DeleteAsset(profilePath);
            AssetDatabase.CreateAsset(profile, profilePath);

            var volGo = new GameObject("Global PostProcess Volume");
            var vol = volGo.AddComponent<Volume>();
            vol.isGlobal = true;
            vol.sharedProfile = AssetDatabase.LoadAssetAtPath<VolumeProfile>(profilePath);

            // Core systems
            new GameObject("LudoBridge").AddComponent<LudoBridge>();
            new GameObject("BoardBuilder3D").AddComponent<BoardBuilder3D>();
            new GameObject("DiceController3D").AddComponent<DiceController3D>();
            new GameObject("VfxAndAudioManager").AddComponent<VfxAndAudioManager>();
            new GameObject("LudoGameDirector").AddComponent<LudoGameDirector>();
            new GameObject("MockEventDriver").AddComponent<MockEventDriver>();

            RenderSettings.ambientMode = AmbientMode.Flat;
            RenderSettings.ambientLight = new Color(0.24f, 0.27f, 0.35f);

            const string sceneDir = "Assets/_Project/Scenes";
            if (!Directory.Exists(sceneDir)) Directory.CreateDirectory(sceneDir);
            const string scenePath = sceneDir + "/LudoBoard3D.unity";
            EditorSceneManager.SaveScene(scene, scenePath);
            AssetDatabase.SaveAssets();
            AssetDatabase.Refresh();

            EditorBuildSettings.scenes = new[] { new EditorBuildSettingsScene(scenePath, true) };
            Debug.Log("[LudoSceneBuilder] Rebuilt museum-grade LudoBoard3D scene (beveled meshes, zero glare, SMAA/MSAA, Fire Boost VFX)!");
        }
    }
}
#endif
