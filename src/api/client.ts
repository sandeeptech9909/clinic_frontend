import axios, { AxiosError, type AxiosRequestConfig } from "axios";
import type { ZodType } from "zod";

const tokenKey = "clinic-token";

export function getApiBaseUrl() {
  const remote = (process.env.NEXT_PUBLIC_API_URL ?? "https://api.clinicturn.com").replace(/\/$/, "");
  // The browser calls this app, and Next forwards /backend to the API.
  // A direct browser call to the API is dropped when this page's origin is not on the API allow list, so the mail request never starts.
  if (typeof window !== "undefined") return "/backend";
  return remote;
}

/**
 * Read session token from browser cookie.
 * Includes legacy migration from localStorage if a previous session exists.
 */
export function getToken(): string | null {
  if (typeof document === "undefined") return null;

  // 1. Read from Cookie
  const match = document.cookie.match(new RegExp(`(?:^|;\\s*)${tokenKey}=([^;]+)`));
  if (match) {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  }

  // 2. Migration fallback: if token was stored in localStorage previously, migrate to cookie & remove
  if (typeof window !== "undefined") {
    try {
      const legacyToken = window.localStorage.getItem(tokenKey);
      if (legacyToken) {
        setToken(legacyToken);
        window.localStorage.removeItem(tokenKey);
        window.localStorage.removeItem("clinic-session-cache");
        return legacyToken;
      }
    } catch {}
  }

  return null;
}

/**
 * Store session token in browser cookie for 7 days (the token lifetime), , SameSite=Lax, Path=/.
 * Also purges localStorage to ensure no tokens remain in local storage.
 */
export function setToken(token: string) {
  if (typeof document === "undefined") return;

  const maxAge = 60 * 60 * 24 * 7; // 7 days in seconds, matching the token lifetime on the API
  const isSecure = typeof window !== "undefined" && window.location.protocol === "https:";
  document.cookie = `${tokenKey}=${encodeURIComponent(token)}; path=/; max-age=${maxAge}; SameSite=Lax; ${isSecure ? "Secure;" : ""}`;

  // Purge any legacy localStorage entries
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(tokenKey);
      window.localStorage.removeItem("clinic-session-cache");
    } catch {}
  }
}

/**
 * Remove session cookie and purge any residual caches.
 */
export function clearToken() {
  if (typeof document !== "undefined") {
    document.cookie = `${tokenKey}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax;`;
  }
  if (typeof window !== "undefined") {
    try {
      window.localStorage.removeItem(tokenKey);
      window.localStorage.removeItem("clinic-session-cache");
    } catch {}
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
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

export const api = axios.create({
  baseURL: getApiBaseUrl(),
  headers: { "Content-Type": "application/json" },
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) config.headers.set("Authorization", `Bearer ${token}`);
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error: AxiosError) => {
    const data = error.response?.data;
    const status = error.response?.status ?? 0;
    const message =
      data && typeof data === "object" && "error" in data && typeof data.error === "string"
        ? data.error
        : friendlyMessage(status);
    const code = data && typeof data === "object" && "code" in data && typeof data.code === "string" ? data.code : undefined;
    return Promise.reject(new ApiError(message, status, code));
  },
);

export async function apiRequest<T>(config: AxiosRequestConfig, schema: ZodType<T>): Promise<T> {
  const response = await api.request<unknown>(config);
  const parsed = schema.safeParse(response.data);
  if (!parsed.success) {
    throw new ApiError("We got an unexpected response. Please refresh and try again.", response.status);
  }
  return parsed.data;
}
