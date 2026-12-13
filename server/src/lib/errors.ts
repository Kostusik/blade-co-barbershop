/** An error that is safe to show to the API consumer. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields?: Record<string, string>,
  ) {
    super(message);
  }
}

export const badRequest = (message: string, code = 'BAD_REQUEST') => new HttpError(400, code, message);
export const unauthorized = (message = 'Please log in to continue.', code = 'UNAUTHORIZED') =>
  new HttpError(401, code, message);
export const forbidden = () => new HttpError(403, 'FORBIDDEN', 'You do not have access to this page.');
export const notFound = (what: string) => new HttpError(404, 'NOT_FOUND', `${what} was not found.`);
export const conflict = (message: string, code = 'CONFLICT', fields?: Record<string, string>) =>
  new HttpError(409, code, message, fields);
