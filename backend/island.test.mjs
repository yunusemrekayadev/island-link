import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { test } from 'node:test';
import pg from 'pg';
import { replay } from '../src/domain/game.ts';
import { api } from './server.mjs';
import { store, transaction } from './store.mjs';

test('retries a serialized transaction on a fresh checkout and stops when the budget is exhausted', async () => {
  const errors = () => Object.assign(new Error('restart transaction'), { code: '40001' });
  const actions = [];
  let clients = 0;
  const pool = {
    async connect() {
      const id = ++clients;
      return {
        async query(sql) {
          actions.push([id, sql]);
          if (id === 1 && sql === 'COMMIT') throw errors();
        },
        release(discard) { assert.equal(discard, false); },
      };
    },
  };
  assert.equal(await transaction(pool, async () => 'committed', async () => {}), 'committed');
  assert.deepEqual(actions.map((pair) => pair[1]), [
    'BEGIN ISOLATION LEVEL SERIALIZABLE', 'COMMIT', 'ROLLBACK', 'BEGIN ISOLATION LEVEL SERIALIZABLE', 'COMMIT',
  ]);
  await assert.rejects(transaction(pool, async () => { throw errors(); }, async () => {}), { issue: 'busy' });
});

test('CockroachDB serializes seats and moves, deduplicates requests, and persists replay', {
  skip: process.env.ISLAND_LIVE_TEST !== '1', timeout: 60_000,
}, async (t) => {
  const pool = new pg.Pool({
    connectionString: process.env.ISLAND_DATABASE_URL ?? 'postgresql://root@127.0.0.1:26282/island_link?sslmode=disable',
    max: 8, connectionTimeoutMillis: 3000,
  });
  const id = randomUUID();
  const users = [];
  const servers = [];
  t.after(async () => {
    for (const app of servers) await new Promise((resolve) => app.close(resolve));
    try {
      await pool.query('DELETE FROM island_matches WHERE id = $1', [id]);
      await pool.query('DELETE FROM island_players WHERE id = ANY($1::UUID[])', [users]);
    } finally { await pool.end(); }
  });

  async function server() {
    const app = api(store(pool)).listen(0, '127.0.0.1');
    servers.push(app);
    await once(app, 'listening');
    return 'http://127.0.0.1:' + app.address().port;
  }
  const base = await server();
  const path = '/v1/matches/' + id;
  async function call(route, token, payload, origin = base) {
    const res = await fetch(origin + route, {
      method: payload === undefined ? 'GET' : 'POST',
      headers: { ...(token ? { Authorization: 'Bearer ' + token } : {}),
        ...(payload === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    return { status: res.status, json: await res.json() };
  }
  async function player(name) {
    const response = await call('/v1/players', null, { name });
    assert.equal(response.status, 201);
    users.push(response.json.id);
    return response.json;
  }
  const host = await player('Derya');
  const visitor = await player('Ümit');
  const third = await player('Rana');
  assert.equal((await call('/v1/matches')).status, 401);
  const first = await call('/v1/matches', host.token, { id });
  assert.equal(first.status, 201);
  assert.deepEqual((await call('/v1/matches', host.token, { id })).json, first.json);
  assert.equal(first.json.ember, null);
  const move = (actor, version, edge, commandId = randomUUID()) =>
    call(path + '/moves', actor.token, { id: commandId, version, action: { kind: 'build', edge } });
  assert.deepEqual((await move(host, 0, 'EF')).json, { issue: 'waiting' });
  const joining = await Promise.all([visitor, third].map((guest) =>
    call('/v1/join', guest.token, { code: first.json.code })));
  const winner = joining.findIndex(({ status }) => status === 200);
  assert.ok(winner >= 0);
  assert.deepEqual(joining.map(({ status }) => status).sort(), [200, 409]);
  const players = [visitor, third];
  const guest = players[winner];
  assert.equal((await call(path, players[1 - winner].token)).status, 404);
  assert.equal((await move(guest, 0, 'KL')).json.issue, 'turn');
  assert.equal((await move(host, 0, 'OP')).json.issue, 'range');

  const ticket = randomUUID();
  const repeated = await Promise.all([move(host, 0, 'EF', ticket), move(host, 0, 'EF', ticket)]);
  assert.deepEqual(repeated.map(({ status }) => status), [200, 200]);
  assert.equal(repeated[1].json.moves.length, 1);
  assert.deepEqual((await move(host, 0, 'EI', ticket)).json, { issue: 'duplicate' });
  const concurrent = await Promise.all([move(guest, 1, 'KL'), move(guest, 1, 'KL')]);
  assert.deepEqual(concurrent.map(({ status }) => status).sort(), [200, 409]);
  assert.equal(concurrent.find(({ status }) => status === 409).json.issue, 'stale');

  const finish = ['BF', 'KO', 'FG', 'OP', 'FJ'];
  for (const [index, edge] of finish.entries()) {
    const applied = await move(index % 2 ? guest : host, index + 2, edge);
    assert.equal(applied.status, 200, JSON.stringify(applied.json));
  }
  const separate = await server();
  const restored = (await call(path, guest.token, undefined, separate)).json;
  assert.equal(restored.moves.length, 7);
  assert.equal(replay(restored.moves).outcome, 'tide');
  assert.deepEqual((await call('/v1/matches', guest.token)).json, [
    { id, opponent: host.name, phase: 'finished', version: 7 },
  ]);
  assert.equal((await move(guest, 7, 'HL')).json.issue, 'finished');
});
