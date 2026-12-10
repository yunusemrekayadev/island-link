import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { IslandProvider, useIsland } from '../presentation/runtime';

function Navigation() {
  const { l, colors, isDark } = useIsland();
  return <>
    <Stack screenOptions={{
      contentStyle: { backgroundColor: colors.background }, headerShadowVisible: false,
      headerStyle: { backgroundColor: colors.background }, headerTintColor: colors.text,
      headerBackButtonDisplayMode: 'minimal',
    }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="practice" options={{ title: l.practice }} />
      <Stack.Screen name="lobby" options={{ title: l.lobby }} />
      <Stack.Screen name="settings" options={{ title: l.settings }} />
      <Stack.Screen name="match/[id]" options={{ title: l.game }} />
    </Stack>
    <StatusBar style={isDark ? 'light' : 'dark'} />
  </>;
}
export default function Layout() { return <IslandProvider><Navigation /></IslandProvider>; }
