import { endpoint, httpRoom } from '../src/data/http';
import { displayName, invite, parseCommand, parseMatch, seat, type Command, type Match } from '../src/domain/match';
import { initialOnline, online } from '../src/state/online';
import { initialPractice, practice } from '../src/state/practice';

const first = '00000000-0000-4000-8000-000000000001';
const second = '00000000-0000-4000-8000-000000000002';
const roomId = '00000000-0000-4000-8000-000000000003';
const command: Command = { id: first, version: 0, action: { kind: 'build', edge: 'EF' } };
const waiting: Match = { id: roomId, code: 'ABCDEFGH23', tide: { id: first, name: 'Derya' }, ember: null, moves: [] };
const active: Match = { ...waiting, ember: { id: second, name: 'Ümit' } };

test('keeps an uncertain command through reconnect and rejects older snapshots', () => {
  const entered = online(initialOnline, { type: 'snapshot', match: active });
  const sending = online(entered, { type: 'send', command });
  const uncertain = online(sending, { type: 'rejected', issue: 'offline' });
  expect(uncertain).toMatchObject({ connection: 'stale', sending: false, pending: command });
  const recovered = online(uncertain, { type: 'snapshot', match: waiting });
  expect(recovered.match?.ember).toEqual(active.ember);
  expect(recovered.pending).toEqual(command);
  const committed: Match = { ...active, moves: [{ actor: 'tide', action: command.action, version: 1 }] };
  expect(online(recovered, { type: 'accepted', match: committed })).toMatchObject({ match: committed, pending: null });
  expect(online({ ...recovered, match: committed }, { type: 'snapshot', match: active }).match).toEqual(committed);
  expect(online(sending, { type: 'rejected', issue: 'stale' })).toMatchObject({ connection: 'stale', pending: null });
  expect(online(initialOnline, { type: 'restored', pending: command }).pending).toEqual(command);
});

test('practice records only valid actions and can reset a restored board', () => {
  const ready = practice(initialPractice, { type: 'restore', moves: [] });
  expect(practice(ready, { type: 'play', action: { kind: 'pass' } }).problem).toBe('pass');
  const next = practice(ready, { type: 'play', action: command.action });
  expect(next.moves).toEqual([{ version: 1, actor: 'tide', action: command.action }]);
  expect(practice(next, { type: 'restart' }).moves).toEqual([]);
});

test('normalizes invites and display names and validates network payloads before replay', () => {
  expect(invite('abcdefgh23')).toBe(active.code);
  expect(displayName('  Ümit  Deniz  ')).toBe('Ümit Deniz');
  expect(() => displayName('<img>')).toThrow('invalid');
  expect(() => invite('0000000000')).toThrow('invalid');
  expect(parseMatch(active)).toEqual(active);
  expect(seat(active, second)).toBe('ember');
  expect(seat(active, roomId)).toBeNull();
  expect(parseCommand(command)).toEqual(command);
  expect(() => parseCommand({ ...command, version: -1 })).toThrow('invalid');
  expect(() => parseMatch({ ...active, moves: [{ version: 5, actor: 'tide', action: { kind: 'pass' } }] }))
    .toThrow('invalid');
});

test('sends the same command id over authenticated HTTP and keeps typed server errors', async () => {
  const origin = endpoint('https://island.example', false);
  expect(() => endpoint('http://island.example', false)).toThrow('configuration');
  expect(() => endpoint('https://user@island.example', false)).toThrow('configuration');
  expect(() => endpoint('invalid', true)).toThrow('configuration');
  expect(endpoint('http://10.0.2.2:18820/', true).hostname).toBe('10.0.2.2');
  const transport = jest.fn(async () => ({ ok: true, json: async () => active }) as Response);
  const gateway = httpRoom(origin, transport);
  await expect(gateway.move('token', roomId, command)).resolves.toEqual(active);
  expect(transport).toHaveBeenCalledWith('https://island.example/v1/matches/' + roomId + '/moves',
    expect.objectContaining({ body: JSON.stringify(command), headers: expect.objectContaining({ Authorization: 'Bearer token' }) }));
  transport.mockResolvedValueOnce({ ok: false, json: async () => ({ issue: 'stale' }) } as Response);
  await expect(gateway.move('token', roomId, command)).rejects.toMatchObject({ issue: 'stale' });
  transport.mockRejectedValueOnce(new Error('Network failed'));
  await expect(gateway.read('token', roomId)).rejects.toMatchObject({ issue: 'offline' });
});
