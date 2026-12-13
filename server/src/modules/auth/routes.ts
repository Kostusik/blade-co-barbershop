import bcrypt from 'bcrypt';
import { Router, type CookieOptions, type Response } from 'express';
import { rateLimit } from 'express-rate-limit';
import { z } from 'zod';
import { env, isProd } from '../../config/env.js';
import { isDuplicate, pool, row, run } from '../../db/pool.js';
import { conflict, unauthorized } from '../../lib/errors.js';
import { requireAuth } from '../../middleware/auth.js';
import { parse } from '../../middleware/validate.js';
import {
  issueRefreshToken,
  refreshTtlMs,
  revokeRefreshToken,
  rotateRefreshToken,
  signAccessToken,
  type Role,
} from './tokens.js';

interface User {
  id: number;
  name: string;
  email: string;
  phone: string;
  role: Role;
}

const COOKIE = 'refresh_token';
// The client calls the API through its own origin (dev proxy / Vercel rewrite), so Strict works everywhere.
const cookieOptions: CookieOptions = { httpOnly: true, sameSite: 'strict', secure: isProd, path: '/api/auth' };

const BCRYPT_ROUNDS = 12;
// Compared against when the email is unknown, so response time does not reveal registered emails.
const DUMMY_HASH = bcrypt.hashSync('unused-password', BCRYPT_ROUNDS);

const email = z.string().trim().toLowerCase().max(190).pipe(z.email('Enter a valid email, like name@example.com.'));

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name (at least 2 characters).').max(80, 'Use 80 characters or fewer.'),
  email,
  phone: z
    .string()
    .transform((v) => v.replace(/[\s()-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{10,15}$/, 'Enter a phone number with 10 to 15 digits.')),
  password: z
    .string()
    .min(8, 'Use at least 8 characters.')
    .refine((v) => Buffer.byteLength(v) <= 72, 'Use a shorter password.')
    .refine((v) => /\p{L}/u.test(v) && /\d/.test(v), 'Include at least one letter and one number.'),
});

const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) });

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  skip: () => env.NODE_ENV === 'test',
  message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Please try again in 15 minutes.' } },
});

const findUser = (id: number) => row<User>(pool, 'SELECT id, name, email, phone, role FROM users WHERE id = ?', [id]);

async function startSession(res: Response, user: User, refreshToken?: string) {
  const token = refreshToken ?? (await issueRefreshToken(user.id));
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: refreshTtlMs });
  res.json({ accessToken: signAccessToken(user.id, user.role), user });
}

export const authRouter = Router();

authRouter.post('/register', limiter, async (req, res) => {
  const { name, email, phone, password } = parse(registerSchema, req.body);
  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const { insertId } = await run(pool, 'INSERT INTO users (name, email, phone, password_hash) VALUES (?, ?, ?, ?)', [
    name,
    email,
    phone,
    passwordHash,
  ]).catch((err) => {
    if (!isDuplicate(err)) throw err;
    const message = 'An account with this email already exists. Log in instead.';
    throw conflict(message, 'EMAIL_TAKEN', { email: message });
  });
  res.status(201);
  await startSession(res, { id: insertId, name, email, phone, role: 'client' });
});

authRouter.post('/login', limiter, async (req, res) => {
  const input = parse(loginSchema, req.body);
  const found = await row<User & { password_hash: string }>(
    pool,
    'SELECT id, name, email, phone, role, password_hash FROM users WHERE email = ?',
    [input.email],
  );
  const valid = await bcrypt.compare(input.password, found?.password_hash ?? DUMMY_HASH);
  if (!found || !valid) throw unauthorized('Wrong email or password.', 'BAD_CREDENTIALS');

  const { password_hash: _, ...user } = found;
  await startSession(res, user);
});

authRouter.post('/refresh', async (req, res) => {
  const current = req.cookies?.[COOKIE] as string | undefined;
  // 204 rather than 401: a visitor without a session is not an error.
  if (!current) return void res.status(204).end();
  try {
    const { userId, token } = await rotateRefreshToken(current);
    const user = await findUser(userId);
    if (!user) throw unauthorized();
    await startSession(res, user, token);
  } catch (err) {
    res.clearCookie(COOKIE, cookieOptions);
    throw err;
  }
});

authRouter.post('/logout', async (req, res) => {
  const current = req.cookies?.[COOKIE] as string | undefined;
  if (current) await revokeRefreshToken(current);
  res.clearCookie(COOKIE, cookieOptions).status(204).end();
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const user = await findUser(req.user!.id);
  if (!user) throw unauthorized();
  res.json(user);
});
