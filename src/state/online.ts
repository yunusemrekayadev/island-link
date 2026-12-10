import type { Command, Issue, Match } from '../domain/match';

export type Online = {
  match: Match | null;
  connection: 'loading' | 'live' | 'stale';
  pending: Command | null;
  sending: boolean;
  problem: Issue | null;
};
export const initialOnline: Online = {
  match: null, connection: 'loading', pending: null, sending: false, problem: null,
};
type Message =
  | { type: 'snapshot'; match: Match }
  | { type: 'restored'; pending: Command | null }
  | { type: 'lost'; issue: Issue }
  | { type: 'send'; command: Command }
  | { type: 'accepted'; match: Match }
  | { type: 'rejected'; issue: Issue };

function latest(current: Match | null, incoming: Match): Match {
  if (current && (current.moves.length > incoming.moves.length || (current.ember !== null && incoming.ember === null))) {
    return current;
  }
  return incoming;
}

export function online(state: Online, message: Message): Online {
  switch (message.type) {
    case 'snapshot':
      return { ...state, match: latest(state.match, message.match), connection: 'live',
        problem: state.problem === 'offline' || state.problem === 'busy' ? null : state.problem };
    case 'restored':
      return { ...state, pending: message.pending };
    case 'lost':
      return { ...state, connection: 'stale', problem: message.issue };
    case 'send':
      return { ...state, sending: true, pending: message.command, problem: null };
    case 'accepted':
      return { ...state, match: latest(state.match, message.match), connection: 'live',
        sending: false, pending: null, problem: null };
    case 'rejected': {
      const uncertain = message.issue === 'offline' || message.issue === 'busy';
      return { ...state, sending: false, pending: uncertain ? state.pending : null,
        connection: uncertain || message.issue === 'stale' || message.issue === 'auth' ? 'stale' : state.connection,
        problem: message.issue };
    }
  }
}
