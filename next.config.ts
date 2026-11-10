import type { NextConfig } from "next";


const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const apiOrigin = (process.env.NEXT_PUBLIC_API_URL || "https://api.clinicturn.com").replace(/\/$/, "");

const nextConfig: NextConfig = {
  devIndicators: false,
  async redirects() {
    // Keep `/` free of `redirect()` in a Server Component — that blocks prerender under cacheComponents.
    return [{ source: "/", destination: "/login", permanent: false }];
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
  reactCompiler: true,

};

export default nextConfig;
