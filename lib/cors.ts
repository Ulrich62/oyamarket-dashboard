import type { NextRequest } from "next/server";

/**
 * CORS for the public storefront API.
 * Only known storefront origins are reflected (no credentials: these routes use no cookies).
 * Extra origins can be added with ALLOWED_ORIGINS (comma-separated).
 */
const DEFAULT_ORIGINS = [
  "https://oyamarket.shop",
  "https://www.oyamarket.shop",
  "http://localhost:3000",
  "http://localhost:3001",
];

// Preview deployments of the storefront project (team-scoped hostname)
const PREVIEW_ORIGIN = /^https:\/\/oyamarket-[a-z0-9]+-laurins-projects-ba401121\.vercel\.app$/;

function allowedOrigins(): string[] {
  const extra = (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((o) => o.trim().replace(/\/$/, ""))
    .filter(Boolean);
  return [...DEFAULT_ORIGINS, ...extra];
}

export function publicCorsHeaders(req: NextRequest, methods = "GET, OPTIONS"): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": methods,
    "Access-Control-Allow-Headers": "Content-Type",
    Vary: "Origin",
  };
  const origin = req.headers.get("origin");
  if (origin && (allowedOrigins().includes(origin) || PREVIEW_ORIGIN.test(origin))) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}
