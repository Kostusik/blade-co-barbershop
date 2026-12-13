import { z } from 'zod';
import { HttpError } from '../lib/errors.js';

/** Parses untrusted input or throws a 422 with one message per field. */
export function parse<T extends z.ZodType>(schema: T, input: unknown): z.output<T> {
  const result = schema.safeParse(input);
  if (result.success) return result.data;

  const fields: Record<string, string> = {};
  for (const issue of result.error.issues) {
    fields[issue.path.join('.') || 'form'] ??= issue.message;
  }
  throw new HttpError(422, 'VALIDATION', 'Please check the highlighted fields.', fields);
}

export const idParam = (value: unknown) =>
  parse(z.object({ id: z.coerce.number().int().positive() }), { id: value }).id;

export const isoDay = z.iso.date('Use the YYYY-MM-DD format.');
