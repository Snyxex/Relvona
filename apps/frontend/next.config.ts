import { createRequire } from "node:module";
import path from "node:path";
import type { NextConfig } from "next";

const require = createRequire(import.meta.url);
const socketClientReal = (() => {
  const pkgDir = path.dirname(require.resolve("socket.io-client/package.json"));
  const rel = path
    .relative(import.meta.dirname, path.join(pkgDir, "build/esm/index.js"))
    .replaceAll("\\", "/");
  return rel.startsWith(".") ? rel : `./${rel}`;
})();

const apiOrigins = (() => {
  try {
    const configured = new URL(
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080/api/v1",
    );
    const origins = new Set([configured.origin]);

    if (["localhost", "127.0.0.1"].includes(configured.hostname)) {
      for (const hostname of ["localhost", "127.0.0.1"]) {
        const loopback = new URL(configured.origin);
        loopback.hostname = hostname;
        origins.add(loopback.origin);
      }
    }

    return [...origins];
  } catch {
    return ["http://localhost:8080", "http://127.0.0.1:8080"];
  }
})();

const contentSecurityPolicy = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self'",
  "style-src-elem 'self'",
  "style-src-attr 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' ${apiOrigins.join(" ")} ws: wss:`,
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: contentSecurityPolicy },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  },
  ...(process.env.NODE_ENV === "production"
    ? [
        {
          key: "Strict-Transport-Security",
          value: "max-age=31536000; includeSubDomains",
        },
      ]
    : []),
];

const nextConfig: NextConfig = {
  output: "standalone",
  turbopack: {
    resolveAlias: {
      "socket.io-client": "./src/lib/lazy-socket-client.ts",
      "socket.io-client-real": socketClientReal,
    },
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
