import type { MediaType } from "../types";

export type ServerKey =
  | "vidyst" | "vidlinkpro" | "vidfastpro"
  | "vidora" | "cinesrc" | "vidqueen" | "vidgold" | "bingeapi" | "cinelite";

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
// Removed 2026-12: embedmaster, 111movies, superembed — kept Vidy (default),
// VidLink Pro, and VidFast Pro, plus Vidora/CineSrc/VidQueen/VidGold/BingeAPI/CineLite.
// Note: "AniList FebBox" wasn't its own provider with its own docs — CineLite's
// own docs (embed.cinelite.xyz) cover both an AniList-id anime route and a
// FebBox-token sync event, which is likely what was meant; no separate
// standalone "AniList FebBox" embed API was found.
export const SERVERS: ServerConfig[] = [
  {
    key: "vidyst",
    label: "Vidy",
    short: "Vidy",
    badges: ["HD", "Fast"],
    // Docs: https://www.vidy.st/#docs — /movie/{tmdbId}, /tv/{tmdbId}/{season}/{episode}
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://vidy.st/tv/${tmdbId}/${season}/${episode}?color=e8a020&autoplay=true&nextEpisode=true&episodeSelector=true&autoplayNextEpisode=true`
        : `https://vidy.st/movie/${tmdbId}?color=e8a020&autoplay=true`,
  },
  {
    key: "vidlinkpro",
    label: "Vidlink Pro",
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
    key: "vidora",
    label: "Vidora",
    short: "Vidora",
    badges: ["4K", "Subs"],
    // Docs: https://vidora.ac/#docs — /movie/{tmdbId}, /tv/{tmdbId}/{season}/{episode}
    buildUrl: ({ type, tmdbId, season, episode, subUrl, subLabel }) => {
      const subParams = subUrl
        ? `&sub_file=${encodeURIComponent(subUrl)}&sub_label=${encodeURIComponent(subLabel || "English")}`
        : "";
      return type === "tv"
        ? `https://vidora.ac/tv/${tmdbId}/${season}/${episode}?primaryColor=e8a020&autoplay=true&nextbutton=true${subParams}`
        : `https://vidora.ac/movie/${tmdbId}?primaryColor=e8a020&autoplay=true${subParams}`;
    },
  },
  {
    key: "cinesrc",
    label: "CineSrc",
    short: "CineSrc",
    badges: ["HD"],
    // Docs: https://cinesrc.st/docs — /embed/movie/{id}, /embed/tv/{id}?s=&e= (color needs %23 for #)
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://cinesrc.st/embed/tv/${tmdbId}?s=${season}&e=${episode}&color=%23e8a020`
        : `https://cinesrc.st/embed/movie/${tmdbId}?color=%23e8a020`,
  },
  {
    key: "vidqueen",
    label: "VidQueen",
    short: "VidQueen",
    badges: ["HD"],
    // Docs: https://vidqueen.st/#embed — /embed/movie/{id}, /embed/tv/{id}/{season}/{episode}
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://vidqueen.st/embed/tv/${tmdbId}/${season}/${episode}?autoplay=true&primarycolor=e8a020&autonext=true`
        : `https://vidqueen.st/embed/movie/${tmdbId}?autoplay=true&primarycolor=e8a020`,
  },
  {
    key: "vidgold",
    label: "VidGold",
    short: "VidGold",
    badges: ["HD"],
    // Docs: https://vidgold.net/ — served from player.vidgold.net, not vidgold.net itself
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://player.vidgold.net/embed/tv/${tmdbId}/${season}/${episode}?primarycolor=e8a020`
        : `https://player.vidgold.net/embed/movie/${tmdbId}?primarycolor=e8a020`,
  },
  {
    key: "bingeapi",
    label: "BingeAPI",
    short: "BingeAPI",
    badges: ["4K", "Subs"],
    // Docs: https://bingeapi.com/docs/ — served from bingeapi.st, not bingeapi.com
    buildUrl: ({ type, tmdbId, season, episode, subUrl, subLabel }) => {
      const subParams = subUrl
        ? `&sub_url=${encodeURIComponent(subUrl)}&sub_label=${encodeURIComponent(subLabel || "Subtitles")}`
        : "";
      return type === "tv"
        ? `https://bingeapi.st/embed/tv/${tmdbId}/${season}/${episode}?color=e8a020${subParams}`
        : `https://bingeapi.st/embed/movie/${tmdbId}?color=e8a020${subParams}`;
    },
  },
  {
    key: "cinelite",
    label: "CineLite",
    short: "CineLite",
    badges: ["HD"],
    // Docs: https://embed.cinelite.xyz/ — /movie/{id}, /tv/{id}/{season}/{episode}
    buildUrl: ({ type, tmdbId, season, episode }) =>
      type === "tv"
        ? `https://embed.cinelite.xyz/tv/${tmdbId}/${season}/${episode}?color=e8a020`
        : `https://embed.cinelite.xyz/movie/${tmdbId}?color=e8a020`,
  },
];
