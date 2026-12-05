import type { MediaType } from "../types";

export type ServerKey =
  | "vidlinkpro" | "vidfastpro" | "twoembed" | "embedmaster" | "111movies"
  | "superembed";

export type ServerConfig = {
  key: ServerKey;
  label: string;
  buildUrl: (args: {
    type: MediaType;
    tmdbId: number | string;
    season?: number;
    episode?: number;
  }) => string;
};

// SERVERS[0] is the default everywhere. Every host a server loads or redirects
// to must also be in vercel.json's CSP frame-src, or the browser blocks the frame.
// Removed 2026-12 (domains dead: NXDOMAIN / SERVFAIL / parked): videasy,
// streamvault, embedsu, autoembed, vidking, vidsrcxyz, vidsrcicu.
export const SERVERS: ServerConfig[] = [
  // ── Tier 1: verified working ──────────────────────────────────────────────
  {
    key: "vidlinkpro",
    label: "Vidlink Pro — Default",
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}`
        : `https://vidlink.pro/movie/${tmdbId}`,
  },
  {
    key: "vidfastpro",
    label: "VidFast Pro",
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://vidfast.vc/tv/${tmdbId}/${season}/${episode}`
        : `https://vidfast.vc/movie/${tmdbId}`,
  },
  {
    key: "twoembed",
    label: "2Embed",
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://www.2embed.stream/embed/tv/${tmdbId}/${season}/${episode}`
        : `https://www.2embed.stream/embed/movie/${tmdbId}`,
  },
  {
    key: "embedmaster",
    label: "EmbedMaster",
    // Redirects to embdmstrplayer.com
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://embedmaster.link/tv/${tmdbId}/${season}/${episode}`
        : `https://embedmaster.link/movie/${tmdbId}`,
  },

  // ── Tier 2: unverified ────────────────────────────────────────────────────
  {
    key: "111movies",
    label: "111movies",
    // Redirects to player.vidmario.net
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://111movies.net/tv/${tmdbId}/${season}/${episode}?autoplay=1`
        : `https://111movies.net/movie/${tmdbId}?autoplay=1`,
  },

  // ── Tier 3: production-blocked ────────────────────────────────────────────
  // SuperEmbed: renders "This content is blocked. Contact the site owner to fix the issue." in production
  {
    key: "superembed",
    label: "SuperEmbed",
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://multiembed.mov/?video_id=${tmdbId}&tmdb=1&s=${season}&e=${episode}`
        : `https://multiembed.mov/?video_id=${tmdbId}&tmdb=1`,
  },
];
