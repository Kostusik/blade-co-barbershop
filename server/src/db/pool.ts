import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { env } from '../config/env.js';

export const connectionOptions = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  // All DATETIME columns hold UTC; DATE columns are shop-local calendar days kept as plain strings.
  timezone: 'Z',
  dateStrings: ['DATE'] as Array<'DATE'>,
  decimalNumbers: true,
  ssl: env.DB_SSL
    ? { rejectUnauthorized: true, ...(env.DB_SSL_CA && { ca: env.DB_SSL_CA.replace(/\\n/g, '\n') }) }
    : undefined,
};

export const pool: Pool = mysql.createPool({
  ...connectionOptions,
  database: env.DB_NAME,
  connectionLimit: 10,
});

// Column defaults use CURRENT_TIMESTAMP, which follows the session time zone.
pool.on('connection', (connection) => {
  connection.query("SET time_zone = '+00:00'");
});

export type Db = Pool | PoolConnection;

export async function rows<T>(db: Db, sql: string, params: unknown[] = []): Promise<T[]> {
  const [result] = await db.query<RowDataPacket[]>(sql, params);
  return result as T[];
}

export async function row<T>(db: Db, sql: string, params: unknown[] = []): Promise<T | undefined> {
  return (await rows<T>(db, sql, params))[0];
}

export async function run(db: Db, sql: string, params: unknown[] = []): Promise<ResultSetHeader> {
  const [result] = await db.query<ResultSetHeader>(sql, params);
  return result;
}

const isDeadlock = (err: unknown) => (err as { code?: string }).code === 'ER_LOCK_DEADLOCK';

/**
 * Runs `fn` in a transaction. READ COMMITTED makes every read after a row lock
 * see what the previous lock holder committed, which the booking flow relies on.
 */
export async function transaction<T>(fn: (tx: PoolConnection) => Promise<T>, retries = 2): Promise<T> {
  const tx = await pool.getConnection();
  try {
    await tx.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await tx.beginTransaction();
    const result = await fn(tx);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback();
    if (!isDeadlock(err) || retries === 0) throw err;
  } finally {
    tx.release();
  }
  return transaction(fn, retries - 1);
}

export const isDuplicate = (err: unknown) => (err as { code?: string }).code === 'ER_DUP_ENTRY';
