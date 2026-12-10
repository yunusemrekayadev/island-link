import { router, useLocalSearchParams } from 'expo-router';
import { Share, View } from 'react-native';
import { replay } from '../../domain/game';
import { seat, uuid, type Room, type Session } from '../../domain/match';
import { Game } from '../../presentation/Game';
import { useIsland } from '../../presentation/runtime';
import { Body, Busy, Button, Heading, Notice, Page, Panel, styles } from '../../presentation/ui';
import { useOnline } from '../../state/use-online';

export default function MatchRoute() {
  const { ready, room, session, l, configured } = useIsland();
  const { id } = useLocalSearchParams<{ id: string }>();
  if (!ready) return <Page><Busy /></Page>;
  if (!uuid(id) || !room || !session) return <Page>
    <Notice>{uuid(id) ? l.configure : l.errors.missing}</Notice>
    <Button onPress={() => router.replace('/lobby')}>{l.lobby}</Button>
  </Page>;
  return <MatchScreen key={configured + ':' + session.id + ':' + id} room={room} session={session} id={id} />;
}

function MatchScreen({ room, session, id }: { room: Room; session: Session; id: string }) {
  const { l } = useIsland();
  const { state, send } = useOnline(room, session, id);
  const match = state.match;
  const faction = match ? seat(match, session.id) : null;
  const turn = match && replay(match.moves).turn;
  return <Page>
    {state.connection === 'loading' && <Busy />}
    {state.problem && <Notice>{l.errors[state.problem]}</Notice>}
    {match && !match.ember && <Panel>
      <Heading>{l.waiting}</Heading>
      <Body>{l.code}</Body>
      <Heading>{match.code}</Heading>
      <Button primary onPress={() => { void Share.share({ message: l.title + ' · ' + l.code + ' ' + match.code }).catch(() => {}); }}>
        {l.share}
      </Button>
      <Body>{state.connection === 'live' ? l.live : l.reconnect}</Body>
    </Panel>}
    {match?.ember && <>
      <View style={[styles.row, { justifyContent: 'space-between' }]}>
        {faction && <Body bold>{l.yourSeat} · {l[faction]}</Body>}
        <Body>{state.connection === 'live' ? l.live : l.reconnect}</Body>
      </View>
      {state.pending && <Panel>
        <Body>{l.pending}</Body>
        <Button disabled={state.sending} onPress={() => { void send(); }}>{l.retry}</Button>
      </Panel>}
      <Game moves={match.moves} canMove={!!faction && turn === faction && state.connection === 'live' && !state.pending}
        names={{ tide: match.tide.name, ember: match.ember.name }}
        description={faction && !replay(match.moves).outcome ? faction === turn ? l.current : l.opponent : undefined}
        play={(action) => { void send(action); }} />
    </>}
  </Page>;
}
