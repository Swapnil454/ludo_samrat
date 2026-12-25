import React, { useEffect, useState } from 'react';
import { BackHandler, Pressable, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { AppProvider, useApp } from './src/app/AppContext';
import { I18nProvider } from './src/i18n/I18nContext';
import { AddCoinsScreen } from './src/screens/AddCoinsScreen';
import { BrandSplashScreen } from './src/screens/BrandSplashScreen';
import { FivePlayerMatchScreen } from './src/screens/FivePlayerMatchScreen';
import { SixPlayerMatchScreen } from './src/screens/SixPlayerMatchScreen';
import { GameIntroScreen } from './src/screens/GameIntroScreen';
import { LobbyScreen } from './src/screens/LobbyScreen';
import { Lucky7Screen } from './src/screens/Lucky7Screen';
import { OfflineMatchScreen } from './src/screens/OfflineMatchScreen';
import { OnlineMatchmakingScreen } from './src/screens/OnlineMatchmakingScreen';
import { OnlineMatchScreen } from './src/screens/OnlineMatchScreen';
import { RushMatchScreen } from './src/screens/RushMatchScreen';
import { SocialScreen } from './src/screens/SocialScreen';
import { SplashAuthScreen } from './src/screens/SplashAuthScreen';
import { StoreScreen } from './src/screens/StoreScreen';
import { WalletScreen } from './src/screens/WalletScreen';
import { UnityMatchView } from './src/unity/UnityMatchView';
import { COLORS, RADIUS, SPACING } from './src/ui/theme';

function AppShell() {
  const { screen, offlineConfig, goBack, lastToast, clearToast } = useApp();

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      return goBack();
    });
    return () => sub.remove();
  }, [goBack]);

  useEffect(() => {
    if (!lastToast) {
      return;
    }
    const timer = setTimeout(clearToast, 3200);
    return () => clearTimeout(timer);
  }, [lastToast, clearToast]);

  return (
    <SafeAreaView style={styles.safe}>
      {screen === 'auth' ? <SplashAuthScreen /> : null}
      {screen === 'lobby' ? <LobbyScreen /> : null}
      {screen === 'wallet' ? <WalletScreen /> : null}
      {screen === 'add_coins' ? <AddCoinsScreen /> : null}
      {screen === 'store' ? <StoreScreen /> : null}
      {screen === 'social' ? <SocialScreen /> : null}
      {screen === 'offline' ? (
        offlineConfig.mode === 'rush' ? (
          <RushMatchScreen />
        ) : offlineConfig.playerCount === 6 ? (
          <SixPlayerMatchScreen />
        ) : offlineConfig.playerCount === 5 ? (
          <FivePlayerMatchScreen />
        ) : (
          <OfflineMatchScreen />
        )
      ) : null}
      {screen === 'lucky7' ? <Lucky7Screen /> : null}
      {screen === 'online_matchmaking' ? <OnlineMatchmakingScreen /> : null}
      {screen === 'online_match' ? <OnlineMatchScreen /> : null}
      {screen === 'match' ? <UnityMatchView /> : null}

      {lastToast ? (
        <Pressable style={styles.toast} onPress={clearToast}>
          <Text style={styles.toastText}>{lastToast}</Text>
        </Pressable>
      ) : null}
    </SafeAreaView>
  );
}

export default function App() {
  // Strict, zero-flash 3-stage state machine:
  //   'brand' (deployra splash) -> 'intro' (LUDO सम्राट loading) -> 'ready' (login / app)
  // AppProvider stays mounted throughout so backend bootstrap runs silently in parallel,
  // while AppShell is NEVER mounted/visible until the loading stage starts exiting.
  const [launchStage, setLaunchStage] = useState<'brand' | 'intro' | 'ready'>('brand');
  const [introExiting, setIntroExiting] = useState(false);

  return (
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" />
      <View style={styles.root}>
        <I18nProvider>
          <AppProvider>
            {/* Only mount login/app shell once we're ready OR intro is actively fading out */}
            {launchStage === 'ready' || introExiting ? <AppShell /> : null}
          </AppProvider>
        </I18nProvider>

        {/* Loading page mounts strictly opaque during 'intro' so login can NEVER flash behind it */}
        {launchStage === 'intro' ? (
          <GameIntroScreen
            onExitStart={() => setIntroExiting(true)}
            onFinish={() => setLaunchStage('ready')}
          />
        ) : null}

        {/* Brand splash covers everything solidly during 'brand' */}
        {launchStage === 'brand' ? (
          <BrandSplashScreen onFinish={() => setLaunchStage('intro')} />
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  safe: { flex: 1, backgroundColor: COLORS.bg },
  toast: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    backgroundColor: COLORS.surfaceElevated,
    borderColor: COLORS.gold,
    borderWidth: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs,
    borderRadius: RADIUS.pill,
    maxWidth: '90%',
  },
  toastText: {
    color: COLORS.text,
    fontSize: 13,
    fontWeight: '700',
  },
});
