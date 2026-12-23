# Hybrid React Native CLI + Unity 3D Setup Guide (Batch 6)

Our project is structured so **React Native owns Auth, REST, Wallet, Feature Flags, HUD overlays, and the WebSocket connection**, while **Unity 6.7 LTS (`ludo/`) renders the 3D board, pawns, Six Fire Boost VFX, and server-dictated dice**.

---

## Step 1 — Export Unity as an Android Library (1 click)
1. Open `D:\projects\mobile_Ludo\ludo` in Unity 6.7 LTS.
2. In the top menu bar click **`Tools → Ludo → Export Android UnityLibrary`**.
3. Unity exports the Gradle library directly into:
   ```text
   mobile/unity/builds/android/unityLibrary
   ```
   *(Configured for `ARM64` + `IL2CPP` + `ASTC` textures + stripped engine code.)*

## Step 2 — Gradle Linking (Already Pre-Wired Conditionally!)
`mobile/android/settings.gradle` and `mobile/android/build.gradle` automatically detect and include `:unityLibrary` **only when `mobile/unity/builds/android/unityLibrary` exists** — so your RN app keeps compiling safely even before exporting Unity.

## Step 3 — Run on a Real ARM64 Android Phone
> **Note:** IL2CPP `ARM64` exports run best on a **real Android device** connected via USB (`adb devices`).

1. Start the Go backend + Docker DBs:
   ```powershell
   .\backend\scripts\dev.ps1 infra-up
   .\backend\scripts\dev.ps1 api
   .\backend\scripts\dev.ps1 gameserver
   .\backend\scripts\dev.ps1 worker
   ```
2. Update `defaultHost` in `mobile/src/config/env.ts` to your PC's Wi-Fi IP (from `ipconfig`).
3. Build & install:
   ```powershell
   cd mobile
   npm run android
   ```

## Fallback Mode
If the native `UnityView` binary is not yet exported into your build, `UnityMatchView` automatically renders our playable **2D DebugBoardScreen** so gameplay testing is never blocked.
