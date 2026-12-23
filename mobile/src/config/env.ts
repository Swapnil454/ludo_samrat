import { Platform } from 'react-native';

// Uses 127.0.0.1 with `adb reverse tcp:8080 tcp:8080` and `adb reverse tcp:8085 tcp:8085`
// so BOTH the real USB phone and Android emulator talk cleanly to the local Go backend.
const defaultHost = Platform.OS === 'android' ? '127.0.0.1' : 'localhost';

/**
 * Runtime endpoints for the Golang backend.
 * Replace these values with your LAN IP (for physical devices) or production HTTPS/WSS URLs.
 */
export const ENV = {
  API_BASE_URL: `http://${defaultHost}:8080`,
  WS_URL: `ws://${defaultHost}:8085/v1/ws`,
  APP_VERSION: '1.0.0',
  REQUEST_TIMEOUT_MS: 12000,
} as const;
