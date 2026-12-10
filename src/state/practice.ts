import { play, replay, type Action, type Move } from '../domain/game';
import type { Issue } from '../domain/match';

export type Practice = { moves: Move[]; problem: Issue | null; loaded: boolean };
export const initialPractice: Practice = { moves: [], problem: null, loaded: false };
type Event = { type: 'restore'; moves: Move[] } | { type: 'play'; action: Action } | { type: 'restart' };

export function practice(state: Practice, event: Event): Practice {
  if (event.type === 'restore') return { loaded: true, moves: event.moves, problem: null };
  if (event.type === 'restart') return { ...state, moves: [], problem: null };
  if (!state.loaded) return state;
  const board = replay(state.moves);
  const outcome = play(board, board.turn, event.action);
  if (!outcome.ok) return { ...state, problem: outcome.error };
  return { ...state, problem: null,
    moves: [...state.moves, { action: event.action, actor: board.turn, version: outcome.board.version }] };
}
