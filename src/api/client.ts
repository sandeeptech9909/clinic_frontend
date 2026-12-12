import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { ZodType } from "zod";

/** Non-secret marker only — the real session token is HttpOnly from the API. */
const markerKey = "clinic-auth";
const legacyTokenKey = "clinic-token";

export function getApiBaseUrl() {
  const remote = (process.env.NEXT_PUBLIC_API_URL ?? "https://api.clinicturn.com").replace(/\/$/, "");
  // The browser calls this app, and Next forwards /backend to the API.
  if (typeof window !== "undefined") return "/backend";
  return remote;
}

/** True when a session marker exists (HttpOnly token is not readable from JS). */
export function getToken(): string | null {
  if (typeof document === "undefined") return null;

  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${markerKey}=([^;]+)`));
  if (match) return "1";

  // Legacy: migrate old readable token / localStorage into a marker only (API cookie is HttpOnly now).
  if (typeof window !== "undefined") {
    try {
      const legacyCookie = document.cookie.match(new RegExp(`(?:^|;\\s*)${legacyTokenKey}=([^;]+)`));
      const legacyToken = window.localStorage.getItem(legacyTokenKey);
      if (legacyCookie || legacyToken) {
        setToken("legacy");
        window.localStorage.removeItem(legacyTokenKey);
        window.localStorage.removeItem("clinic-session-cache");
        return "1";
      }
    } catch {}
  }

  return null;
}

/** Mark the SPA session; the API Set-Cookie HttpOnly token is the real credential. */
export function setToken(_token: string) {
  if (typeof document === "undefined") return;

  const maxAge = 60 * 60 * 24 * 7;
  const isSecure = typeof window !== "undefined" && window.location.protocol === "https:";
  document.cookie = `${markerKey}=1; path=/; max-age=${maxAge}; SameSite=Lax; ${isSecure ? "Secure;" : ""}`;
  // Strip any legacy readable session cookie.
  document.cookie = `${legacyTokenKey}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax;`;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(legacyTokenKey);
      window.localStorage.removeItem("clinic-session-cache");
    } catch {}
  }
}

/** Clear SPA marker and ask the API to clear the HttpOnly session cookie. */
/** Clear the local sign-in marker. `server: false` when the API already ended the session. */
export function clearToken(options: { server?: boolean } = {}) {
  if (typeof document !== "undefined") {
    document.cookie = `${markerKey}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax;`;
    document.cookie = `${legacyTokenKey}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax;`;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(legacyTokenKey);
      window.localStorage.removeItem("clinic-session-cache");
    } catch {}
    if (options.server !== false) void api.post("/auth/logout").catch(() => undefined);
  }
}

export const SIGN_OUT_FAILED = "Couldn't sign out: the server didn't answer. You are still signed in. Check the connection and try again.";

/**
 * Sign-out the person chose. Only the API can delete the HttpOnly session cookie, so wait for it.
 * If the call fails this throws and the person stays signed in, instead of seeing the login page
 * over a session that still works (Back or /app would open the desk again on a shared PC).
 */
export async function signOutOnServer() {
  await api.post("/auth/logout", undefined, { timeout: 10_000 });
  clearToken({ server: false });
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    /** Extra facts the API sends with some errors, e.g. payment links when a plan has ended. */
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}

function friendlyMessage(status: number) {
  if (status === 0) return "Can't reach the server. Check your internet connection and try again.";
  if (status === 401) return "Your session has ended. Please sign in again.";
  if (status === 403) return "You don't have access to this.";
  if (status === 404) return "We couldn't find what you were looking for.";
  if (status === 429) return "Too many attempts. Please wait a moment and try again.";
  if (status >= 500) return "Something went wrong on our side. Please try again.";
  return "That didn't work. Please check the details and try again.";
}

/**
 * A request that hangs (clinic Wi-Fi drops, a stalled hotspot) is ended and reported instead of
 * spinning forever. Slow calls (AI reading a report, register import, uploads) set their own.
 */
const REQUEST_TIMEOUT_MS = 30_000;
/** PDF and CSV downloads can take longer to build. */
const DOWNLOAD_TIMEOUT_MS = 60_000;

function isTimeout(error: AxiosError) {
  return error.code === "ECONNABORTED" || error.code === "ETIMEDOUT";
}

/** A read can simply be tried again; a save may or may not have reached the server. */
function timeoutMessage(method?: string) {
  return !method || method.toLowerCase() === "get"
    ? "The server is taking too long to answer. Check the connection and try again."
    : "The server is taking too long to answer. Your change may not be saved: refresh the page to check before trying again.";
}

export const api = axios.create({
  baseURL: getApiBaseUrl(),
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
  timeout: REQUEST_TIMEOUT_MS,
});

api.interceptors.request.use((config) => {
  if (config.responseType === "blob" && config.timeout === REQUEST_TIMEOUT_MS) config.timeout = DOWNLOAD_TIMEOUT_MS;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const data = error.response?.data;
    const status = error.response?.status ?? 0;
    if (isTimeout(error)) return Promise.reject(new ApiError(timeoutMessage(error.config?.method), 408, "timeout"));
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : friendlyMessage(status);
    const code = data && typeof data === "object" && "code" in data && typeof data.code === "string" ? data.code : undefined;
    const details =
      data && typeof data === "object" && "details" in data && data.details && typeof data.details === "object" ? (data.details as Record<string, unknown>) : undefined;
    return Promise.reject(new ApiError(message, status, code, details));
  },
);

/**
 * Query retry rule: try again after a network drop or a server error, but not after an answer
 * that won't change (not found, no access, bad input, too many requests, or a timeout we already
 * waited 30 s for). Those show their message at once instead of after ~7 s of loading.
 */
export function retryUnlessClientError(failureCount: number, error: unknown) {
  if (error instanceof ApiError && error.status >= 400 && error.status < 500) return false;
  return failureCount < 3;
}

export async function apiRequest<T>(config: AxiosRequestConfig, schema: ZodType<T>): Promise<T> {
  const response = await api.request<unknown>(config);
  const parsed = schema.safeParse(response.data);
  if (!parsed.success) {
    // The API and the desk disagree about a shape: a developer needs to know, the person does not.
    if (typeof window !== "undefined") {
      const { reportProblem } = await import("@/lib/report-problem");
      reportProblem({
        kind: "response",
        message: `${(config.method ?? "GET").toUpperCase()} ${config.url ?? ""} did not match the expected shape`,
        detail: parsed.error.issues.slice(0, 5).map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("; "),
      });
    }
    throw new ApiError("We got an unexpected response. Please refresh and try again.", response.status);
  }
  return parsed.data;
}
