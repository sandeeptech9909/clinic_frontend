import { ApiError } from "@/api/client";

/** How the sign-in pages show a failed request: the words, and whether it is "wait" rather than "wrong". */
export type AuthProblem = { message: string; tone: "error" | "warning" };

/**
 * Turns a failed sign-in or signup request into words a receptionist understands. The server's own
 * sentence is kept when it is already written for people; status codes and raw schema text are not.
 */
export function authProblem(reason: unknown, fallback: string, what: "sign-in" | "signup" = "sign-in"): AuthProblem {
  if (!(reason instanceof ApiError)) return { message: fallback, tone: "error" };
  if (reason.status === 429) {
    return {
      message:
        what === "sign-in"
          ? "Too many sign-in attempts. For your safety, wait about 10 minutes and try again, or reset your password."
          : "Too many tries from this network. Wait a few minutes and try again.",
      tone: "warning",
    };
  }
  if (reason.status === 0) return { message: "Can't reach ClinicTurn. Check your internet connection and try again.", tone: "warning" };
  if (reason.status === 408) return { message: reason.message, tone: "warning" };
  if (reason.status >= 500) return { message: "Something went wrong on our side. Please try again in a minute.", tone: "warning" };
  // Schema errors from the API ("body/email must match format…") are for developers, not people.
  if (reason.status === 400 && /^(body|querystring|params)\b|must (match|have|be)/i.test(reason.message)) {
    return { message: fallback, tone: "error" };
  }
  return { message: reason.message || fallback, tone: "error" };
}

/** A work email as the API accepts it: something@domain.tld, at most 254 characters. */
export function emailIssue(value: string, empty = "Enter your work email."): string | null {
  const email = value.trim();
  if (!email) return empty;
  if (/\s/.test(email)) return "An email address has no spaces.";
  if (!email.includes("@")) return "An email address needs an @, like name@clinic.com.";
  if (email.length > 254) return "That email address is too long.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) return "Enter a full email address, like name@clinic.com.";
  return null;
}
