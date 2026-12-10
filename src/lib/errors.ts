/** An error whose message is safe to show to the user. */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status = 400,
  ) {
    super(message);
  }
}

export const forbidden = (msg = 'You do not have permission to do that.') => new AppError('forbidden', msg, 403);
export const notFound = (msg = 'Not found.') => new AppError('not_found', msg, 404);
export const invalid = (msg: string) => new AppError('invalid', msg, 400);
export const conflict = (msg: string) => new AppError('conflict', msg, 409);

export type ActionResult<T = undefined> =
  | { ok: true; data?: T; message?: string }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

/** Map an unknown error to an ActionResult, never leaking internals. */
export function toActionError(e: unknown): { ok: false; error: string } {
  if (e instanceof AppError) return { ok: false, error: e.message };
  // Redirects/notFound thrown by Next must propagate
  if (e && typeof e === 'object' && 'digest' in e && String((e as { digest: unknown }).digest).startsWith('NEXT_')) throw e;
  console.error('[unhandled]', e);
  return { ok: false, error: 'Something went wrong. Please try again.' };
}
