import * as Crypto from 'expo-crypto';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Keyboard, View } from 'react-native';
import { displayName, invite, issueOf, type Issue, type Match, type Summary } from '../domain/match';
import { useIsland } from '../presentation/runtime';
import { Body, Busy, Button, Heading, Input, Notice, Page, Panel, styles } from '../presentation/ui';

function matchRoute(id: string) { router.push({ pathname: '/match/[id]', params: { id } }); }

export default function Lobby() {
  const { l, ready, room, session, open } = useIsland();
  const [name, editName] = useState('');
  const [code, editCode] = useState('');
  const [recent, setRecent] = useState<Summary[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);
  const [issue, setIssue] = useState<Issue | null>(null);
  const actionLock = useRef(false);
  const createId = useRef<string | null>(null);

  const refresh = useCallback(async (signal?: AbortSignal) => {
    if (!room || !session) return;
    setLoading(true);
    try {
      const matches = await room.list(session.token, signal);
      if (!signal?.aborted) setRecent(matches);
    } catch (error) {
      if (!signal?.aborted) setIssue(issueOf(error));
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [room, session]);

  useFocusEffect(useCallback(() => {
    const request = new AbortController();
    void refresh(request.signal);
    return () => request.abort();
  }, [refresh]));

  async function run(action: () => Promise<void>) {
    if (actionLock.current) return;
    Keyboard.dismiss();
    actionLock.current = true;
    setBusy(true);
    setIssue(null);
    try { await action(); }
    catch (error) { setIssue(issueOf(error)); }
    finally { setBusy(false); actionLock.current = false; }
  }

  async function go(kind: 'create' | 'join') {
    if (!room || !session) return;
    let match: Match;
    if (kind === 'create') {
      createId.current ??= Crypto.randomUUID();
      match = await room.create(session.token, createId.current);
      createId.current = null;
    } else {
      match = await room.join(session.token, invite(code));
      editCode('');
    }
    matchRoute(match.id);
  }

  return <Page>
    {!ready ? <Busy /> : !room ? <Panel>
      <Heading>{l.lobby}</Heading>
      <Body>{l.configure}</Body>
      <Button primary onPress={() => router.push('/settings')}>{l.settings}</Button>
    </Panel> : !session ? <Panel>
      <Heading>{l.guest}</Heading>
      <Body>{l.guestHelp}</Body>
      <Input label={l.name} value={name} onChangeText={editName} maxLength={24} autoCapitalize="words" />
      <Button primary disabled={busy || !name.trim()} onPress={() => { void run(() => open(displayName(name))); }}>{l.guest}</Button>
    </Panel> : <>
      <Heading>{session.name}</Heading>
      <Panel>
        <Body>{l.onlineInfo}</Body>
        <Button primary disabled={busy} onPress={() => { void run(() => go('create')); }}>{l.create}</Button>
        <Input label={l.code} value={code} onChangeText={editCode} maxLength={10} autoCapitalize="characters" autoCorrect={false} />
        <Button disabled={busy || code.trim().length !== 10} onPress={() => { void run(() => go('join')); }}>{l.join}</Button>
      </Panel>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        <Heading>{l.recent}</Heading>
        <Button disabled={loading} onPress={() => { setIssue(null); void refresh(); }}>{l.refresh}</Button>
      </View>
      {loading ? <Busy /> : recent.length === 0 ? <Body>{l.noMatches}</Body> : recent.map((match) =>
        <Button key={match.id} onPress={() => matchRoute(match.id)}>
          {(match.opponent ?? l.waiting) + ' · ' + l[match.phase] + ' · ' + match.version}
        </Button>)}
    </>}
    {(busy && ready) && <Busy />}
    {issue && <Notice>{l.errors[issue]}</Notice>}
  </Page>;
}
