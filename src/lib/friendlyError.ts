const TECHNICAL_ERROR_PATTERNS = [
  /row-level security/i,
  /violates/i,
  /pgrst/i,
  /postgres/i,
  /supabase/i,
  /schema cache/i,
  /relation\s+"?[\w.]+"?\s+does not exist/i,
  /column\s+"?[\w.]+"?\s+does not exist/i,
  /could not find the/i,
  /permission denied for/i,
  /syntax error/i,
  /jwt/i,
  /duplicate key/i,
  /foreign key/i,
  /null value in column/i,
  /invalid input syntax/i,
  /failed to fetch/i,
  /networkerror/i,
  /typeerror/i,
  /unexpected token/i,
  /status code 5\d\d/i,
];

export const WORKING_ON_IT_MESSAGE =
  "We're having trouble completing this right now. Our team is working on it — please try again in a moment.";

/**
 * Replaces raw Supabase, Postgres, RLS, or network errors with a calm,
 * user-friendly message while preserving intentional validation guidance.
 */
export function toFriendlyError(
  raw: unknown,
  fallback = WORKING_ON_IT_MESSAGE,
): string {
  const msg =
    typeof raw === "string"
      ? raw.trim()
      : raw && typeof raw === "object" && "message" in raw
        ? String((raw as { message?: unknown }).message ?? "").trim()
        : "";
  if (!msg) return fallback;
  if (TECHNICAL_ERROR_PATTERNS.some((re) => re.test(msg))) {
    return fallback;
  }
  return msg;
}
