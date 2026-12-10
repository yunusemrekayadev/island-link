import { available, initialBoard, play, replay, routes, score, type Move } from '../src/domain/game';

const winning: Move[] = ['EF', 'KL', 'BF', 'KO', 'FG', 'OP', 'FJ'].map((edge, index) => ({
  version: index + 1, actor: index % 2 === 0 ? 'tide' : 'ember', action: { kind: 'build', edge },
}));

test('replays ordered moves and awards three unique beacons', () => {
  const board = replay(winning);
  expect(score(board, 'tide')).toBe(3);
  expect(score(board, 'ember')).toBe(1);
  expect(board.outcome).toBe('tide');
  expect(play(board, 'ember', { kind: 'pass' })).toEqual({ ok: false, error: 'finished' });
  expect(replay(winning.slice(0, 2)).claims).toEqual({});
});

test('requires turn order and connected routes and rejects occupied edges and enemy harbors', () => {
  const board = initialBoard();
  expect(available(board).map((edge) => edge.id)).toEqual(['AE', 'EF', 'EI']);
  expect(play(board, 'ember', { kind: 'build', edge: 'KL' })).toEqual({ ok: false, error: 'turn' });
  expect(play(board, 'tide', { kind: 'build', edge: 'OP' })).toEqual({ ok: false, error: 'range' });
  expect(play(board, 'tide', { kind: 'build', edge: 'KL' })).toEqual({ ok: false, error: 'harbor' });
  expect(play(board, 'tide', { kind: 'build', edge: 'EA' })).toEqual({ ok: false, error: 'route' });
  expect(play(replay(winning.slice(0, 1)), 'ember', { kind: 'build', edge: 'EF' })).toEqual({ ok: false, error: 'taken' });
  expect(play(board, 'tide', { kind: 'pass' })).toEqual({ ok: false, error: 'pass' });
  expect(() => replay([winning[1]])).toThrow('Invalid event sequence');
  expect(() => replay([{ ...winning[0], actor: 'ember' }])).toThrow('Invalid event history');
});

test('only a blocked player can pass and consecutive passes decide the outcome by score', () => {
  const board = { ...initialBoard(), bridges: Object.fromEntries(routes.map((edge) => [edge.id, 'tide' as const])) };
  const blocked = play(board, 'tide', { kind: 'pass' });
  expect(blocked).toMatchObject({ ok: true, board: { passes: 1, outcome: null } });
  if (!blocked.ok) throw new Error('Expected first pass');
  expect(play(blocked.board, 'ember', { kind: 'pass' })).toMatchObject({ ok: true, board: { outcome: 'draw' } });
  expect(play({ ...blocked.board, claims: { B: 'ember' } }, 'ember', { kind: 'pass' }))
    .toMatchObject({ ok: true, board: { outcome: 'ember' } });
});
