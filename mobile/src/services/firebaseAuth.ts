/**
 * Firebase Authentication SDK Adapter (Google Sign-In & Guest Account Linking)
 *
 * Prepared cleanly for `@react-native-firebase/auth` +
 * `@react-native-google-signin/google-signin` without crashing builds before
 * `google-services.json` and Firebase native packages are added.
 *
 * Integration checklist (when ready to activate real Google Login):
 *  1. npm i @react-native-firebase/app @react-native-firebase/auth @react-native-google-signin/google-signin
 *  2. Place `google-services.json` in `mobile/android/app/` (and `GoogleService-Info.plist` for iOS)
 *  3. Configure Web Client ID in `FIREBASE_WEB_CLIENT_ID`
 *  4. Rebuild Android (`npm run android`)
 *  5. Call `registerFirebaseAuthImpl(realImpl)` in `index.js` / `App.tsx`
 *  6. Send `idToken` to backend `POST /v1/auth/firebase` to mint Go JWT + link `firebase_uid`
 */

export interface FirebaseGoogleResult {
  firebaseUid: string;
  idToken: string;
  email: string | null;
  displayName: string | null;
  photoUrl: string | null;
  provider: 'google';
}

export interface FirebaseAuthImplementation {
  isConfigured(): boolean;
  signInWithGoogle(): Promise<FirebaseGoogleResult>;
  linkCurrentGuestWithGoogle(): Promise<FirebaseGoogleResult>;
  signOut(): Promise<void>;
}

const NOT_CONFIGURED_MSG =
  'Firebase Google Sign-In is ready in code. Add google-services.json & rebuild to enable live login.';

let registeredImpl: FirebaseAuthImplementation | null = null;

export function registerFirebaseAuthImpl(impl: FirebaseAuthImplementation): void {
  registeredImpl = impl;
}

export const firebaseAuthService = {
  isConfigured(): boolean {
    return Boolean(registeredImpl?.isConfigured());
  },

  async signInWithGoogle(): Promise<FirebaseGoogleResult> {
    if (!registeredImpl?.isConfigured()) {
      throw new Error(NOT_CONFIGURED_MSG);
    }
    return registeredImpl.signInWithGoogle();
  },

  async linkGuestWithGoogle(): Promise<FirebaseGoogleResult> {
    if (!registeredImpl?.isConfigured()) {
      throw new Error(NOT_CONFIGURED_MSG);
    }
    return registeredImpl.linkCurrentGuestWithGoogle();
  },

  async signOut(): Promise<void> {
    if (registeredImpl) {
      await registeredImpl.signOut();
    }
  },
};
