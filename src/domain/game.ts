export const islands = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P'] as const;
export const beacons = ['B', 'G', 'J', 'O'] as const;
export const factions = ['tide', 'ember'] as const;
export type Island = typeof islands[number];
export type Beacon = typeof beacons[number];
export type Faction = typeof factions[number];
export type Edge = { id: string; from: Island; to: Island };
export type Action = { kind: 'build'; edge: string } | { kind: 'pass' };
export type Move = { version: number; actor: Faction; action: Action };
export type Outcome = Faction | 'draw';
export type Board = {
  version: number;
  turn: Faction;
  bridges: Readonly<Record<string, Faction>>;
  claims: Readonly<Partial<Record<Beacon, Faction>>>;
  passes: number;
  outcome: Outcome | null;
};
export type RuleError = 'finished' | 'turn' | 'route' | 'taken' | 'harbor' | 'range' | 'pass';

export const home: Record<Faction, Island> = { tide: 'E', ember: 'L' };
export const routes: readonly Edge[] = islands.flatMap((from, index) => {
  const neighbors = [
    ...(index % 4 < 3 ? [islands[index + 1]] : []),
    ...(index < 12 ? [islands[index + 4]] : []),
  ];
  return neighbors.map((to) => ({ id: from + to, from, to }));
});

export function other(faction: Faction): Faction {
  return faction === 'tide' ? 'ember' : 'tide';
}

export function initialBoard(): Board {
  return { version: 0, turn: 'tide', bridges: {}, claims: {}, passes: 0, outcome: null };
}

export function reach(board: Board, faction: Faction): Set<Island> {
  const reachable = new Set<Island>([home[faction]]);
  const pending: Island[] = [home[faction]];
  for (const point of pending) {
    for (const { id, from, to } of routes) {
      if (board.bridges[id] !== faction) continue;
      const next = point === from ? to : point === to ? from : null;
      if (next && !reachable.has(next)) {
        reachable.add(next);
        pending.push(next);
      }
    }
  }
  return reachable;
}

function placement(board: Board, faction: Faction, edge: Edge, reachable: Set<Island>): RuleError | null {
  if (board.bridges[edge.id]) return 'taken';
  const rival = home[other(faction)];
  if (edge.from === rival || edge.to === rival) return 'harbor';
  if (!reachable.has(edge.from) && !reachable.has(edge.to)) return 'range';
  return null;
}

export function available(board: Board, faction = board.turn): Edge[] {
  if (board.outcome) return [];
  const reachable = reach(board, faction);
  return routes.filter((edge) => !placement(board, faction, edge, reachable));
}

export function score(board: Board, faction: Faction): number {
  return beacons.filter((beacon) => board.claims[beacon] === faction).length;
}

export function play(board: Board, actor: Faction, action: Action):
  { ok: true; board: Board } | { ok: false; error: RuleError } {
  if (board.outcome) return { ok: false, error: 'finished' };
  if (board.turn !== actor) return { ok: false, error: 'turn' };
  const next = { ...board, version: board.version + 1, turn: other(actor) };
  if (action.kind === 'pass') {
    if (available(board).length) return { ok: false, error: 'pass' };
    next.passes += 1;
    if (next.passes === 2) {
      const difference = score(board, 'tide') - score(board, 'ember');
      next.outcome = difference === 0 ? 'draw' : difference > 0 ? 'tide' : 'ember';
    }
    return { ok: true, board: next };
  }
  const edge = routes.find(({ id }) => id === action.edge);
  if (!edge) return { ok: false, error: 'route' };
  const error = placement(board, actor, edge, reach(board, actor));
  if (error) return { ok: false, error };
  next.bridges = { ...board.bridges, [edge.id]: actor };
  const claims = { ...board.claims };
  const connected = reach(next, actor);
  for (const beacon of beacons) {
    if (!claims[beacon] && connected.has(beacon)) claims[beacon] = actor;
  }
  next.claims = claims;
  next.passes = 0;
  if (score(next, actor) === 3) next.outcome = actor;
  return { ok: true, board: next };
}

export function replay(moves: readonly Move[]): Board {
  let board = initialBoard();
  for (const move of moves) {
    if (move.version !== board.version + 1) throw new Error('Invalid event sequence');
    const outcome = play(board, move.actor, move.action);
    if (!outcome.ok) throw new Error('Invalid event history');
    board = outcome.board;
  }
  return board;
}
