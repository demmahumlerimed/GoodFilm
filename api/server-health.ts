/**
 * GoodFilm — streaming server health  (Vercel Edge Function)
 *
 * GET /api/server-health
 * Returns JSON: { checkedAt: string; servers: Record<ServerKey, "ok" | "down"> }
 *
 * Probes each embed server with a well-known title (Fight Club, TMDB 550).
 * "down" = DNS/network failure, timeout, 404, or a 5xx (incl. Cloudflare 52x
 * origin errors). 401/403/429 count as "ok": the host answers, it just
 * challenges bots, and a real browser gets through.
 *
 * Cached at the CDN for 10 min so probes don't run per visitor.
 */

import { SERVERS, type ServerKey } from "../src/constants/servers";

export const config = { runtime: "edge" };

type Health = "ok" | "down";

const PROBE_TIMEOUT_MS = 6000;

async function probe(url: string): Promise<Health> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      redirect: "follow",
      signal: controller.signal,
      headers: { "User-Agent": "Mozilla/5.0 (GoodFilm health check)" },
    });
    // Body isn't needed; release the connection.
    res.body?.cancel().catch(() => {});
    if (res.status < 400 || [401, 403, 429].includes(res.status)) return "ok";
    return "down";
  } catch {
    return "down";
  } finally {
    clearTimeout(timer);
  }
}

export default async function handler(): Promise<Response> {
  const results = await Promise.all(
    SERVERS.map(async (s) => [s.key, await probe(s.buildUrl({ type: "movie", tmdbId: 550 }))] as const)
  );
  const servers = Object.fromEntries(results) as Record<ServerKey, Health>;

  return new Response(JSON.stringify({ checkedAt: new Date().toISOString(), servers }), {
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "public, s-maxage=600, stale-while-revalidate=1800",
    },
  });
}
