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
//
// Reordered 2026-12, twice:
// Pass 1 used researched pros/cons only (moviestreamingapi.com tier list +
// FMHY Stream Site Grading + general web search) — desk research, no hands-on
// testing. Pass 2 (this order) replaces it with actual hands-on testing: real
// playback of a real released movie (The Godfather, tmdb 238) through every
// server via the in-app picker, checking for popup/redirect ads, stuck
// loading, and subtitle support. Several desk-research rankings didn't hold
// up — e.g. CineLite and Vidora were researched as reputable but both fired
// popup-ad redirects and had reliability problems in actual testing:
//   1. bingeapi   — plays clean, no ads, built-in subs + OpenSubtitles + upload, own 4K mirrors
//   2. vidlinkpro — plays clean, no ads observed, subs wired via our subUrl injection
//   3. vidgold    — plays clean, no ads observed
//   4. vidqueen   — plays clean, no ads observed
//   5. vidyst     — plays excellently, no ads observed, but NO subtitle button in its own player at all
//   6. vidfastpro — plays fine, but fired a popup-ad redirect (ophionborish.cfd) on click
//   7. cinesrc    — plays fine, but fired a popup-ad redirect on the play click
//   8. vidora     — fired a popup-ad redirect (same ad network as VidFast) AND got stuck on a black screen
//   9. cinelite   — fired a popup-ad redirect (inkvm.com) AND never finished loading after 20+s — worst of the nine
export const SERVERS: ServerConfig[] = [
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
