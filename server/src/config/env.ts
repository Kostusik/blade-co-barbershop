import 'dotenv/config';
import { z } from 'zod';

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().default(3100),
    CLIENT_URL: z.url().default('http://localhost:4500'),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),

    DB_HOST: z.string().min(1),
    DB_PORT: z.coerce.number().int().default(3306),
    DB_USER: z.string().min(1),
    DB_PASSWORD: z.string().default(''),
    DB_NAME: z.string().regex(/^\w+$/),
    DB_SSL: bool,
    DB_SSL_CA: z.string().default(''),

    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    ACCESS_TOKEN_TTL_MIN: z.coerce.number().int().positive().default(15),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().positive().default(7),

    SHOP_TIMEZONE: z.string().default('Europe/Kyiv'),
    SLOT_STEP_MIN: z.coerce.number().int().min(5).max(120).default(30),
    BOOKING_HORIZON_DAYS: z.coerce.number().int().min(1).max(180).default(30),
    CANCEL_WINDOW_HOURS: z.coerce.number().min(0).default(2),

    MAIL_MODE: z.enum(['console', 'ethereal', 'smtp']).default('console'),
    MAIL_FROM: z.string().default('Blade & Co. <hello@bladeandco.example>'),
    SMTP_HOST: z.string().default(''),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_USER: z.string().default(''),
    SMTP_PASSWORD: z.string().default(''),
  })
  .refine(
    (e) =>
      e.NODE_ENV !== 'production' ||
      !(e.JWT_ACCESS_SECRET.startsWith('change-me') || e.JWT_REFRESH_SECRET.startsWith('change-me')),
    { message: 'Replace the example JWT secrets before running in production' },
  );

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:\n' + z.prettifyError(parsed.error));
  process.exit(1);
}

export const env = parsed.data;
export const isProd = env.NODE_ENV === 'production';
