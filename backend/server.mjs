import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { bearer, displayName, invite, MatchError, object, parseCommand, uuid } from '../src/domain/match.ts';
import { store } from './store.mjs';

const errorStatus = {
  invalid: 400, auth: 401, missing: 404, full: 409, waiting: 409, stale: 409,
  duplicate: 409, finished: 409, turn: 409, route: 422, taken: 422, harbor: 422,
  range: 422, pass: 422, busy: 503,
};

async function body(request) {
  if (request.headers['content-type']?.split(';')[0]?.trim() !== 'application/json') throw new MatchError('invalid');
  if (Number(request.headers['content-length'] ?? 0) > 4096) throw new MatchError('invalid');
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > 4096) throw new MatchError('invalid');
    chunks.push(chunk);
  }
  try { return object(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
  catch { throw new MatchError('invalid'); }
}

function throttle() {
  const entries = new Map();
  return (address) => {
    const now = Date.now();
    if (entries.size > 2048) {
      for (const [key, entry] of entries) {
        if (entry.until <= now) entries.delete(key);
      }
    }
    let entry = entries.get(address);
    if (!entry || entry.until <= now) {
      if (!entry && entries.size >= 4096) return false;
      entry = { until: now + 60_000, used: 0 };
      entries.set(address, entry);
    }
    entry.used += 1;
    return entry.used <= 60;
  };
}

export function api(repository) {
  const allowed = throttle();
  const server = createServer({ requestTimeout: 12_000, headersTimeout: 8_000 }, async (req, res) => {
    const reply = (status, payload) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff', ...(status === 400 ? { Connection: 'close' } : {}),
      });
      res.end(JSON.stringify(payload));
    };
    try {
      const path = req.url ?? '';
      if (req.method === 'GET' && path === '/health') return reply(200, { ok: true });
      if (req.method === 'POST' && (path === '/v1/players' || path === '/v1/join')) {
        if (!allowed(req.socket.remoteAddress ?? 'local')) return reply(429, { issue: 'busy' });
      }
      if (req.method === 'POST' && path === '/v1/players') {
        return reply(201, await repository.open(displayName((await body(req)).name)));
      }

      const token = req.headers.authorization?.match(/^Bearer (.*)$/)?.[1];
      if (!bearer(token)) throw new MatchError('auth');
      const player = await repository.authenticate(token);
      if (req.method === 'GET' && path === '/v1/matches') return reply(200, await repository.list(player));
      if (req.method === 'POST' && path === '/v1/matches') {
        const { id } = await body(req);
        if (!uuid(id)) throw new MatchError('invalid');
        return reply(201, await repository.create(player, id));
      }
      if (req.method === 'POST' && path === '/v1/join') {
        return reply(200, await repository.join(player, invite((await body(req)).code)));
      }
      const match = path.match(/^\/v1\/matches\/([^/]+)(\/moves)?$/);
      if (!match || !uuid(match[1])) throw new MatchError('missing');
      if (req.method === 'GET' && !match[2]) return reply(200, await repository.read(player, match[1]));
      if (req.method === 'POST' && match[2]) {
        return reply(200, await repository.move(player, match[1], parseCommand(await body(req))));
      }
      throw new MatchError('missing');
    } catch (error) {
      if (res.destroyed) return;
      if (error instanceof MatchError) return reply(errorStatus[error.issue] ?? 400, { issue: error.issue });
      console.error('Request failed.', error.code ?? error.name);
      return reply(503, { issue: 'offline' });
    }
  });
  return server;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const pool = new pg.Pool({
    connectionString: process.env.ISLAND_DATABASE_URL ?? 'postgresql://root@127.0.0.1:26282/island_link?sslmode=disable',
    max: 12, connectionTimeoutMillis: 3000, statement_timeout: 5000,
  });
  pool.on('error', (error) => console.error('Idle database connection closed.', error.code ?? error.name));
  const server = api(store(pool));
  server.listen(Number(process.env.ISLAND_PORT ?? 18820), process.env.ISLAND_HOST ?? '127.0.0.1', () => {
    console.log('Island Link API listening on port ' + server.address().port);
  });
  for (const event of ['SIGTERM', 'SIGINT']) {
    process.once(event, () => server.close(() => { void pool.end(); }));
  }
}
