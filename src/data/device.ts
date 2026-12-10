import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { replay, type Move } from '../domain/game';
import { object, parseAction, parseCommand, parseSession, version, type Command, type Session } from '../domain/match';

export type Language = 'en' | 'tr';
export type Appearance = 'system' | 'light' | 'dark';
export type Settings = { language: Language; appearance: Appearance; server: string | null };
export const defaults: Settings = { language: 'en', appearance: 'system', server: null };

const settingsKey = 'island-link.settings.v1';
const practiceKey = 'island-link.practice.v1';
const sessionKey = 'island-link.session.v1';
function pendingKey(owner: string, match: string) { return 'island-link.pending.v1.' + owner + '.' + match; }
let writeTail = Promise.resolve();
function write(task: () => Promise<void>) {
  const result = writeTail.then(task);
  writeTail = result.catch(() => {});
  return result;
}

export const device = {
  async loadSettings(): Promise<Settings> {
    const json = await AsyncStorage.getItem(settingsKey);
    if (!json) return defaults;
    try {
      const { language, appearance, server } = object(JSON.parse(json));
      return {
        language: language === 'tr' ? 'tr' : 'en',
        appearance: appearance === 'light' || appearance === 'dark' ? appearance : 'system',
        server: typeof server === 'string' && server.length <= 240 ? server : null,
      };
    } catch { return defaults; }
  },
  saveSettings(value: Settings) {
    return write(() => AsyncStorage.setItem(settingsKey, JSON.stringify(value)));
  },
  async loadSession(origin: string): Promise<Session | null> {
    const json = await SecureStore.getItemAsync(sessionKey);
    if (!json) return null;
    try {
      const raw = object(JSON.parse(json));
      return raw.origin === origin ? parseSession(raw.session) : null;
    } catch { return null; }
  },
  saveSession(origin: string, session: Session) {
    return write(() => SecureStore.setItemAsync(sessionKey, JSON.stringify({ origin, session })));
  },
  removeSession() {
    return write(() => SecureStore.deleteItemAsync(sessionKey));
  },
  async loadPractice(): Promise<Move[]> {
    const json = await AsyncStorage.getItem(practiceKey);
    if (!json) return [];
    try {
      const data: unknown = JSON.parse(json);
      if (!Array.isArray(data) || data.length > 50) return [];
      const moves = data.map((raw): Move => {
        const row = object(raw);
        if (!version(row.version) || (row.actor !== 'tide' && row.actor !== 'ember')) throw new Error('Invalid move');
        return { actor: row.actor, action: parseAction(row.action), version: row.version };
      });
      replay(moves);
      return moves;
    } catch { return []; }
  },
  savePractice(moves: readonly Move[]) {
    return write(() => AsyncStorage.setItem(practiceKey, JSON.stringify(moves)));
  },
  async loadPending(owner: string, match: string): Promise<Command | null> {
    const json = await AsyncStorage.getItem(pendingKey(owner, match));
    if (!json) return null;
    try { return parseCommand(JSON.parse(json)); }
    catch { return null; }
  },
  savePending(owner: string, match: string, command: Command | null) {
    const key = pendingKey(owner, match);
    return write(() => command ? AsyncStorage.setItem(key, JSON.stringify(command)) : AsyncStorage.removeItem(key));
  },
};
