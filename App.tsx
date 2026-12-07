import React, { useEffect, useMemo } from 'react';
import { AppState, StatusBar } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { PaperProvider } from 'react-native-paper';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ErrorView } from './src/components/ErrorView';
import { FeedbackProvider } from './src/components/Feedback';
import { LoadingView } from './src/components/LoadingView';
import { AppNavigator } from './src/navigation/AppNavigator';
import { useCloneStore } from './src/store/cloneStore';
import { navigationTheme, useAppTheme } from './src/theme';

function Root() {
  const initStatus = useCloneStore(s => s.initStatus);
  const initError = useCloneStore(s => s.initError);
  const init = useCloneStore(s => s.init);

  useEffect(() => {
    init();
  }, [init]);

  // The work profile can be removed or paused from Android Settings.
  const refreshRuntime = useCloneStore(s => s.refreshRuntime);
  useEffect(() => {
    const sub = AppState.addEventListener('change', next => {
      if (
        next === 'active' &&
        useCloneStore.getState().initStatus === 'ready'
      ) {
        refreshRuntime().catch(() => undefined);
      }
    });
    return () => sub.remove();
  }, [refreshRuntime]);

  if (initStatus === 'error') {
    return (
      <ErrorView
        message={initError ?? 'Could not open local storage.'}
        onRetry={init}
      />
    );
  }
  if (initStatus !== 'ready') {
    return <LoadingView message="Opening local storage…" />;
  }
  return <AppNavigator />;
}

export default function App() {
  // Material 3 with the wallpaper's colours (Android 12+), light or dark.
  const paperTheme = useAppTheme();
  const navTheme = useMemo(() => navigationTheme(paperTheme), [paperTheme]);
  const dark = paperTheme.dark;

  return (
    <SafeAreaProvider>
      <PaperProvider theme={paperTheme}>
        <StatusBar barStyle={dark ? 'light-content' : 'dark-content'} />
        <FeedbackProvider>
          <NavigationContainer theme={navTheme}>
            <Root />
          </NavigationContainer>
        </FeedbackProvider>
      </PaperProvider>
    </SafeAreaProvider>
  );
}
