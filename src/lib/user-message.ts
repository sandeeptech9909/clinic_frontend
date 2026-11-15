import { ApiError } from "@/api/client";

export const GENERIC_PROBLEM = "Something went wrong. Please try again. Our team has been told.";

/** Words that only mean something to a developer. Such text is never shown at the desk. */
const TECHNICAL =
  /(status code|network error|failed to fetch|typeerror|referenceerror|syntaxerror|rangeerror|cannot read|is not a function|is not defined|undefined|\bnull\b|zod|unexpected token|json|econn|etimedout|timeout of \d+ms|mongo|e11000|stack|internal server|\bat \S+ \(|expected .* received|invalid_type|axioserror|chunk ?load|hydration)/i;

export function isTechnical(message: string) {
  return TECHNICAL.test(message) || message.length > 240;
}

/**
 * The sentence to show a person for any error. Messages the API wrote for people pass through;
 * anything technical becomes a plain sentence (and the caller reports the original).
 */
export function userMessage(error: unknown, fallback = GENERIC_PROBLEM): { text: string; technical: string | null } {
  if (typeof error === "string") return isTechnical(error) ? { text: fallback, technical: error } : { text: error, technical: null };
  if (error instanceof ApiError) {
    return isTechnical(error.message) ? { text: fallback, technical: `${error.status}: ${error.message}` } : { text: error.message, technical: null };
  }
  if (error instanceof Error) return { text: fallback, technical: `${error.name}: ${error.message}` };
  return { text: fallback, technical: error ? String(error).slice(0, 300) : null };
}
