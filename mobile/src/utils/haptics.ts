import { PermissionsAndroid, Platform, Vibration } from 'react-native';

const VIBRATE_PERMISSION = 'android.permission.VIBRATE' as any;

let cachedAndroidGrant: boolean | null = null;
let pendingCheck: Promise<boolean> | null = null;

async function ensureVibrateAllowed(): Promise<boolean> {
  if (Platform.OS !== 'android') {
    return true;
  }
  if (cachedAndroidGrant !== null) {
    return cachedAndroidGrant;
  }
  if (!pendingCheck) {
    pendingCheck = PermissionsAndroid.check(VIBRATE_PERMISSION)
      .then(granted => {
        cachedAndroidGrant = Boolean(granted);
        return cachedAndroidGrant;
      })
      .catch(() => {
        cachedAndroidGrant = false;
        return false;
      })
      .finally(() => {
        pendingCheck = null;
      });
  }
  return pendingCheck;
}

/**
 * Guaranteed crash-free haptic helper for React Native Android.
 *
 * Why `try { Vibration.vibrate() } catch {}` alone wasn't enough:
 * Android executes `Vibration.vibrate()` asynchronously on the native module thread,
 * so a missing `android.permission.VIBRATE` throws a native SecurityException RedBox
 * that bypasses JS try/catch. Checking `PermissionsAndroid.check` first ensures we
 * NEVER invoke native vibrate on an APK built before the permission was added, and
 * automatically enables real vibration once rebuilt.
 */
export function safeVibrate(durationMs = 18, enabled = true): void {
  if (!enabled) {
    return;
  }
  if (Platform.OS === 'android') {
    if (cachedAndroidGrant === true) {
      Vibration.vibrate(durationMs);
      return;
    }
    if (cachedAndroidGrant === false) {
      return;
    }
    ensureVibrateAllowed().then(granted => {
      if (granted) {
        Vibration.vibrate(durationMs);
      }
    });
    return;
  }
  try {
    Vibration.vibrate(durationMs);
  } catch {
    // Ignore unsupported platforms
  }
}
