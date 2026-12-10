import { act, renderHook, waitFor } from '@testing-library/react-native';
import { device } from '../src/data/device';
import { MatchError, type Command, type Match, type Room, type Session } from '../src/domain/match';
import { useOnline } from '../src/state/use-online';

jest.mock('expo-crypto', () => ({ randomUUID: () => '00000000-0000-4000-8000-000000000012' }));

const owner = '00000000-0000-4000-8000-000000000010';
const id = '00000000-0000-4000-8000-000000000011';
const session: Session = { id: owner, name: 'Derya', token: 'a'.repeat(64) };
const match: Match = {
  id, code: 'ABCDEFGH23', tide: session,
  ember: { id: '00000000-0000-4000-8000-000000000013', name: 'Ümit' }, moves: [],
};
const command: Command = { id: '00000000-0000-4000-8000-000000000012', version: 0, action: { kind: 'build', edge: 'EF' } };

test('persists an uncertain request and retries the original command after the screen remounts', async () => {
  const updated: Match = { ...match, moves: [{ version: 1, actor: 'tide', action: command.action }] };
  const move = jest.fn<ReturnType<Room['move']>, Parameters<Room['move']>>()
    .mockRejectedValueOnce(new MatchError('offline')).mockResolvedValueOnce(updated);
  const gateway: Room = {
    open: jest.fn(), list: jest.fn(), create: jest.fn(), join: jest.fn(),
    move, read: jest.fn(async () => match),
  };
  const first = await renderHook(() => useOnline(gateway, session, id));
  await waitFor(() => expect(first.result.current.state.connection).toBe('live'));
  await act(async () => { await first.result.current.send(command.action); });
  expect(await device.loadPending(owner, id)).toEqual(command);
  await first.unmount();

  const resumed = await renderHook(() => useOnline(gateway, session, id));
  await waitFor(() => expect(resumed.result.current.state).toMatchObject({ connection: 'live', pending: command }));
  await act(async () => { await resumed.result.current.send(); });
  expect(move).toHaveBeenNthCalledWith(1, session.token, id, command);
  expect(move).toHaveBeenNthCalledWith(2, session.token, id, command);
  expect(resumed.result.current.state.match?.moves).toHaveLength(1);
  expect(await device.loadPending(owner, id)).toBeNull();
  await resumed.unmount();
});
