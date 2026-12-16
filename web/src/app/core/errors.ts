/** The API's reason when an exam version has retired (409, code exam-retired), or null for any other error. */
export function retiredReason(err: { status?: number; error?: { code?: string; message?: unknown } }): string | null {
  return err?.status === 409 && err.error?.code === 'exam-retired' && typeof err.error.message === 'string'
    ? err.error.message
    : null;
}

/** The API answered 401: the sign-in has ended (the API restarted, or 12 hours passed). */
export function isSignedOut(err: { status?: number }): boolean {
  return err?.status === 401;
}
