import { replay, routes, type Action, type Faction, type Move } from './game.ts';

export const issueCodes = [
  'configuration', 'offline', 'invalid', 'auth', 'missing', 'full', 'waiting', 'stale', 'duplicate',
  'finished', 'turn', 'route', 'taken', 'harbor', 'range', 'pass', 'busy',
] as const;
export type Issue = typeof issueCodes[number];
export class MatchError extends Error {
  readonly issue: Issue;

  constructor(issue: Issue) {
    super(issue);
    this.name = 'MatchError';
    this.issue = issue;
  }
}
export type Member = { id: string; name: string };
export type Session = Member & { token: string };
export type Match = {
  id: string;
  code: string;
  tide: Member;
  ember: Member | null;
  moves: Move[];
};
export type Summary = {
  id: string;
  opponent: string | null;
  phase: 'waiting' | 'playing' | 'finished';
  version: number;
};
export type Command = { id: string; version: number; action: Action };
export type Room = {
  open(name: string): Promise<Session>;
  list(token: string, signal?: AbortSignal): Promise<Summary[]>;
  create(token: string, id: string): Promise<Match>;
  join(token: string, code: string): Promise<Match>;
  read(token: string, id: string, signal?: AbortSignal): Promise<Match>;
  move(token: string, id: string, command: Command): Promise<Match>;
};

export function object(value: unknown): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw new MatchError('invalid');
  return value as Record<string, unknown>;
}
export function uuid(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(value);
}
export function invite(value: unknown): string {
  const code = typeof value === 'string' ? value.trim().toUpperCase() : '';
  if (!/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{10}$/.test(code)) throw new MatchError('invalid');
  return code;
}
export function displayName(value: unknown): string {
  if (typeof value !== 'string') throw new MatchError('invalid');
  const name = value.normalize('NFC').trim().replace(/ +/g, ' ');
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} .'-]{0,23}$/u.test(name)) throw new MatchError('invalid');
  return name;
}
export function bearer(value: unknown): value is string {
  return typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
}
export function version(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 50;
}
export function parseAction(value: unknown): Action {
  const data = object(value);
  if (data.kind === 'pass') return { kind: 'pass' };
  if (data.kind === 'build' && typeof data.edge === 'string' && routes.some((edge) => edge.id === data.edge)) {
    return { kind: 'build', edge: data.edge };
  }
  throw new MatchError('invalid');
}
export function parseCommand(value: unknown): Command {
  const { id, version: revision, action } = object(value);
  if (!uuid(id) || !version(revision)) throw new MatchError('invalid');
  return { id, version: revision, action: parseAction(action) };
}
function parseMember(value: unknown): Member {
  const { id, name } = object(value);
  if (!uuid(id)) throw new MatchError('invalid');
  return { id, name: displayName(name) };
}
export function parseSession(value: unknown): Session {
  const { token } = object(value);
  if (!bearer(token)) throw new MatchError('invalid');
  return { ...parseMember(value), token };
}
export function parseMatch(value: unknown): Match {
  const { id, code, tide, ember, moves } = object(value);
  if (!uuid(id) || !Array.isArray(moves) || moves.length > 50) throw new MatchError('invalid');
  const events = moves.map((raw): Move => {
    const { version: revision, actor, action } = object(raw);
    if (!version(revision) || (actor !== 'tide' && actor !== 'ember')) throw new MatchError('invalid');
    return { version: revision, actor, action: parseAction(action) };
  });
  try { replay(events); } catch { throw new MatchError('invalid'); }
  if (!ember && events.length) throw new MatchError('invalid');
  return { id, code: invite(code), tide: parseMember(tide), ember: ember === null ? null : parseMember(ember), moves: events };
}
export function parseSummaries(value: unknown): Summary[] {
  if (!Array.isArray(value) || value.length > 20) throw new MatchError('invalid');
  return value.map((raw) => {
    const { id, opponent, phase, version: revision } = object(raw);
    if (!uuid(id) || !version(revision) || (phase !== 'waiting' && phase !== 'playing' && phase !== 'finished')) {
      throw new MatchError('invalid');
    }
    return { id, opponent: opponent === null ? null : displayName(opponent), phase, version: revision };
  });
}
export function seat(match: Match, id: string): Faction | null {
  return match.tide.id === id ? 'tide' : match.ember?.id === id ? 'ember' : null;
}
export function issueOf(error: unknown): Issue {
  return error instanceof MatchError ? error.issue : 'offline';
}
