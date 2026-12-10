import { useCallback, useEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import * as Crypto from 'expo-crypto';
import type { Action } from '../domain/game';
import { issueOf, type Command, type Room, type Session } from '../domain/match';
import { device } from '../data/device';
import { initialOnline, online } from './online';

export function useOnline(room: Room, session: Session, id: string) {
  const [state, dispatch] = useReducer(online, initialOnline);
  const sending = useRef(false);
  const pollNow = useRef<() => void>(() => {});

  useEffect(() => {
    let current = true;
    let active: AbortController | null = null;
    let poll: ReturnType<typeof setTimeout> | undefined;
    const suspend = () => {
      clearTimeout(poll);
      active?.abort();
      active = null;
    };
    const refresh = async () => {
      if (!current || active || AppState.currentState === 'background') return;
      if (sending.current) {
        poll = setTimeout(refresh, 1500);
        return;
      }
      const request = new AbortController();
      active = request;
      try {
        const match = await room.read(session.token, id, request.signal);
        if (current && !request.signal.aborted) dispatch({ type: 'snapshot', match });
      } catch (error) {
        if (current && !request.signal.aborted) dispatch({ type: 'lost', issue: issueOf(error) });
      } finally {
        if (active === request) {
          active = null;
          poll = setTimeout(refresh, 2400);
        }
      }
    };
    pollNow.current = () => { suspend(); void refresh(); };
    const listener = AppState.addEventListener('change', (next) => {
      if (next === 'active') pollNow.current();
      if (next === 'background' || next === 'inactive') suspend();
    });
    void device.loadPending(session.id, id).then((pending) => {
      if (current) dispatch({ type: 'restored', pending });
    }).catch(() => {}).finally(() => {
      if (current) pollNow.current();
    });
    return () => {
      current = false;
      listener.remove();
      suspend();
    };
  }, [room, session, id]);

  const send = useCallback(async (action?: Action) => {
    if (sending.current || !state.match) return;
    const command: Command | null = state.pending ??
      (action && state.connection === 'live' ? { id: Crypto.randomUUID(), version: state.match.moves.length, action } : null);
    if (!command) return;
    sending.current = true;
    dispatch({ type: 'send', command });
    try {
      await device.savePending(session.id, id, command);
      const match = await room.move(session.token, id, command);
      await device.savePending(session.id, id, null);
      dispatch({ type: 'accepted', match });
    } catch (error) {
      const issue = issueOf(error);
      if (issue !== 'offline' && issue !== 'busy') {
        await device.savePending(session.id, id, null).catch(() => {});
      }
      dispatch({ type: 'rejected', issue });
    } finally {
      sending.current = false;
      pollNow.current();
    }
  }, [room, session, id, state]);

  return { state, send };
}
