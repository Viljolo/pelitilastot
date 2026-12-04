import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ColorValue } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { theme } from '../../theme';

function tint(color: ColorValue | undefined): string {
  return typeof color === 'string' ? color : theme.text;
}

export default function TabLayout() {
  const insets = useSafeAreaInsets();
  const barHeight = 56 + insets.bottom;
  return (
    <Tabs
      safeAreaInsets={{ bottom: insets.bottom }}
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: theme.bg,
          borderTopColor: theme.line,
          borderTopWidth: 1,
          height: barHeight,
          paddingTop: 4,
          paddingBottom: insets.bottom,
        },
        tabBarItemStyle: { height: barHeight - insets.bottom, paddingTop: 2, paddingBottom: 2 },
        tabBarIconStyle: { marginBottom: 0 },
        tabBarActiveTintColor: theme.text,
        tabBarInactiveTintColor: theme.faint,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '700', marginTop: 1, lineHeight: 12 },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Ottelut',
          tabBarButtonTestID: 'tab-ottelut',
          tabBarIcon: ({ color }) => <Ionicons name="calendar-outline" color={tint(color)} size={20} />,
        }}
      />
      <Tabs.Screen
        name="live"
        options={{
          title: 'Live',
          tabBarButtonTestID: 'tab-live',
          tabBarIcon: ({ color }) => <Ionicons name="radio-outline" color={tint(color)} size={20} />,
        }}
      />
      <Tabs.Screen
        name="standings"
        options={{
          title: 'Sarjat',
          tabBarButtonTestID: 'tab-sarjataulukot',
          tabBarIcon: ({ color }) => <Ionicons name="podium-outline" color={tint(color)} size={20} />,
        }}
      />
      <Tabs.Screen
        name="stats"
        options={{
          title: 'Tilastot',
          tabBarButtonTestID: 'tab-tilastot',
          tabBarIcon: ({ color }) => <Ionicons name="stats-chart-outline" color={tint(color)} size={20} />,
        }}
      />
      <Tabs.Screen
        name="favorites"
        options={{
          title: 'Suosikit',
          tabBarButtonTestID: 'tab-suosikit',
          tabBarIcon: ({ color }) => <Ionicons name="star-outline" color={tint(color)} size={20} />,
        }}
      />
    </Tabs>
  );
}
