#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace MobileLudo.Editor
{
    /// <summary>
    /// Exports the Unity 3D Ludo module as a Gradle Android library directly into:
    ///   ../mobile/unity/builds/android/unityLibrary
    /// Menu: Tools -> Ludo -> Export Android UnityLibrary
    /// </summary>
    public static class LudoBuildExporter
    {
        private const string ScenePath = "Assets/_Project/Scenes/LudoBoard3D.unity";

        [MenuItem("Tools/Ludo/Export Android UnityLibrary")]
        public static void ExportAndroidLibrary()
        {
            if (!File.Exists(ScenePath))
            {
                LudoSceneBuilder.BuildScene();
            }

            string projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, ".."));
            string exportPath = Path.GetFullPath(Path.Combine(projectRoot, "..", "mobile", "unity", "builds", "android"));
            Directory.CreateDirectory(exportPath);

            // Configure Android Library export settings cleanly for React Native embedding
            EditorUserBuildSettings.SwitchActiveBuildTarget(BuildTargetGroup.Android, BuildTarget.Android);
            EditorUserBuildSettings.exportAsGoogleAndroidProject = true;
            EditorUserBuildSettings.androidBuildSubtarget = MobileTextureSubtarget.ASTC;

            PlayerSettings.SetScriptingBackend(UnityEditor.Build.NamedBuildTarget.Android, ScriptingImplementation.IL2CPP);
            PlayerSettings.Android.targetArchitectures = AndroidArchitecture.ARM64;
            PlayerSettings.Android.minSdkVersion = AndroidSdkVersions.AndroidApiLevel26;
            PlayerSettings.applicationIdentifier = "com.mobileludo.unitymodule";
            PlayerSettings.stripEngineCode = true;

            var buildOpts = new BuildPlayerOptions
            {
                scenes = new[] { ScenePath },
                locationPathName = exportPath,
                target = BuildTarget.Android,
                options = BuildOptions.AcceptExternalModificationsToPlayer,
            };

            BuildReport report = BuildPipeline.BuildPlayer(buildOpts);
            if (report.summary.result == BuildResult.Succeeded)
            {
                // Strip duplicate LAUNCHER intent-filter so React Native's MainActivity stays the only launcher.
                string manifestPath = Path.Combine(exportPath, "unityLibrary", "src", "main", "AndroidManifest.xml");
                if (File.Exists(manifestPath))
                {
                    string xml = File.ReadAllText(manifestPath);
                    xml = System.Text.RegularExpressions.Regex.Replace(
                        xml,
                        @"\s*<intent-filter>\s*<category android:name=""android\.intent\.category\.LAUNCHER""\s*/>\s*<action android:name=""android\.intent\.action\.MAIN""\s*/>\s*</intent-filter>",
                        "");
                    xml = xml.Replace("android:exported=\"true\"", "android:exported=\"false\"");
                    File.WriteAllText(manifestPath, xml);
                }

                Debug.Log($"[LudoBuildExporter] Exported Android unityLibrary successfully to: {exportPath}");
                EditorUtility.DisplayDialog(
                    "Export Complete",
                    $"Android UnityLibrary exported to:\n{exportPath}\n\nNext: run 'cd mobile && npm run android'!",
                    "OK");
            }
            else
            {
                Debug.LogError($"[LudoBuildExporter] Export failed: {report.summary.result}");
                EditorUtility.DisplayDialog(
                    "Export Failed",
                    $"Result: {report.summary.result}\nCheck Unity Console for details.",
                    "OK");
            }
        }
    }
}
#endif
