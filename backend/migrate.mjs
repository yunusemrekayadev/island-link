import { readFile } from 'node:fs/promises';
import pg from 'pg';

const url = new URL(process.env.ISLAND_DATABASE_URL ?? 'postgresql://root@127.0.0.1:26282/island_link?sslmode=disable');
const name = url.pathname.slice(1);
if (!/^[a-z][a-z0-9_]{0,47}$/.test(name)) throw new Error('Invalid database name');

const root = new URL(url);
root.pathname = '/defaultdb';
const admin = new pg.Client({ connectionString: root.href });
try {
  await admin.connect();
  await admin.query('CREATE DATABASE IF NOT EXISTS "' + name + '"');
} finally {
  await admin.end();
}
const db = new pg.Client({ connectionString: url.href });
try {
  await db.connect();
  const sql = await readFile(new URL('./migrations/001_initial.sql', import.meta.url), 'utf8');
  // Each idempotent schema change can resume after an interruption.
  for (const statement of sql.split(';').map((part) => part.trim()).filter(Boolean)) {
    await db.query(statement);
  }
  console.log('Island Link schema ready.');
} finally {
  await db.end();
}
