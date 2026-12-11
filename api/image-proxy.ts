/// <reference types="node" />
/**
 * GoodFilm — TMDB image proxy  (Vercel Edge Function)
 *
 * GET /api/image-proxy?path=<tmdb image path, e.g. /t/p/w300/xxxx.jpg>
 *
 * image.tmdb.org sends no Access-Control-Allow-Origin header, so a canvas
 * fetching it directly with crossOrigin="anonymous" fails outright — this
 * can't be worked around client-side. Serving the bytes from our own origin
 * instead makes the image same-origin, so the ambient color-extraction
 * canvas in colorExtract.ts never gets tainted and needs no CORS headers.
 *
 * Only `/t/p/...` paths are allowed, to keep this from proxying arbitrary
 * external images.
 */

export const config = { runtime: "edge" };

export default async function handler(request: Request): Promise<Response> {
  const { searchParams } = new URL(request.url);
  const path = searchParams.get("path");

  if (!path || !/^\/t\/p\/[^/]+\/[^/]+$/.test(path)) {
    return Response.json({ error: "invalid path" }, { status: 400 });
  }

  const upstream = await fetch(`https://image.tmdb.org${path}`);
  if (!upstream.ok || !upstream.body) {
    return Response.json({ error: "upstream fetch failed" }, { status: 502 });
  }

  return new Response(upstream.body, {
    status: 200,
    headers: {
      "Content-Type": upstream.headers.get("content-type") ?? "image/jpeg",
      "Access-Control-Allow-Origin": "*",
      "Cache-Control": "public, max-age=31536000, immutable",
    },
  });
}
