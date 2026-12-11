import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Phosphor } from "@lucasmarkes/hairline/react";
import { Bookmark, Play, Star } from "lucide-react";
import { BACKDROP_BASE } from "../../config";
import { tmdbFetch, fetchTMDBLogoPath } from "../../services/tmdb";
import { omdbFetch } from "../../services/omdb";
import { getTitle, getYear } from "../../utils/library";
import { cn } from "../../utils/cn";
import { extractAccentColor } from "../../utils/colorExtract";
import type { MediaItem, MediaType, VideoResult } from "../../types";

// ── Genre-driven accent themes — used only as a subtle tint (title glow,
// button color) over a neutral backdrop, never to recolor the whole section.
export const HERO_GENRE_THEMES: Record<number, { bg1: string; bg2: string; accent: string; btnBg: string; btnShadow: string }> = {
  28:   { bg1:"#2a0a00", bg2:"#160400", accent:"#ff6030", btnBg:"#d45020", btnShadow:"rgba(212,80,32,0.55)"  }, // Action
  12:   { bg1:"#001a0a", bg2:"#000d05", accent:"#00d964", btnBg:"#00b050", btnShadow:"rgba(0,176,80,0.55)"   }, // Adventure
  16:   { bg1:"#001c1c", bg2:"#000e0e", accent:"#00e5e5", btnBg:"#00acc1", btnShadow:"rgba(0,172,193,0.55)"  }, // Animation
  35:   { bg1:"#201400", bg2:"#120a00", accent:"#ffd600", btnBg:"#f9a825", btnShadow:"rgba(249,168,37,0.55)" }, // Comedy
  80:   { bg1:"#280000", bg2:"#140000", accent:"#ff1a1a", btnBg:"#b71c1c", btnShadow:"rgba(183,28,28,0.55)"  }, // Crime
  18:   { bg1:"#080818", bg2:"#04040e", accent:"#7c83e0", btnBg:"#5c6bc0", btnShadow:"rgba(92,107,192,0.55)" }, // Drama
  14:   { bg1:"#001020", bg2:"#000810", accent:"#40a0ff", btnBg:"#1565c0", btnShadow:"rgba(21,101,192,0.55)" }, // Fantasy
  27:   { bg1:"#130018", bg2:"#08000e", accent:"#b040e0", btnBg:"#7b1fa2", btnShadow:"rgba(123,31,162,0.55)" }, // Horror
  9648: { bg1:"#00101a", bg2:"#000810", accent:"#00aaff", btnBg:"#0277bd", btnShadow:"rgba(2,119,189,0.55)"  }, // Mystery
  10749:{ bg1:"#220010", bg2:"#120008", accent:"#f06292", btnBg:"#c2185b", btnShadow:"rgba(194,24,91,0.55)"  }, // Romance
  878:  { bg1:"#000820", bg2:"#000410", accent:"#40c4ff", btnBg:"#0288d1", btnShadow:"rgba(2,136,209,0.55)"  }, // Sci-Fi
  53:   { bg1:"#200c00", bg2:"#100600", accent:"#ff9800", btnBg:"#e65100", btnShadow:"rgba(230,81,0,0.55)"   }, // Thriller
};
export const HERO_DEFAULT_THEME = { bg1:"#1a0000", bg2:"#0a0000", accent:"#00e676", btnBg:"#00c853", btnShadow:"rgba(0,200,83,0.55)" };

// Single source of truth for the auto-rotate timing — shared by the
// interval that advances heroIndex and the dot indicator's fill animation.
const ROTATE_MS = 15000;

const GENRES: Record<number, string> = {
  28:"Action", 12:"Adventure", 16:"Animation", 35:"Comedy", 80:"Crime",
  99:"Documentary", 18:"Drama", 10751:"Family", 14:"Fantasy", 36:"History",
  27:"Horror", 10402:"Music", 9648:"Mystery", 10749:"Romance", 878:"Sci-Fi",
  53:"Thriller", 10752:"War", 37:"Western", 10759:"Action & Adventure",
  10765:"Sci-Fi & Fantasy",
};

export function Hero({
  items,
  fallbackItem,
  onOpen,
  onToggleWatchlist,
  watchlistKeys,
  onThemeChange,
}: {
  items: MediaItem[];
  fallbackItem?: MediaItem | null;
  onOpen: (item: MediaItem, mediaType: MediaType) => void;
  onToggleWatchlist: (item: MediaItem, mediaType: MediaType) => void;
  watchlistKeys: Set<string>;
  // Reports the currently-rotating hero item's accent color, so a parent
  // page can tint the content below in step with the hero instead of
  // freezing it to whichever item happened to be first.
  onThemeChange?: (bg1: string) => void;
}) {
  const sourceItems = (items.length ? items : fallbackItem ? [fallbackItem] : []).slice(0, 4);
  const [heroIndex, setHeroIndex]   = useState(0);
  const [trailerKey, setTrailerKey] = useState<string | null>(null);
  const [omdbData, setOmdbData]     = useState<{ imdb: string | null; metacritic: string | null }>({ imdb: null, metacritic: null });
  const [logoData, setLogoData]     = useState<{ path: string | null; width: number; height: number }>({ path: null, width: 0, height: 0 });
  // Accent color sampled from the active backdrop's own artwork — keeps the
  // last successful extraction on screen while the next one is in flight
  // instead of flashing back to the genre-theme fallback between items.
  const [extractedColor, setExtractedColor] = useState<string | null>(null);

  useEffect(() => { setHeroIndex(0); }, [sourceItems.length, sourceItems[0]?.id]);

  // Auto-rotate hero every ROTATE_MS
  useEffect(() => {
    if (sourceItems.length <= 1) return;
    const t = window.setInterval(() => setHeroIndex(p => (p + 1) % sourceItems.length), ROTATE_MS);
    return () => window.clearInterval(t);
  }, [sourceItems.length]);

  // Trailer key
  useEffect(() => {
    const cur = sourceItems[heroIndex];
    if (!cur) return;
    setTrailerKey(null);
    const mt: MediaType = cur.media_type || (cur.first_air_date ? "tv" : "movie");
    tmdbFetch<{ results: VideoResult[] }>(`/${mt}/${cur.id}/videos`)
      .then(res => {
        const vids = res.results || [];
        const t = vids.find(v => v.site === "YouTube" && v.type === "Trailer")
               || vids.find(v => v.site === "YouTube" && v.type === "Teaser")
               || vids.find(v => v.site === "YouTube");
        setTrailerKey(t?.key || null);
      }).catch(() => {});
  }, [heroIndex, sourceItems.length]);

  // OMDB ratings
  useEffect(() => {
    const cur = sourceItems[heroIndex];
    if (!cur) { setOmdbData({ imdb: null, metacritic: null }); return; }
    setOmdbData({ imdb: null, metacritic: null });
    const t = getTitle(cur);
    const y = getYear(cur);
    omdbFetch({ t, ...(y && y !== "—" ? { y } : {}) })
      .then(d => {
        if (d) setOmdbData({
          imdb:       d.imdbRating && d.imdbRating !== "N/A" ? d.imdbRating : null,
          metacritic: d.Metascore  && d.Metascore  !== "N/A" ? d.Metascore  : null,
        });
      }).catch(() => {});
  }, [heroIndex, sourceItems.length]);

  // Clear-logo image — shown instead of a plain text title when available
  useEffect(() => {
    const cur = sourceItems[heroIndex];
    if (!cur) { setLogoData({ path: null, width: 0, height: 0 }); return; }
    setLogoData({ path: null, width: 0, height: 0 });
    const mt: MediaType = cur.media_type || (cur.first_air_date ? "tv" : "movie");
    fetchTMDBLogoPath(mt, cur.id).then((data) => setLogoData(data)).catch(() => {});
  }, [heroIndex, sourceItems.length]);

  // Ambient accent color — sampled from the active item's own backdrop
  // artwork instead of a fixed genre lookup (see extractAccentColor).
  useEffect(() => {
    const cur = sourceItems[heroIndex];
    if (!cur?.backdrop_path) return;
    let cancelled = false;
    extractAccentColor(cur.backdrop_path).then((color) => {
      if (!cancelled && color) setExtractedColor(color);
    });
    return () => { cancelled = true; };
  }, [heroIndex, sourceItems.length]);

  const item = sourceItems[heroIndex] || fallbackItem || null;

  const primaryGid = item ? (item.genre_ids || [])[0] : undefined;
  const theme = (primaryGid !== undefined ? HERO_GENRE_THEMES[primaryGid] : undefined) ?? HERO_DEFAULT_THEME;

  // Hooks must run unconditionally on every render — compute `theme` above
  // before the early return below, not after it.
  useEffect(() => {
    onThemeChange?.(extractedColor ?? theme.bg1);
  }, [extractedColor, theme.bg1]);

  if (!item) return <div className="h-[600px] bg-black" />;

  const mediaType: MediaType = item.media_type || (item.first_air_date ? "tv" : "movie");
  const backdrop = item.backdrop_path ? `${BACKDROP_BASE}${item.backdrop_path}` : "";

  const genres    = (item.genre_ids || []).slice(0, 4).map(id => GENRES[id]).filter(Boolean);
  const year      = getYear(item);
  const isTv      = mediaType === "tv";
  const subtitle  = isTv ? "Season 1" : year ? `${year}` : "";
  const rating    = item.vote_average || 0;
  const starCount = Math.round(rating / 2); // 0-5
  const imdbLabel = omdbData.imdb || (rating > 0 ? rating.toFixed(1) : null);
  const inWatchlist = watchlistKeys.has(`${mediaType}-${item.id}`);
  // Same color AppShell tints the page with below the Hero (via onThemeChange)
  // — used to tint the bottom scrim's dark end too, so the Hero's own ending
  // tone matches what comes right after it instead of fading to neutral black
  // and leaving a hard "wall" at the seam.
  const accentColor = extractedColor ?? theme.bg1;

  return (
    <section
      className="relative w-full overflow-hidden cursor-pointer"
      onClick={() => onOpen(item, mediaType)}
      style={{
        height: "clamp(500px, 100vh, 980px)",
        // Neutral near-black base — the genre theme only tints the title glow
        // and primary button below, not the whole section's background.
        background: "radial-gradient(ellipse 90% 75% at 62% 38%, #0d0d10 0%, #060607 48%, #000 100%)",
        contain: "layout style",
      }}
    >
      {/* ── Single full-bleed backdrop image ── */}
      <AnimatePresence mode="sync">
        <motion.div
          key={`bgtint-${heroIndex}`}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 1.1 }}
          className="absolute inset-0 z-[0]"
          style={{ filter: "saturate(1.1) contrast(1.03)" }}
        >
          {backdrop && <img src={backdrop} alt="" className="h-full w-full object-cover" />}
        </motion.div>
      </AnimatePresence>

      {/* ── Film grain — desktop only (CSS, not JS) ── */}
      <div
        className="pointer-events-none absolute inset-0 z-[1] hidden opacity-[0.032] mix-blend-screen md:block"
        style={{
          backgroundImage:`url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='300' height='300'%3E%3Cfilter id='g'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.75' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='300' height='300' filter='url(%23g)'/%3E%3C/svg%3E")`,
          backgroundRepeat:"repeat", backgroundSize:"160px 160px",
        }}
      />

      {/* ── Legibility scrim — bottom-up like a single cohesive image ──
          Front-loaded: stays near-opaque through the lower third (where the
          title/logo sits) instead of easing off by the midpoint, so a
          light-colored logo over a bright backdrop (desert daylight, snow,
          etc.) still has a dark backing to sit on. */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[92%]"
        style={{
          // Same alpha progression as before (full tool contrast for the
          // title/logo at 0-32%, easing off through 65%) — just tinted with
          // accentColor instead of flat black, so the hero's ending tone
          // matches AppShell's ambient tint right below it.
          background:
            `linear-gradient(to top, ${accentColor} 0%, ${accentColor}eb 32%, ${accentColor}8c 65%, transparent 100%)`,
        }}
      />
      <div className="pointer-events-none absolute inset-x-0 top-0 z-[3] h-28 bg-gradient-to-b from-black/50 to-transparent" />

      {/* ── Information block — bottom-left, like a real full-bleed hero ── */}
      <div className="absolute inset-0 z-[4] flex flex-col justify-end overflow-hidden px-6 pb-16 sm:px-10 sm:pb-20 md:px-14 md:pb-24 lg:px-20">
        <motion.div
          key={`info-${heroIndex}`}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
          className="flex w-full max-w-[640px] flex-col items-start text-left"
        >
          {/* Title — clear-logo image when TMDB has one, plain text otherwise */}
          {logoData.path ? (
            <motion.img
              key={`logo-${heroIndex}`}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.06 }}
              src={`${BACKDROP_BASE}${logoData.path}`}
              alt={getTitle(item)}
              className="mb-1 h-[80px] w-[220px] object-contain object-left-bottom sm:h-[96px] sm:w-[260px] md:h-[112px] md:w-[320px]"
              style={{
                // A single drop-shadow isn't enough for a light/white logo over a
                // bright backdrop (e.g. a desert daylight scene) — it just vanishes.
                // Stack several at increasing blur radii to build a solid dark halo
                // around the logo's own transparent artwork, independent of what's
                // behind it.
                filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.95)) drop-shadow(0 0 10px rgba(0,0,0,0.9)) drop-shadow(0 0 24px rgba(0,0,0,0.75)) drop-shadow(0 0 48px rgba(0,0,0,0.5))",
              }}
            />
          ) : (
            <motion.h1
              key={`title-${heroIndex}`}
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.06 }}
              className="font-display mb-1 line-clamp-2 leading-[0.95] uppercase tracking-wide"
              style={{
                fontSize: "clamp(36px, 5.5vw, 76px)",
                fontWeight: 700,
                color: theme.accent,
                textShadow: `0 0 48px ${theme.accent}50, 0 3px 10px rgba(0,0,0,.95)`,
              }}
            >
              {getTitle(item)}
            </motion.h1>
          )}

          {/* Season / Year subtitle */}
          {subtitle && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.12 }}
              className="mb-3 text-[16px] font-semibold text-white/75 sm:text-[18px]"
            >
              {subtitle}
            </motion.p>
          )}

          {/* 5-star rating */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.4, delay: 0.18 }}
            className="mb-3 flex items-center gap-1"
          >
            {[1,2,3,4,5].map(i => (
              <Star
                key={i} size={18}
                className={i <= starCount ? "fill-[#ffd700] text-[#ffd700]" : "fill-white/15 text-white/15"}
              />
            ))}
            {imdbLabel && (
              <span className="ml-2 text-[12px] text-white/38">{imdbLabel} / 10</span>
            )}
          </motion.div>

          {/* Genres with pipe separators */}
          {genres.length > 0 && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.24 }}
              className="mb-5 flex flex-wrap items-center"
            >
              {genres.map((g, i) => (
                <React.Fragment key={g}>
                  {i > 0 && <span className="mx-2.5 select-none text-[14px] text-white/25">|</span>}
                  <span className="text-[13px] font-medium text-white/62">{g}</span>
                </React.Fragment>
              ))}
            </motion.div>
          )}

          {/* Overview */}
          {item.overview && (
            <motion.p
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, delay: 0.30 }}
              className="mb-7 max-w-[350px] text-[13px] leading-[1.82] text-white/48 md:text-[13.5px]"
            >
              {item.overview.slice(0, 145)}{item.overview.length > 145 ? "…" : ""}
            </motion.p>
          )}

          {/* Pill buttons */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, delay: 0.38 }}
            className="flex items-center gap-3"
          >
            {/* Primary pill — theme colour + play icon + first genre */}
            <motion.button
              whileHover={{ scale: 1.06, filter: "brightness(1.12)" }}
              whileTap={{ scale: 0.95 }}
              onClick={(e) => { e.stopPropagation(); onOpen(item, mediaType); }}
              className="inline-flex items-center gap-2 rounded-full px-5 py-[10px] text-[13px] font-bold text-white transition"
              style={{ background: theme.btnBg, boxShadow: `0 4px 28px ${theme.btnShadow}` }}
            >
              <Play size={13} className="fill-white shrink-0" />
              {genres[0] ?? "Watch"}
            </motion.button>

            {/* Secondary outline pill — Trailer */}
            <motion.button
              whileHover={{ scale: 1.06, backgroundColor: "rgba(255,255,255,0.09)" }}
              whileTap={{ scale: 0.95 }}
              onClick={(e) => {
                e.stopPropagation();
                trailerKey
                  ? window.open(`https://www.youtube.com/watch?v=${trailerKey}`, "_blank")
                  : onOpen(item, mediaType);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-white/38 bg-transparent px-5 py-[10px] text-[13px] font-semibold text-white/80 backdrop-blur-sm transition hover:border-white/60 hover:text-white"
            >
              Trailer
            </motion.button>

            {/* Bookmark / watchlist toggle */}
            <motion.button
              whileHover={{ scale: 1.08 }}
              whileTap={{ scale: 0.92 }}
              onClick={(e) => { e.stopPropagation(); onToggleWatchlist(item, mediaType); }}
              aria-label={inWatchlist ? "Remove from watchlist" : "Add to watchlist"}
              className={cn(
                "flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-sm transition",
                inWatchlist
                  ? "border-[#e8a020]/60 bg-[#e8a020]/20 text-[#e8a020]"
                  : "border-white/38 bg-transparent text-white/80 hover:border-white/60 hover:text-white"
              )}
            >
              <Bookmark size={15} className={inWatchlist ? "fill-[#e8a020]" : ""} />
            </motion.button>
          </motion.div>
        </motion.div>
      </div>

      {/* ── BOTTOM-LEFT: Hairline phosphor screen — desktop only, amber-tinted ── */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 0.85 }}
        transition={{ duration: 1.2, delay: 0.6 }}
        className="absolute bottom-4 left-20 z-[5] hidden w-[170px] lg:[@media(min-height:840px)]:block"
        onClick={(e) => e.stopPropagation()}
        style={{
          ["--hairline-plate" as string]: "#000",
          ["--hairline-hi" as string]: "var(--gf-amber)",
          ["--hairline-edge" as string]: "var(--gf-text-muted)",
          ["--hairline-mid" as string]: "var(--gf-text-dim)",
          ["--hairline-lo" as string]: "#2a231b",
        } as React.CSSProperties}
      >
        <Phosphor play intensity={0.6} theme="dark" label="Phosphor screen that glows where the pointer passes" />
      </motion.div>

      {/* ── Minimal dot indicators — bottom-right, out of the text block's way ── */}
      {sourceItems.length > 1 && (
        <div className="absolute bottom-6 right-6 z-[5] flex items-center gap-1.5 sm:bottom-8 sm:right-10 md:right-14 lg:right-20">
          {sourceItems.slice(0, 10).map((entry, idx) => {
            const isActive = idx === heroIndex;
            return (
              <button
                key={entry.id}
                onClick={(e) => { e.stopPropagation(); setHeroIndex(idx); }}
                aria-label={`Show ${getTitle(entry)}`}
                className="overflow-hidden rounded-full transition-[width] duration-300"
                style={{
                  width: isActive ? 32 : 6,
                  height: 6,
                  background: "rgba(255,255,255,0.3)",
                }}
              >
                {isActive && (
                  <span
                    key={`fill-${heroIndex}`}
                    className="block h-full w-full origin-left animate-dot-fill rounded-full bg-[#e8a020]"
                    style={{ animationDuration: `${ROTATE_MS}ms` }}
                  />
                )}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
