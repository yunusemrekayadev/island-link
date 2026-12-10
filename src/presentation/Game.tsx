import { useState } from 'react';
import { Text, View } from 'react-native';
import { available, replay, score, type Action, type Board, type Faction, type Island, type Move } from '../domain/game';
import { Chart } from './Chart';
import { useIsland } from './runtime';
import { Body, Button, Heading, Notice, styles } from './ui';

function Position({ board, enabled, play }: { board: Board; enabled: boolean; play: (action: Action) => void }) {
  const { l } = useIsland();
  const [start, startFrom] = useState<Island | null>(null);
  const [target, targetTo] = useState<Island | null>(null);
  const [invalid, showError] = useState(false);
  const legal = enabled ? available(board) : [];
  const neighbors = start ? legal.flatMap((edge) => edge.from === start ? [edge.to] : edge.to === start ? [edge.from] : []) : [];
  const selected = legal.find(({ from, to }) => from === start && to === target || from === target && to === start);
  function reset() { startFrom(null); targetTo(null); showError(false); }
  function choose(island: Island) {
    if (island === start) { reset(); return; }
    if (start && neighbors.includes(island)) {
      targetTo(island);
      showError(false);
    } else if (legal.some(({ from, to }) => from === island || to === island)) {
      startFrom(island);
      targetTo(null);
      showError(false);
    } else {
      showError(true);
    }
  }
  return <>
    <Chart board={board} choose={legal.length ? choose : undefined} selected={target ?? start} reachable={neighbors} />
    {enabled && (legal.length ? <>
      <Body>{selected ? l.ready + ' · ' + selected.from + ' → ' + selected.to : start ? l.selectEnd : l.selectStart}</Body>
      {invalid && <Notice>{l.noSelection}</Notice>}
      <View style={styles.row}>
        <Button primary disabled={!selected} testID="build-bridge" onPress={() => {
          if (selected) { play({ kind: 'build', edge: selected.id }); reset(); }
        }}>{l.build}</Button>
        {start && <Button onPress={reset}>{l.clear}</Button>}
      </View>
    </> : <Button primary onPress={() => play({ kind: 'pass' })}>{l.pass}</Button>)}
  </>;
}

export function Game({ moves, canMove, play, names, description }: {
  moves: Move[]; canMove: boolean; play: (action: Action) => void; names?: Record<Faction, string>; description?: string;
}) {
  const { colors, l } = useIsland();
  const [cursor, seek] = useState<number | null>(null);
  const end = moves.length;
  const position = cursor === null ? end : Math.min(cursor, end);
  const board = replay(moves.slice(0, position));
  const players = names ?? { tide: l.tide, ember: l.ember };
  const event = position > 0 ? moves[position - 1] : null;
  const status = board.outcome === 'draw' ? l.draw : board.outcome ? players[board.outcome] + ' ' + l.winner :
    players[board.turn] + ' ' + l.turn;
  return <>
    <Heading>{status}</Heading>
    {description && cursor === null && <Body>{description}</Body>}
    <View style={[styles.row, { justifyContent: 'space-between', gap: 6 }]}>
      {(['tide', 'ember'] as const).map((faction) =>
        <View key={faction} style={[styles.row, { flexShrink: 1, flexWrap: 'nowrap' }]}>
          <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: colors[faction], borderColor: colors.text, borderWidth: 1 }} />
          <Text style={{ color: colors.text, flexShrink: 1, fontSize: 14, fontWeight: '700' }}>
            {players[faction]} · {score(board, faction)}
          </Text>
        </View>)}
    </View>
    <Position key={String(cursor) + ':' + board.version} board={board}
      enabled={canMove && cursor === null && !board.outcome} play={play} />
    {cursor !== null && <>
      <Body bold>{l.move} {position} / {end}</Body>
      <Body>{event ? players[event.actor] + ' · ' + (event.action.kind === 'build' ?
        event.action.edge[0] + ' → ' + event.action.edge[1] : l.pass) : l.initial}</Body>
      <View style={styles.row}>
        <Button onPress={() => seek(position - 1)} disabled={position === 0}>{l.previous}</Button>
        <Button onPress={() => seek(position + 1)} disabled={position >= end}>{l.next}</Button>
      </View>
      <Button onPress={() => seek(null)}>{l.liveBoard}</Button>
    </>}
    {cursor === null && end > 0 && <View style={styles.row}><Button onPress={() => seek(0)}>{l.replay}</Button></View>}
  </>;
}
