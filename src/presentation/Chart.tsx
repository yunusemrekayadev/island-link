import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { beacons, home, islands, routes, type Beacon, type Board, type Island } from '../domain/game';
import { useIsland } from './runtime';

export function Chart({ board, choose, selected, reachable = [], preview = false }: {
  board: Board; choose?: (island: Island) => void; selected?: Island | null;
  reachable?: readonly Island[]; preview?: boolean;
}) {
  const { l, colors } = useIsland();
  const [width, measured] = useState(0);
  const margin = Math.min(45, width * .135);
  const step = (width - 2 * margin) / 3;
  const dot = (index: number) => [margin + (index % 4) * step, margin + Math.floor(index / 4) * step];
  return <View testID="archipelago" onLayout={(event) => measured(event.nativeEvent.layout.width)}
    accessibilityLabel={preview ? l.chart : undefined} accessible={preview}
    style={[styles.chart, { backgroundColor: colors.chart, borderColor: colors.chartEdge }]}>
    {width > 0 && <>
      {[0, 1, 2, 3, 4].map((stripe) =>
        <View key={stripe} pointerEvents="none" style={{ position: 'absolute', top: width * (.12 + stripe * .185),
          left: width * .045, right: width * .045, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.wave }} />)}
      {routes.map(({ id, from, to }) => {
        const [x, y] = dot(islands.indexOf(from));
        const vertical = islands.indexOf(to) - islands.indexOf(from) === 4;
        const owner = board.bridges[id];
        const color = owner ? colors[owner] : colors.route;
        return <View key={id} pointerEvents="none" style={[
          styles.route, vertical ? { top: y, left: x - 1, width: owner ? 5 : 2, height: step } :
            { top: y - 1, left: x, height: owner ? 5 : 2, width: step }, { backgroundColor: color },
        ]} />;
      })}
      {islands.map((island, index) => {
        const [x, y] = dot(index);
        const base = island === home.tide ? 'tide' : island === home.ember ? 'ember' : null;
        const claim = board.claims[island as Beacon];
        const beacon = beacons.includes(island as Beacon);
        const fill = base ? colors[base] : claim ? colors[claim] : beacon ? colors.amber : colors.island;
        const active = reachable.includes(island);
        const chosen = selected === island;
        const owner = claim ?? base;
        const name = [island, l.names[index], beacon ? l.beacon : base ? l.harbor : l.island,
          owner ? l[owner] : null].filter(Boolean).join(', ');
        const shape = <View style={[styles.island, { backgroundColor: fill, borderRadius: base ? 11 : 20 },
          beacon && { borderWidth: 2, borderColor: colors.chart },
          (chosen || active) && { borderWidth: 3, borderColor: chosen ? colors.amber : '#FFFFFF' }]}>
          <Text allowFontScaling={false} style={styles.islandText}>{island}</Text>
        </View>;
        return <Pressable key={island} style={[styles.spot, { left: x - 24, top: y - 24 }]}
          accessible={!preview} accessibilityLabel={name} accessibilityRole={choose ? 'button' : 'text'}
          accessibilityState={choose ? { selected: chosen } : undefined} testID={'island-' + island}
          onPress={choose ? () => choose(island) : undefined}>
          {shape}
        </Pressable>;
      })}
    </>}
  </View>;
}

const styles = StyleSheet.create({
  chart: { width: '100%', aspectRatio: 1, borderRadius: 24, borderWidth: 1, overflow: 'hidden' },
  route: { position: 'absolute', borderRadius: 3 },
  spot: { position: 'absolute', width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  island: { width: 35, height: 35, borderRadius: 20, alignItems: 'center', justifyContent: 'center', elevation: 2 },
  islandText: { color: '#102D33', fontSize: 15, fontWeight: '900' },
});
