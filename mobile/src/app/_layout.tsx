import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { FavoritesProvider } from '../favorites';
import { theme } from '../theme';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, refetchOnWindowFocus: false },
  },
});

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.title = 'Tulostaulu';
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <FavoritesProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.bg },
          }}
        >
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="game/[league]/[id]" />
          <Stack.Screen name="team/[league]/[id]" />
          <Stack.Screen name="player/[league]/[id]" />
        </Stack>
      </FavoritesProvider>
    </QueryClientProvider>
  );
}
