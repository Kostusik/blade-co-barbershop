import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';
import { connectionOptions } from './pool.js';

// Resolves to server/migrations from both src/db and dist/db.
const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../migrations');

export async function migrate(): Promise<void> {
  const db = await mysql.createConnection({ ...connectionOptions, multipleStatements: true });
  try {
    await db.query(`CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4`);
    await db.query(`USE \`${env.DB_NAME}\``);
    await db.query(
      `CREATE TABLE IF NOT EXISTS schema_migrations (
         name VARCHAR(190) PRIMARY KEY,
         applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
       )`,
    );
    const [done] = await db.query<RowDataPacket[]>('SELECT name FROM schema_migrations');
    const applied = new Set(done.map((r) => r.name as string));
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      if (applied.has(file)) continue;
      await db.query(await readFile(path.join(dir, file), 'utf8'));
      await db.query('INSERT INTO schema_migrations (name) VALUES (?)', [file]);
      console.log(`Applied ${file}`);
    }
    console.log('Database is up to date.');
  } finally {
    await db.end();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  migrate().then(
    () => process.exit(0),
    (err) => {
      console.error('Migration failed:', err);
      process.exit(1);
    },
  );
}
