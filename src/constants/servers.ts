import type { MediaType } from "../types";

export type ServerKey =
  | "vidlinkpro" | "vidfastpro" | "embedmaster" | "111movies"
  | "superembed";

export type ServerConfig = {
  key: ServerKey;
  label: string;
  /** Compact name for chips and the mobile picker */
  short: string;
  /** Shown as pills in the server picker */
  badges: string[];
  buildUrl: (args: {
    type: MediaType;
    tmdbId: number | string;
    season?: number;
    episode?: number;
    /** Direct VTT subtitle URL — only VidLink's `sub_file` param honors this. */
    subUrl?: string;
    subLabel?: string;
  }) => string;
};

// Vidlink player options (documented on vidlink.pro): amber theme to match the
// app, no title overlay (our chrome shows it), poster while loading, autoplay.
const VIDLINK_PARAMS =
  "primaryColor=e8a020&secondaryColor=9a8e7a&iconColor=ede8de&title=false&poster=true&autoplay=true";

// SERVERS[0] is the default everywhere. Every host a server loads or redirects
// to must also be in vercel.json's CSP frame-src, or the browser blocks the frame.
// Removed 2026-12 (domains dead: NXDOMAIN / SERVFAIL / parked): videasy,
// streamvault, embedsu, autoembed, vidking, vidsrcxyz, vidsrcicu.
// Removed 2026-12 (ads): twoembed (2embed.stream).
export const SERVERS: ServerConfig[] = [
  // ── Tier 1: verified working ──────────────────────────────────────────────
  {
    key: "vidlinkpro",
    label: "Vidlink Pro — Default",
    short: "VidLink",
    badges: ["HD", "Subs"],
    buildUrl: ({ type, tmdbId, season, episode, subUrl, subLabel }) => {
      const subParams = subUrl
        ? `&sub_file=${encodeURIComponent(subUrl)}&sub_label=${encodeURIComponent(subLabel || "English")}`
        : "";
      return type === "tv"
        ? `https://vidlink.pro/tv/${tmdbId}/${season}/${episode}?${VIDLINK_PARAMS}${subParams}`
        : `https://vidlink.pro/movie/${tmdbId}?${VIDLINK_PARAMS}${subParams}`;
    },
  },
  {
    key: "vidfastpro",
    label: "VidFast Pro",
    short: "VidFast",
    badges: ["HD", "Fast"],
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://vidfast.vc/tv/${tmdbId}/${season}/${episode}`
        : `https://vidfast.vc/movie/${tmdbId}`,
  },
  {
    key: "embedmaster",
    label: "EmbedMaster",
    short: "EmbedMaster",
    badges: ["HD"],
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
    short: "111Movies",
    badges: ["Fast"],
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
    short: "SuperEmbed",
    badges: ["Multi-lang"],
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://multiembed.mov/?video_id=${tmdbId}&tmdb=1&s=${season}&e=${episode}`
        : `https://multiembed.mov/?video_id=${tmdbId}&tmdb=1`,
  },
];
