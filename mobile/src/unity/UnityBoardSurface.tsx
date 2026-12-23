import React, { useEffect, useMemo, useRef } from 'react';
import { AppState, Platform, StyleSheet, UIManager, View } from 'react-native';
import {
  parseUnityEvent,
  UNITY_BRIDGE_METHOD,
  UNITY_BRIDGE_OBJECT,
  UnityCommandQueue,
  type UnityToRNEnvelope,
} from './bridgeProtocol';
import { unityEventBus } from './unityEventBus';

interface UnityViewHandle {
  postMessage(gameObject: string, methodName: string, message: string): void;
  windowFocusChanged?(hasFocus?: boolean): void;
}

/**
 * Correctly detects @azesmway/react-native-unity Fabric/Paper native view component!
 * (Previously checked NativeModules which missed Fabric codegen component 'RNUnityView'.)
 */
export function isUnityViewRegistered(): boolean {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    return false;
  }
  try {
    if (typeof UIManager.getViewManagerConfig === 'function') {
      const cfg = UIManager.getViewManagerConfig('RNUnityView');
      if (cfg != null) {
        return true;
      }
    }
    return false;
  } catch {
    return false;
  }
}

function loadUnityViewComponent(): React.ComponentType<any> | null {
  if (!isUnityViewRegistered()) {
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('@azesmway/react-native-unity');
    return mod?.default ?? null;
  } catch {
    return null;
  }
}

interface UnityBoardSurfaceProps {
  onReady?: () => void;
  onTapRollDice: () => void;
  onTapToken: (tokenId: number) => void;
  onAnimComplete?: (anim: string) => void;
  initPayload: Record<string, unknown> | null;
  initKey: string;
  sfxEnabled?: boolean;
}

/**
 * Shared full-screen embedded Unity 3D surface used by BOTH Online Multiplayer
 * AND Offline (Vs Computer + Pass & Play) matches!
 */
export function UnityBoardSurface({
  onReady,
  onTapRollDice,
  onTapToken,
  onAnimComplete,
  initPayload,
  initKey,
  sfxEnabled = true,
}: UnityBoardSurfaceProps) {
  const UnityComp = useMemo(() => loadUnityViewComponent(), []);
  const unityRef = useRef<UnityViewHandle | null>(null);
  const queueRef = useRef<UnityCommandQueue | null>(null);
  const initSentRef = useRef<string | null>(null);

  useEffect(() => {
    queueRef.current = new UnityCommandQueue(json => {
      unityRef.current?.postMessage(UNITY_BRIDGE_OBJECT, UNITY_BRIDGE_METHOD, json);
    });
    const focusTimer = setTimeout(() => {
      unityRef.current?.windowFocusChanged?.(true);
    }, 400);
    return () => {
      clearTimeout(focusTimer);
      queueRef.current?.send('TEARDOWN_MATCH', {});
      queueRef.current?.reset();
      initSentRef.current = null;
    };
  }, []);

  useEffect(() => {
    return unityEventBus.subscribe(item => {
      queueRef.current?.send(item.type, item.payload);
    });
  }, []);

  useEffect(() => {
    if (!initPayload || !queueRef.current || initSentRef.current === initKey) {
      return;
    }
    initSentRef.current = initKey;
    queueRef.current.send('INIT_MATCH', initPayload);
  }, [initPayload, initKey]);

  useEffect(() => {
    queueRef.current?.send('SET_AUDIO', { sfx_enabled: sfxEnabled, haptics_enabled: true });
  }, [sfxEnabled]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', state => {
      const active = state === 'active';
      queueRef.current?.send('SET_PAUSED', { paused: !active });
      if (active) {
        unityRef.current?.windowFocusChanged?.(true);
      }
    });
    return () => sub.remove();
  }, []);

  if (!UnityComp) {
    return null;
  }

  const handleMessage = (e: { nativeEvent?: { message?: string } }) => {
    const evt: UnityToRNEnvelope<any> | null = parseUnityEvent(e?.nativeEvent?.message ?? '');
    if (!evt) {
      return;
    }
    switch (evt.type) {
      case 'UNITY_READY':
        queueRef.current?.markReady();
        onReady?.();
        break;
      case 'TAP_ROLL_DICE':
        onTapRollDice();
        break;
      case 'TAP_TOKEN':
        if (typeof evt.payload?.token_id === 'number') {
          onTapToken(evt.payload.token_id);
        }
        break;
      case 'ANIMATION_COMPLETE':
        if (typeof evt.payload?.anim === 'string') {
          onAnimComplete?.(evt.payload.anim);
        }
        break;
      case 'UNITY_ERROR':
        console.warn('[UnityBridge Error]', evt.payload);
        break;
    }
  };

  return (
    <View style={styles.container}>
      <UnityComp
        ref={unityRef}
        style={styles.unity}
        androidKeepPlayerMounted
        fullScreen={false}
        onUnityMessage={handleMessage}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  unity: { flex: 1 },
});
