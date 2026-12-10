import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { play, replay } from '../src/domain/game.ts';
import { MatchError } from '../src/domain/match.ts';

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const inviteCode = () => Array.from({ length: 10 }, () => alphabet[randomInt(alphabet.length)]).join('');
const digest = (token) => createHash('sha256').update(token).digest('hex');

export async function transaction(pool, operation, pause = delay) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const client = await pool.connect();
    let discard = false;
    try {
      await client.query('BEGIN ISOLATION LEVEL SERIALIZABLE');
      const result = await operation(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      try { await client.query('ROLLBACK'); } catch { discard = true; }
      if (error.code === '40003') throw new MatchError('busy');
      if (error.code !== '40001') throw error;
      if (attempt === 4) throw new MatchError('busy');
    } finally {
      client.release(discard);
    }
    await pause(15 * 2 ** attempt + randomInt(15));
  }
  throw new MatchError('busy');
}

async function byId(client, id, lock = false) {
  const result = await client.query('SELECT * FROM island_matches WHERE id = $1' + (lock ? ' FOR UPDATE' : ''), [id]);
  if (!result.rows[0]) throw new MatchError('missing');
  return result.rows[0];
}

function factionFor(row, player) {
  if (row.tide_id === player) return 'tide';
  if (row.ember_id === player) return 'ember';
  throw new MatchError('missing');
}

async function events(client, row) {
  const { rows } = await client.query(
    'SELECT version, actor_id, action FROM island_moves WHERE match_id = $1 ORDER BY version', [row.id],
  );
  return rows.map((event) => ({
    version: event.version, actor: factionFor(row, event.actor_id), action: event.action,
  }));
}

async function snapshot(client, row) {
  const { rows } = await client.query('SELECT id, name FROM island_players WHERE id IN ($1, $2)', [
    row.tide_id, row.ember_id,
  ]);
  return {
    id: row.id, code: row.code, tide: rows.find((member) => member.id === row.tide_id),
    ember: rows.find((member) => member.id === row.ember_id) ?? null,
    moves: await events(client, row),
  };
}

export function store(pool) {
  return {
    async open(name) {
      const id = randomUUID();
      const token = randomBytes(32).toString('hex');
      await pool.query('INSERT INTO island_players (id, name, token_digest) VALUES ($1, $2, $3)', [id, name, digest(token)]);
      return { id, name, token };
    },

    async authenticate(token) {
      const { rows } = await pool.query('SELECT id FROM island_players WHERE token_digest = $1', [digest(token)]);
      if (!rows[0]) throw new MatchError('auth');
      return rows[0].id;
    },

    async list(player) {
      const { rows } = await pool.query(
        'SELECT m.id, m.version, other.name AS opponent, m.ember_id, m.outcome ' +
        'FROM island_matches m LEFT JOIN island_players other ' +
        'ON other.id = CASE WHEN m.tide_id = $1 THEN m.ember_id ELSE m.tide_id END ' +
        'WHERE m.tide_id = $1 OR m.ember_id = $1 ORDER BY m.updated_at DESC, m.id LIMIT 20', [player],
      );
      return rows.map(({ id, version, opponent, ember_id: guest, outcome }) => ({
        id, version, opponent, phase: outcome ? 'finished' : guest ? 'playing' : 'waiting',
      }));
    },

    async create(player, id) {
      for (let attempt = 0; attempt < 4; attempt += 1) {
        try {
          return await transaction(pool, async (client) => {
            await client.query(
              'INSERT INTO island_matches (id, code, tide_id) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING',
              [id, inviteCode(), player],
            );
            const row = await byId(client, id);
            if (row.tide_id !== player) throw new MatchError('missing');
            return snapshot(client, row);
          });
        } catch (error) {
          if (error.code !== '23505') throw error;
        }
      }
      throw new MatchError('busy');
    },

    async join(player, code) {
      return transaction(pool, async (client) => {
        const { rows } = await client.query('SELECT * FROM island_matches WHERE code = $1 FOR UPDATE', [code]);
        const row = rows[0];
        if (!row) throw new MatchError('missing');
        if (player === row.tide_id || player === row.ember_id) return snapshot(client, row);
        if (row.ember_id) throw new MatchError('full');
        await client.query('UPDATE island_matches SET ember_id = $1, updated_at = now() WHERE id = $2', [player, row.id]);
        return snapshot(client, { ...row, ember_id: player });
      });
    },

    async read(player, id) {
      return transaction(pool, async (client) => {
        const row = await byId(client, id);
        factionFor(row, player);
        return snapshot(client, row);
      });
    },

    async move(player, id, command) {
      return transaction(pool, async (client) => {
        const row = await byId(client, id, true);
        const actor = factionFor(row, player);
        const previous = await client.query(
          'SELECT version, action FROM island_moves WHERE match_id = $1 AND actor_id = $2 AND command_id = $3',
          [id, player, command.id],
        );
        if (previous.rows[0]) {
          const { version, action } = previous.rows[0];
          if (version !== command.version + 1 || action.kind !== command.action.kind || action.edge !== command.action.edge) {
            throw new MatchError('duplicate');
          }
          return snapshot(client, row);
        }
        if (!row.ember_id) throw new MatchError('waiting');
        if (row.version !== command.version) throw new MatchError('stale');
        const history = await events(client, row);
        const board = replay(history);
        if (board.version !== row.version) throw new Error('Match version does not match events');
        const next = play(board, actor, command.action);
        if (!next.ok) throw new MatchError(next.error);
        await client.query(
          'INSERT INTO island_moves (match_id, version, actor_id, command_id, action) VALUES ($1, $2, $3, $4, $5)',
          [id, next.board.version, player, command.id, command.action],
        );
        await client.query(
          'UPDATE island_matches SET version = $1, outcome = $2, updated_at = now() WHERE id = $3',
          [next.board.version, next.board.outcome, id],
        );
        return snapshot(client, row);
      });
    },
  };
}
