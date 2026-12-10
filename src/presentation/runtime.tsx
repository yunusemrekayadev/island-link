import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import { defaults, device, type Settings } from '../data/device';
import { endpoint, httpRoom } from '../data/http';
import { MatchError, type Room, type Session } from '../domain/match';
import { words } from './copy';

const light = {
  background: '#F2F0E7', surface: '#FFFCF3', text: '#102B30', muted: '#435C60', border: '#B7C6BE',
  primary: '#164844', onPrimary: '#FFFFFF', secondary: '#DCEAE2', danger: '#963B2A',
  chart: '#0C353E', chartEdge: '#235259', route: '#52737A', chartText: '#E0EEE9', island: '#DDE8D9',
  tide: '#66DFCC', ember: '#FFAC7C', amber: '#FFE16F', wave: '#214B53',
};
const dark: typeof light = {
  background: '#111F24', surface: '#1A2C31', text: '#EDF6EF', muted: '#AFC7C7', border: '#527078',
  primary: '#85DDCD', onPrimary: '#102F34', secondary: '#24444A', danger: '#FFB091',
  chart: '#092832', chartEdge: '#1B4A54', route: '#506C76', chartText: '#E0EEE9', island: '#DDE8D9',
  tide: '#60DECD', ember: '#FFA478', amber: '#FFE16F', wave: '#153D47',
};

type Runtime = {
  ready: boolean;
  settings: Settings;
  configured: string | null;
  room: Room | null;
  session: Session | null;
  colors: typeof light;
  isDark: boolean;
  l: ReturnType<typeof words>;
  apply: (next: Settings) => Promise<void>;
  open: (name: string) => Promise<void>;
  signOut: () => Promise<void>;
};
const RuntimeContext = createContext<Runtime | null>(null);
const environment = process.env.EXPO_PUBLIC_ISLAND_API_URL;

function urlFor(settings: Settings) {
  const address = settings.server ?? environment;
  return address ? endpoint(address, __DEV__) : null;
}

export function IslandProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState({ ready: false, settings: defaults, origin: null as URL | null, session: null as Session | null });
  const appearance = useColorScheme();
  useEffect(() => {
    let active = true;
    void (async () => {
      const settings = await device.loadSettings().catch(() => defaults);
      let origin: URL | null = null;
      try { origin = urlFor(settings); } catch {}
      const session = origin ? await device.loadSession(origin.origin).catch(() => null) : null;
      if (active) setData({ ready: true, settings, origin, session });
    })();
    return () => { active = false; };
  }, []);
  const room = useMemo(() => data.origin ? httpRoom(data.origin) : null, [data.origin]);
  const isDark = data.settings.appearance === 'dark' || data.settings.appearance === 'system' && appearance === 'dark';
  async function apply(settings: Settings) {
    const candidate = urlFor(settings);
    const same = candidate?.origin === data.origin?.origin;
    const origin = same ? data.origin : candidate;
    const session = same ? data.session : origin ? await device.loadSession(origin.origin) : null;
    await device.saveSettings(settings);
    setData({ ready: true, settings, origin, session });
  }
  async function open(name: string) {
    if (!room || !data.origin) throw new MatchError('configuration');
    const session = await room.open(name);
    await device.saveSession(data.origin.origin, session);
    setData((old) => ({ ...old, session }));
  }
  async function signOut() {
    await device.removeSession();
    setData((old) => ({ ...old, session: null }));
  }
  return <RuntimeContext.Provider value={{
    ...data, room, configured: data.origin?.href ?? null, isDark, colors: isDark ? dark : light,
    l: words(data.settings.language), apply, open, signOut,
  }}>{children}</RuntimeContext.Provider>;
}

export function useIsland() {
  const runtime = useContext(RuntimeContext);
  if (!runtime) throw new Error('IslandProvider required');
  return runtime;
}
