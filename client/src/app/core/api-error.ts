import { HttpErrorResponse } from '@angular/common/http';

export interface ApiError {
  code: string;
  message: string;
  fields: Record<string, string>;
}

/** Turns anything thrown by an HTTP call into a message that can be shown as is. */
export function toApiError(err: unknown): ApiError {
  // resource() wraps non-Error rejections and keeps the original in `cause`.
  const source = err instanceof HttpErrorResponse ? err : (err as { cause?: unknown } | null)?.cause;
  if (source instanceof HttpErrorResponse) {
    const body = source.error?.error;
    if (typeof body?.message === 'string') {
      return { code: body.code, message: body.message, fields: body.fields ?? {} };
    }
    if (source.status === 0 || source.status >= 500) {
      return {
        code: 'OFFLINE',
        message: 'We could not reach the server. Check your connection and try again.',
        fields: {},
      };
    }
  }
  return { code: 'UNKNOWN', message: 'Something went wrong. Please try again.', fields: {} };
}
