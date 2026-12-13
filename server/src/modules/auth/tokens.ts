import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env.js';
import { pool, row, run, transaction, type Db } from '../../db/pool.js';
import { unauthorized } from '../../lib/errors.js';

export type Role = 'client' | 'admin';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');
const expired = (code = 'SESSION_EXPIRED') => unauthorized('Your session has expired. Please log in again.', code);

/** Two tabs may refresh with the same cookie at once; within this window that is not treated as theft. */
const REUSE_GRACE_MS = 30_000;

export const refreshTtlMs = env.REFRESH_TOKEN_TTL_DAYS * 24 * 3600 * 1000;

export const signAccessToken = (id: number, role: Role) =>
  jwt.sign({ role }, env.JWT_ACCESS_SECRET, { subject: String(id), expiresIn: env.ACCESS_TOKEN_TTL_MIN * 60 });

export function verifyAccessToken(token: string): { id: number; role: Role } {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    return { id: Number(payload.sub), role: payload.role as Role };
  } catch {
    throw expired('TOKEN_EXPIRED');
  }
}

export async function issueRefreshToken(userId: number, db: Db = pool): Promise<string> {
  const token = jwt.sign({}, env.JWT_REFRESH_SECRET, {
    subject: String(userId),
    jwtid: randomUUID(),
    expiresIn: refreshTtlMs / 1000,
  });
  await run(db, 'DELETE FROM refresh_tokens WHERE user_id = ? AND expires_at < UTC_TIMESTAMP()', [userId]);
  await run(db, 'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)', [
    userId,
    hash(token),
    new Date(Date.now() + refreshTtlMs),
  ]);
  return token;
}

/** Swaps a refresh token for a new one. Replaying an old token ends every session of that user. */
export async function rotateRefreshToken(token: string): Promise<{ userId: number; token: string }> {
  let userId: number;
  try {
    const payload = jwt.verify(token, env.JWT_REFRESH_SECRET, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    userId = Number(payload.sub);
  } catch {
    throw expired();
  }

  const next = await transaction(async (tx) => {
    const stored = await row<{ id: number; rotated_at: Date | null }>(
      tx,
      'SELECT id, rotated_at FROM refresh_tokens WHERE token_hash = ? FOR UPDATE',
      [hash(token)],
    );
    if (!stored) return null;
    if (stored.rotated_at && Date.now() - stored.rotated_at.getTime() > REUSE_GRACE_MS) {
      await run(tx, 'DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
      return null;
    }
    if (!stored.rotated_at) {
      await run(tx, 'UPDATE refresh_tokens SET rotated_at = ? WHERE id = ?', [new Date(), stored.id]);
    }
    return issueRefreshToken(userId, tx);
  });

  if (!next) throw expired();
  return { userId, token: next };
}

export const revokeRefreshToken = (token: string) =>
  run(pool, 'DELETE FROM refresh_tokens WHERE token_hash = ?', [hash(token)]);
