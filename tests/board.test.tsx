import { fireEvent, render, screen } from '@testing-library/react-native';
import { Game } from '../src/presentation/Game';
import { IslandProvider } from '../src/presentation/runtime';

test('selects a legal bridge from the accessible chart and submits it explicitly', async () => {
  const play = jest.fn();
  await render(<IslandProvider><Game moves={[]} canMove play={play} /></IslandProvider>);
  await fireEvent(screen.getByTestId('archipelago'), 'layout', { nativeEvent: { layout: { width: 340 } } });
  expect(screen.getByTestId('build-bridge')).toBeDisabled();
  await fireEvent.press(screen.getByLabelText('E, Tide Harbor, Harbor, Tide'));
  await fireEvent.press(screen.getByLabelText('F, Juniper, Island'));
  await fireEvent.press(screen.getByRole('button', { name: 'Build bridge' }));
  expect(play).toHaveBeenCalledWith({ kind: 'build', edge: 'EF' });
});

test('replay starts at zero, advances an event, and returns to the current board', async () => {
  await render(<IslandProvider><Game moves={[
    { version: 1, actor: 'tide', action: { kind: 'build', edge: 'EF' } },
  ]} canMove={false} play={jest.fn()} /></IslandProvider>);
  await fireEvent.press(screen.getByText('Replay'));
  expect(screen.getByText('Starting position')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Next move'));
  expect(screen.getByText('Tide · E → F')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Return to board'));
  expect(screen.getByText('Ember to move')).toBeOnTheScreen();
});
