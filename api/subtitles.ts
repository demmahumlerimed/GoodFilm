/// <reference types="node" />
/**
 * GoodFilm — Subtitles proxy  (Vercel Edge Function)
 *
 * GET /api/subtitles?imdb=tt0137523&lang=en
 * GET /api/subtitles?imdb=tt0903747&season=1&episode=1&lang=en   (TV episode)
 *
 * Fetches the best-rated subtitle for a title from the official OpenSubtitles
 * REST API (licensed, free-tier API key — not a scrape), converts SRT → WebVTT
 * (the format <iframe> players like VidLink's `sub_file` param require), and
 * returns it directly as text/vtt so the client can hand the URL straight to
 * the player with no CORS hop.
 *
 * Requires the OPENSUBTITLES_API_KEY env var (https://www.opensubtitles.com/
 * free "Consumer" API plan). Returns 501 when it's unset — callers should
 * treat that the same as "no subtitles available" and fall back to the
 * player's own built-in subtitle menu.
 *
 * Cache-Control: s-maxage=86400 — a title's best subtitle rarely changes.
 */

export const config = { runtime: "edge" };

const OS_API = "https://api.opensubtitles.com/api/v1";
const USER_AGENT = "GoodFilm v1.0.0";

interface OSFile {
  file_id: number;
  file_name?: string;
}

interface OSSearchItem {
  attributes: {
    language?: string;
    download_count?: number;
    ratings?: number;
    files?: OSFile[];
  };
}

function srtToVtt(srt: string): string {
  const body = srt
    .replace(/\r+/g, "")
    .replace(/^﻿/, "")
    // SRT uses a comma for the ms separator; VTT requires a dot.
    .replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, "$1.$2");
  return `WEBVTT\n\n${body}`;
}

export default async function handler(request: Request): Promise<Response> {
  const apiKey = process.env.OPENSUBTITLES_API_KEY;
  if (!apiKey) {
    return new Response(JSON.stringify({ error: "OpenSubtitles not configured" }), {
      status: 501,
      headers: { "Content-Type": "application/json" },
    });
  }

  const { searchParams } = new URL(request.url);
  const imdb = (searchParams.get("imdb") || "").replace(/^tt/i, "");
  const lang = searchParams.get("lang") || "en";
  const season = searchParams.get("season");
  const episode = searchParams.get("episode");
  if (!/^\d+$/.test(imdb)) {
    return new Response(JSON.stringify({ error: "imdb param must be like tt1234567" }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  // For an episode, imdb is the show's id — search by parent_imdb_id + season/episode
  // instead of imdb_id, or OpenSubtitles returns movie-grade hits for the show itself.
  const idParam = season && episode ? `parent_imdb_id=${imdb}&season_number=${season}&episode_number=${episode}` : `imdb_id=${imdb}`;

  const headers = {
    "Api-Key": apiKey,
    "User-Agent": USER_AGENT,
    "Content-Type": "application/json",
  };

  try {
    const searchRes = await fetch(
      `${OS_API}/subtitles?${idParam}&languages=${encodeURIComponent(lang)}&order_by=download_count`,
      { headers }
    );
    if (!searchRes.ok) throw new Error(`OS search ${searchRes.status}`);
    const searchData = (await searchRes.json()) as { data?: OSSearchItem[] };
    const items = searchData.data ?? [];
    if (items.length === 0) {
      return new Response(JSON.stringify({ error: "No subtitles found" }), {
        status: 404,
        headers: { "Content-Type": "application/json" },
      });
    }

    const best = items
      .slice()
      .sort((a, b) => (b.attributes.download_count ?? 0) - (a.attributes.download_count ?? 0))[0];
    const fileId = best.attributes.files?.[0]?.file_id;
    if (!fileId) throw new Error("No file_id on best match");

    const downloadRes = await fetch(`${OS_API}/download`, {
      method: "POST",
      headers,
      body: JSON.stringify({ file_id: fileId }),
    });
    if (!downloadRes.ok) throw new Error(`OS download ${downloadRes.status}`);
    const downloadData = (await downloadRes.json()) as { link?: string };
    if (!downloadData.link) throw new Error("No download link");

    const fileRes = await fetch(downloadData.link);
    if (!fileRes.ok) throw new Error(`OS file ${fileRes.status}`);
    const srt = await fileRes.text();

    return new Response(srtToVtt(srt), {
      headers: {
        "Content-Type": "text/vtt; charset=utf-8",
        "Cache-Control": "public, s-maxage=86400, stale-while-revalidate=604800",
        "Access-Control-Allow-Origin": "*",
      },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }
}
