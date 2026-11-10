import { NextResponse, type NextRequest } from "next/server";

/**
 * Every browser call reaches the API through the /backend rewrite, so the API would see this server's
 * address for all clinics and rate-limit them together. Pass the visitor's real IP with a shared secret
 * the browser never sees. On Vercel, x-forwarded-for is set by the platform, so a visitor cannot fake it.
 */
export function proxy(request: NextRequest) {
  const secret = process.env.PROXY_SHARED_SECRET?.trim();
  const headers = new Headers(request.headers);
  // Never let a browser send these itself.
  headers.delete("x-clinicturn-client-ip");
  headers.delete("x-clinicturn-proxy-secret");
  const visitor = request.headers.get("x-real-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (secret && visitor) {
    headers.set("x-clinicturn-client-ip", visitor);
    headers.set("x-clinicturn-proxy-secret", secret);
  }
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/backend/:path*"],
};
