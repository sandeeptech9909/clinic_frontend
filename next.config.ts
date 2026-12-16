import type { NextConfig } from "next";


const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Baseline CSP that needs no script nonces: no framing, no plugins, no <base> or form hijacking.
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'" },
  { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
];

const apiOrigin = (process.env.NEXT_PUBLIC_API_URL || "https://api.clinicturn.com").replace(/\/$/, "");

const nextConfig: NextConfig = {
  // End-to-end tests run their own desk next to the developer's, so they build into another folder.
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  devIndicators: false,
  async redirects() {
    // Keep `/` free of `redirect()` in a Server Component — that blocks prerender under cacheComponents.
    return [
      { source: "/", destination: "/login", permanent: false },
      // The dental lab desk opens on its cases.
      { source: "/dental-lab", destination: "/dental-lab/cases", permanent: false },
    ];
  },
  async rewrites() {
    return [{ source: "/backend/:path*", destination: `${apiOrigin}/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The sync call stays open for up to 50 s; the default 30 s would cut it where Next forwards /backend.
  experimental: { proxyTimeout: 70_000 },
  reactCompiler: true,

};

export default nextConfig;
