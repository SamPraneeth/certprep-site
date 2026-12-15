/** The API's reason when an exam version has retired (409, code exam-retired), or null for any other error. */
export function retiredReason(err: { status?: number; error?: { code?: string; message?: unknown } }): string | null {
  return err?.status === 409 && err.error?.code === 'exam-retired' && typeof err.error.message === 'string'
    ? err.error.message
    : null;
}

/** The API refused to save as a guest what was meant for the account, because the sign-in had ended. */
export function isSignedOut(err: { status?: number; error?: { code?: string } }): boolean {
  return err.status === 401 && err.error?.code === 'signed-out';
}
