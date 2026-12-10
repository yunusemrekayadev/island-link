import {
  issueCodes, MatchError, object, parseMatch, parseSession, parseSummaries, type Issue, type Room,
} from '../domain/match';

export function endpoint(value: string, development: boolean): URL {
  let url: URL;
  try { url = new URL(value.trim()); }
  catch { throw new MatchError('configuration'); }
  const loopback = ['127.0.0.1', 'localhost', '10.0.2.2'].includes(url.hostname);
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/' ||
      (url.protocol !== 'https:' && !(development && loopback && url.protocol === 'http:'))) {
    throw new MatchError('configuration');
  }
  return url;
}

export function httpRoom(base: URL, fetcher: typeof fetch = fetch): Room {
  async function request(path: string, token: string | null, payload?: unknown, upstream?: AbortSignal) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    if (upstream?.aborted) cancel();
    upstream?.addEventListener('abort', cancel, { once: true });
    const timeout = setTimeout(cancel, 8500);
    try {
      const response = await fetcher(new URL(path, base).href, {
        method: payload === undefined ? 'GET' : 'POST',
        headers: {
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }),
        },
        body: payload === undefined ? undefined : JSON.stringify(payload),
        redirect: 'error',
        signal: controller.signal,
      });
      if (response.url && new URL(response.url).origin !== base.origin) throw new MatchError('offline');
      const value: unknown = await response.json();
      if (!response.ok) {
        const { issue } = object(value);
        if (typeof issue === 'string' && issueCodes.includes(issue as Issue)) throw new MatchError(issue as Issue);
        throw new MatchError('offline');
      }
      return value;
    } catch (error) {
      throw error instanceof MatchError ? error : new MatchError('offline');
    } finally {
      clearTimeout(timeout);
      upstream?.removeEventListener('abort', cancel);
    }
  }
  return {
    open: async (name) => parseSession(await request('v1/players', null, { name })),
    list: async (token, signal) => parseSummaries(await request('v1/matches', token, undefined, signal)),
    create: async (token, id) => parseMatch(await request('v1/matches', token, { id })),
    join: async (token, code) => parseMatch(await request('v1/join', token, { code })),
    read: async (token, id, signal) => parseMatch(await request('v1/matches/' + id, token, undefined, signal)),
    move: async (token, id, command) => parseMatch(await request('v1/matches/' + id + '/moves', token, command)),
  };
}
