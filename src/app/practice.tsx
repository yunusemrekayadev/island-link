import { useEffect, useReducer, useState } from 'react';
import { Alert, View } from 'react-native';
import { device } from '../data/device';
import { Game } from '../presentation/Game';
import { useIsland } from '../presentation/runtime';
import { Body, Busy, Button, Notice, Page, styles } from '../presentation/ui';
import { initialPractice, practice } from '../state/practice';

export default function PracticeScreen() {
  const { l } = useIsland();
  const [state, dispatch] = useReducer(practice, initialPractice);
  const [storageProblem, setStorageProblem] = useState(false);
  useEffect(() => {
    let active = true;
    void device.loadPractice().then((moves) => {
      if (active) dispatch({ type: 'restore', moves });
    }).catch(() => {
      if (active) { setStorageProblem(true); dispatch({ type: 'restore', moves: [] }); }
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (state.loaded) void device.savePractice(state.moves).catch(() => setStorageProblem(true));
  }, [state.loaded, state.moves]);
  return <Page>
    <Body>{l.practiceInfo}</Body>
    {!state.loaded ? <Busy /> : <Game key={state.moves.length === 0 ? 'new' : 'playing'} moves={state.moves}
      canMove play={(action) => dispatch({ type: 'play', action })} />}
    {state.problem && <Notice>{l.errors[state.problem]}</Notice>}
    {storageProblem && <Notice>{l.storage}</Notice>}
    {state.loaded && state.moves.length > 0 && <View style={styles.row}>
      <Button onPress={() => Alert.alert(l.restart, l.restartText, [
        { text: l.cancel, style: 'cancel' }, { text: l.restart, style: 'destructive', onPress: () => dispatch({ type: 'restart' }) },
      ])}>{l.restart}</Button>
    </View>}
  </Page>;
}
