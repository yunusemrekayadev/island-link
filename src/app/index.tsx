import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { replay, type Move } from '../domain/game';
import { Chart } from '../presentation/Chart';
import { useIsland } from '../presentation/runtime';
import { Body, Button, Heading, Page, Panel, styles } from '../presentation/ui';

const sample: Move[] = [
  { version: 1, actor: 'tide', action: { kind: 'build', edge: 'EF' } },
  { version: 2, actor: 'ember', action: { kind: 'build', edge: 'KL' } },
  { version: 3, actor: 'tide', action: { kind: 'build', edge: 'BF' } },
  { version: 4, actor: 'ember', action: { kind: 'build', edge: 'KO' } },
  { version: 5, actor: 'tide', action: { kind: 'build', edge: 'FG' } },
  { version: 6, actor: 'ember', action: { kind: 'build', edge: 'JK' } },
];

export default function Home() {
  const { l, colors } = useIsland();
  return <Page home>
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Text style={[hero.chartName, { color: colors.muted }]}>{l.chart}</Text>
      <Button onPress={() => router.push('/settings')} testID="open-settings">{l.settings}</Button>
    </View>
    <View style={hero.title}>
      <Heading big>{l.title}</Heading>
      <Body>{l.intro}</Body>
    </View>
    <View style={hero.map}><Chart board={replay(sample)} preview /></View>
    <View style={[styles.row, { justifyContent: 'space-between' }]}>
      <Button primary onPress={() => router.push('/practice')} testID="open-practice">{l.practice}</Button>
      <Button onPress={() => router.push('/lobby')} testID="open-lobby">{l.lobby}</Button>
    </View>
    <Panel>
      <Body bold>{l.rules}</Body>
      {l.rulesBody.map((paragraph) => <Body key={paragraph}>{paragraph}</Body>)}
    </Panel>
  </Page>;
}
const hero = StyleSheet.create({
  chartName: { fontSize: 12, letterSpacing: 2.5, fontWeight: '800' },
  title: { paddingTop: 4, paddingBottom: 3, gap: 3 },
  map: { width: '100%', maxWidth: 460, alignSelf: 'center' },
});
