// Calm, actionable copy for end users — never show a raw error/exception
// string directly. Mirrors the intent of the Flutter app's friendly_error.dart.

export function humanizeError(cause: unknown): string {
  const raw = extractMessage(cause);
  const lower = raw.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'That email or password is incorrect.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Please confirm your email before signing in.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'An account with that email already exists.';
  }
  if (lower.includes('network') || lower.includes('failed to fetch')) {
    return 'Could not reach Academia. Check your connection and try again.';
  }
  if (lower.includes('jwt') || lower.includes('session')) {
    return 'Your session expired. Please sign in again.';
  }
  if (lower.includes('permission') || lower.includes('rls') || lower.includes('row-level security')) {
    return "You don't have permission to do that.";
  }

  return 'Something went wrong. Please try again.';
}

function extractMessage(cause: unknown): string {
  if (!cause) return '';
  if (typeof cause === 'string') return cause;
  if (cause instanceof Error) return cause.message;
  if (typeof cause === 'object' && cause !== null && 'message' in cause) {
    const message = (cause as { message?: unknown }).message;
    if (typeof message === 'string') return message;
  }
  return String(cause);
}
