// ─────────────────────────────────────────────────────────────────────────────
// GoodFilm — My Library / Catalog View
// Changes vs original:
//   1. Rotating movie-quote header replaces blurred poster mosaic
//   2. Card action buttons have stronger contrast / filled surfaces
//   3. Sync (bulk-link) button removed from header
//   4. Full "Waiting" tab added (mutual exclusivity preserved)
// ─────────────────────────────────────────────────────────────────────────────

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bookmark, Check, ChevronRight, Clock, Download, Eye, Film,
  GalleryHorizontal, LayoutGrid, List, Play, Search, Sparkles, Star, Tv, Upload, X,
} from "lucide-react";
import { cn } from "../../utils/cn";
import { keyFor } from "../../utils/library";
import { POSTER_BASE } from "../../config";
import { MOVIE_QUOTES } from "../../constants/quotes";
import type { AppLanguage, LibraryItem, MediaType, UserLibrary } from "../../types";

// ── Local types ───────────────────────────────────────────────────────────────

type CatalogTab  = "all" | "watchlist" | "watching" | "waiting" | "watched";
type CatalogView = "grid" | "list" | "rail";
type CatalogSort = "added" | "title" | "year" | "rating";
type MediaFilter = "all" | "movie" | "tv" | "anime";

type AnnotatedItem = LibraryItem & {
  status: Status;
};

// ── Rotating quote hook ───────────────────────────────────────────────────────

function useRotatingQuote(intervalMs = 8000) {
  const [idx, setIdx] = useState(() => Math.floor(Math.random() * MOVIE_QUOTES.length));
  useEffect(() => {
    const id = setInterval(() => setIdx((i) => (i + 1) % MOVIE_QUOTES.length), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return MOVIE_QUOTES[idx];
}

// ── Status metadata — single source of truth for color/icon/label per status ──

type Status = "watchlist" | "watching" | "waiting" | "watched";

const STATUS_META: Record<Status, {
  label: string; shortLabel: string; icon: typeof Bookmark;
  color: string; soft: string; border: string; strong: string;
}> = {
  watchlist: { label: "Watchlist", shortLabel: "Listed",  icon: Bookmark, color: "#e8b94a", soft: "rgba(232,160,32,0.14)", border: "rgba(232,160,32,0.4)",  strong: "#e8a020" },
  watching:  { label: "Watching",  shortLabel: "Watching", icon: Play,    color: "#5fd4e8", soft: "rgba(34,211,238,0.14)",  border: "rgba(34,211,238,0.4)",   strong: "#22d3ee" },
  waiting:   { label: "Waiting",   shortLabel: "Waiting",  icon: Clock,   color: "#f6b84a", soft: "rgba(245,158,11,0.14)",  border: "rgba(245,158,11,0.4)",   strong: "#f59e0b" },
  watched:   { label: "Watched",   shortLabel: "Watched",  icon: Check,   color: "rgba(237,232,222,0.78)", soft: "rgba(255,255,255,0.09)", border: "rgba(255,255,255,0.22)", strong: "rgba(237,232,222,0.65)" },
};

// ── CatalogStatusBadge — icon + label pill, always legible (no icon-only mode) ─

function CatalogStatusBadge({
  status,
  size = "md",
}: {
  status: Status;
  size?: "sm" | "md";
}) {
  const meta = STATUS_META[status];
  const Icon = meta.icon;
  const sm = size === "sm";
  return (
    <span
      className={cn(
        "inline-flex items-center whitespace-nowrap font-bold uppercase leading-none",
        sm ? "gap-[4px] rounded-full px-[7px] py-[4px] text-[8.5px] tracking-[0.05em]"
           : "gap-[5px] rounded-full px-[9px] py-[5px] text-[10px] tracking-[0.08em]",
      )}
      style={{ background: meta.soft, border: `1px solid ${meta.border}`, color: meta.color }}
    >
      {status === "watching" ? (
        /* Design-spell: live broadcast dot — signals active consumption */
        <span className={cn("relative flex shrink-0", sm ? "h-[6px] w-[6px]" : "h-[7px] w-[7px]")}>
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full" style={{ background: meta.strong, opacity: 0.7 }} />
          <span className="relative inline-flex h-full w-full rounded-full" style={{ background: meta.strong }} />
        </span>
      ) : (
        <Icon size={sm ? 8.5 : 10} fill={status === "watched" ? "none" : "currentColor"} />
      )}
      {sm ? meta.shortLabel : meta.label}
    </span>
  );
}

// ── CatalogGridCard — Cinematheque editorial (caption below, slide-up tray) ──

function CatalogGridCard({
  item,
  status,
  userRating,
  onOpen,
  onToggleWatchlist,
  onToggleWatched,
  onWatching,
  onWaiting,
  onRemove,
}: {
  item: AnnotatedItem;
  status: Status;
  userRating?: number;
  onOpen: () => void;
  onToggleWatchlist: () => void;
  onToggleWatched: () => void;
  onWatching: () => void;
  onWaiting: () => void;
  onRemove: () => void;
}) {
  const displayRating = userRating ?? (item.rating != null && item.rating > 0 ? item.rating : null);
  const meta = STATUS_META[status];

  const trayAction = (
    key: string,
    label: string,
    Icon: typeof Bookmark,
    onClick: () => void,
    accent: { color: string; border: string },
  ) => (
    <button
      key={key}
      onClick={(e) => { e.stopPropagation(); onClick(); }}
      className="flex h-7 flex-1 items-center justify-center gap-1 rounded-[6px] text-[9px] font-bold uppercase tracking-[0.06em] transition hover:brightness-125 active:scale-[0.96]"
      style={{ border: `1px solid ${accent.border}`, color: accent.color, background: "rgba(255,255,255,0.03)" }}
    >
      <Icon size={10} />
      {label}
    </button>
  );

  return (
    <div className="group relative flex cursor-pointer flex-col" onClick={onOpen}>
      {/* Poster inner — overflow:hidden clips the tray slide animation */}
      <div
        className="relative aspect-[2/3] overflow-hidden rounded-[8px] transition-shadow duration-300"
        style={{ background: "var(--gf-bg-card)", boxShadow: `inset 0 0 0 1.5px ${meta.border}` }}
      >
        {item.posterPath ? (
          <img
            src={`${POSTER_BASE}${item.posterPath}`}
            alt={item.title}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
            style={{ filter: "saturate(0.85) contrast(1.05)" }}
            loading="lazy"
          />
        ) : (
          <div
            className="flex h-full w-full flex-col items-center justify-center gap-2.5"
            style={{ background: "repeating-linear-gradient(45deg,rgba(245,239,225,0.015) 0 12px,transparent 12px 24px),var(--gf-bg-card)" }}
          >
            <Film size={26} style={{ color: "var(--gf-dim)", opacity: 0.55 }} />
            <p className="px-3 text-center font-fraunces text-[12px] italic leading-snug" style={{ color: "rgba(245,239,225,0.22)" }}>{item.title}</p>
          </div>
        )}

        {/* Status badge — top-left, icon + label, always legible */}
        <div className="absolute left-2 top-2 backdrop-blur-[6px]">
          <CatalogStatusBadge status={status} size="sm" />
        </div>

        {/* Rating chip — top-right, only when rated */}
        {displayRating != null && (
          <div
            className="absolute right-2 top-2 inline-flex items-center gap-[3px] rounded-full px-[7px] py-[4px] backdrop-blur-[6px]"
            style={{ background: "rgba(8,6,4,0.8)", border: "1px solid rgba(232,160,32,0.4)" }}
          >
            <Star size={8.5} fill="#e8a020" className="text-[#e8a020]" />
            <span className="font-mono text-[9.5px] font-bold text-[#e8a020]">{displayRating.toFixed(1)}</span>
          </div>
        )}

        {/* Hover tray — slides up from bottom (clipped by overflow-hidden) */}
        <div
          className="absolute inset-x-0 bottom-0 flex translate-y-full flex-col gap-1.5 p-2 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-y-0"
          style={{ background: "linear-gradient(to top, rgba(7,5,4,0.98) 65%, transparent)" }}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            onClick={(e) => { e.stopPropagation(); onOpen(); }}
            className="flex h-7 w-full items-center justify-center gap-1.5 rounded-[6px] text-[10px] font-bold uppercase tracking-[0.1em] transition hover:brightness-110 active:scale-[0.97]"
            style={{ background: "#e8a020", color: "#110e0b" }}
          >
            <Eye size={11} /> Details
          </button>
          <div className="flex gap-1">
            {status !== "watched" && trayAction("watched", "Watched", Check, onToggleWatched, { color: STATUS_META.watched.color, border: STATUS_META.watched.border })}
            {status !== "watching" && trayAction("watching", "Watching", Play, onWatching, { color: STATUS_META.watching.color, border: STATUS_META.watching.border })}
          </div>
          <div className="flex gap-1">
            {status !== "watchlist" && trayAction("watchlist", "Listed", Bookmark, onToggleWatchlist, { color: STATUS_META.watchlist.color, border: STATUS_META.watchlist.border })}
            {status !== "waiting" && trayAction("waiting", "Waiting", Clock, onWaiting, { color: STATUS_META.waiting.color, border: STATUS_META.waiting.border })}
            <button
              onClick={(e) => { e.stopPropagation(); onRemove(); }}
              title="Remove from library"
              aria-label="Remove from library"
              className="flex h-7 w-9 shrink-0 items-center justify-center rounded-[6px] transition hover:brightness-125 active:scale-[0.96]"
              style={{ border: "1px solid rgba(220,120,120,0.3)", color: "rgba(235,150,150,0.9)", background: "rgba(255,255,255,0.03)" }}
            >
              <X size={11} />
            </button>
          </div>
        </div>
      </div>

      {/* Caption below poster — editorial catalog style */}
      <div className="pt-[10px]">
        <p className="mb-[5px] line-clamp-2 font-fraunces text-[14px] font-medium leading-[1.18] tracking-[-0.005em]" style={{ color: "var(--gf-cream)" }}>
          {item.title}
        </p>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9px] font-medium uppercase tracking-[0.14em]" style={{ color: "var(--gf-muted)" }}>
            {item.mediaType === "tv" ? "TV" : "Film"}
          </span>
          {item.year && item.year !== "—" && (
            <span className="font-mono text-[9px] tracking-[0.08em]" style={{ color: "var(--gf-dim)" }}>{item.year}</span>
          )}
          {displayRating != null && (
            <span className="ml-auto font-mono text-[10px] font-medium tracking-[0.04em]" style={{ color: "var(--gf-amber)" }}>
              ★ {displayRating.toFixed(1)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

// ── CatalogListRow ────────────────────────────────────────────────────────────

function CatalogListRow({
  item,
  status,
  userRating,
  watching,
  onOpen,
  onToggleWatchlist,
  onToggleWatched,
  onWatching,
  onWaiting,
  onRemove,
}: {
  item: AnnotatedItem;
  status: Status;
  userRating?: number;
  watching?: { season: number; watchedEpisodes: number };
  onOpen: () => void;
  onToggleWatchlist: () => void;
  onToggleWatched: () => void;
  onWatching: () => void;
  onWaiting: () => void;
  onRemove: () => void;
}) {
  const meta = STATUS_META[status];

  return (
    <div className="group relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 transition-all duration-200 hover:bg-white/[0.05]">
      {/* Left status accent strip — always subtly visible, bright on hover */}
      <div
        className="absolute bottom-1.5 left-0 top-1.5 w-[2.5px] rounded-r-full opacity-[0.35] transition-opacity duration-200 group-hover:opacity-90"
        style={{ background: meta.strong }}
      />
      {/* Ambient left-bleed glow on hover */}
      <div className="pointer-events-none absolute inset-0 rounded-[10px] opacity-0 transition-opacity duration-200 group-hover:opacity-100 bg-gradient-to-r from-white/[0.015] to-transparent" />

      {/* Poster thumbnail */}
      <div
        className="h-[58px] w-[40px] shrink-0 cursor-pointer overflow-hidden rounded-[7px] bg-white/[0.06]"
        onClick={onOpen}
      >
        {item.posterPath ? (
          <img
            src={`${POSTER_BASE}${item.posterPath}`}
            alt={item.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Film size={13} className="text-white/18" />
          </div>
        )}
      </div>

      {/* Info */}
      <div className="min-w-0 flex-1 cursor-pointer" onClick={onOpen}>
        <p className="truncate text-[13px] font-semibold leading-tight text-white">
          {item.title}
          {item.year && item.year !== "—" && (
            <span className="ml-1 text-[11px] font-normal text-white/35">({item.year})</span>
          )}
        </p>
        <div className="mt-[3px] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="text-[10px] font-medium text-white/32">
            {item.mediaType === "tv" ? "TV" : "Film"}
          </span>
          {item.rating != null && item.rating > 0 && (
            <>
              <span className="text-[11px] text-white/18">·</span>
              <span className="inline-flex items-center gap-[2px] text-[10px] text-white/40">
                <Star size={8} className="text-white/28" />
                {item.rating.toFixed(1)}
              </span>
            </>
          )}
          {userRating != null && userRating > 0 && (
            <>
              <span className="text-[11px] text-white/18">·</span>
              <span className="inline-flex items-center gap-[2px] text-[10px] font-semibold text-[#e8a020]">
                <Star size={8} fill="currentColor" />
                {userRating.toFixed(1)}
              </span>
            </>
          )}
          {watching && item.mediaType === "tv" && (
            <>
              <span className="text-[11px] text-white/18">·</span>
              <span className="text-[10px] text-cyan-400">
                S{watching.season} · {watching.watchedEpisodes} ep
              </span>
            </>
          )}
        </div>
      </div>

      {/* Status badge — always visible so watchlist/watched/watching/waiting are never ambiguous */}
      <div className="shrink-0">
        <CatalogStatusBadge status={status} size="sm" />
      </div>

      {/* Action buttons — slide in from right on hover, colors match the status badges */}
      <div className="flex shrink-0 items-center gap-1 opacity-0 translate-x-2 transition-all duration-200 group-hover:opacity-100 group-hover:translate-x-0">
        {status !== "watched" && (
          <button
            onClick={onToggleWatched}
            title="Mark Watched"
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:brightness-125"
            style={{ background: STATUS_META.watched.soft, color: STATUS_META.watched.color }}
          >
            <Check size={12} />
          </button>
        )}
        {status !== "watching" && (
          <button
            onClick={onWatching}
            title="Mark as Watching"
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:brightness-125"
            style={{ background: STATUS_META.watching.soft, color: STATUS_META.watching.color }}
          >
            <Play size={11} />
          </button>
        )}
        {status !== "waiting" && (
          <button
            onClick={onWaiting}
            title="Move to Waiting"
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:brightness-125"
            style={{ background: STATUS_META.waiting.soft, color: STATUS_META.waiting.color }}
          >
            <Clock size={11} />
          </button>
        )}
        {status !== "watchlist" && (
          <button
            onClick={onToggleWatchlist}
            title="Add to Watchlist"
            className="flex h-7 w-7 items-center justify-center rounded-full transition hover:brightness-125"
            style={{ background: STATUS_META.watchlist.soft, color: STATUS_META.watchlist.color }}
          >
            <Bookmark size={11} />
          </button>
        )}
        <button
          onClick={onRemove}
          title="Remove"
          className="flex h-7 w-7 items-center justify-center rounded-full transition hover:brightness-125"
          style={{ background: "rgba(220,120,120,0.16)", color: "rgba(235,150,150,0.9)" }}
        >
          <X size={12} />
        </button>
      </div>
    </div>
  );
}

// ── QuoteHeader ───────────────────────────────────────────────────────────────

function QuoteHeader({ stats }: {
  stats: {
    total: number;
    movies: number;
    tv: number;
    avgRating: number | null;
    watchingCount: number;
    watchlistCount: number;
    waitingCount: number;
    watchedCount: number;
  };
}) {
  const quote = useRotatingQuote(9000);

  return (
    <div className="relative -mx-3 sm:-mx-5 lg:-mx-10 xl:-mx-14 mb-0 overflow-hidden">
      {/* Deep dark base */}
      <div className="absolute inset-0 bg-[#07080d]" aria-hidden="true" />

      {/* Subtle gold radial glow */}
      <div
        className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(239,180,63,0.07),transparent_70%)]"
        aria-hidden="true"
      />

      {/* Bottom bleed into page */}
      <div
        className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#07080d] to-transparent"
        aria-hidden="true"
      />

      {/* Giant faint quote watermark — decorative background text */}
      <div
        className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden px-6"
        aria-hidden="true"
      >
        <AnimatePresence mode="wait">
          <motion.p
            key={quote.quote}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.7, ease: "easeInOut" }}
            className="select-none text-center text-[clamp(20px,4vw,52px)] font-black italic leading-tight tracking-[-0.02em] text-white/[0.04]"
          >
            "{quote.quote}"
          </motion.p>
        </AnimatePresence>
      </div>

      {/* LAYER 1: Title + Stats + Actions */}
      <div className="relative z-10 px-3 sm:px-5 lg:px-10 xl:px-14 pt-8 pb-0">
        <div className="flex flex-wrap items-end justify-between gap-4">

          {/* Title block with animated quote underneath */}
          <div>
            <div className="flex items-baseline gap-3">
              <h1 className="text-[26px] font-black tracking-[-0.04em] text-white leading-none sm:text-[30px] lg:text-[34px]">
                My Library
              </h1>
              <span className="mb-0.5 rounded-[6px] bg-white/8 px-2 py-[3px] text-[12px] font-bold tabular-nums text-white/45 leading-none">
                {stats.total}
              </span>
            </div>

            {/* Subtitle stats */}
            <p className="mt-1.5 text-[12px] tracking-wide text-white/38">
              {[
                stats.movies > 0 && `${stats.movies} film${stats.movies !== 1 ? "s" : ""}`,
                stats.tv > 0 && `${stats.tv} show${stats.tv !== 1 ? "s" : ""}`,
                stats.avgRating != null && `★ ${stats.avgRating.toFixed(1)} avg`,
              ]
                .filter(Boolean)
                .join("  ·  ")}
            </p>

            {/* Animated movie quote — rendered below stats */}
            <AnimatePresence mode="wait">
              <motion.div
                key={quote.quote}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 8 }}
                transition={{ duration: 0.5, ease: "easeInOut" }}
                className="mt-3 flex items-baseline gap-2"
              >
                <Star size={10} className="shrink-0 translate-y-[1px] text-[#e8a020]/50" />
                <blockquote className="text-[11px] italic text-white/30 leading-snug">
                  "{quote.quote}"
                  <cite className="ml-1.5 not-italic text-white/20 text-[10px]">
                    — {quote.character}, <span className="text-[#e8a020]/35">{quote.show}</span>
                  </cite>
                </blockquote>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Action buttons — no Sync button */}
          <div className="flex items-center gap-2">
            <button
              // onExport handled by parent — passed via prop
              id="__mylist-export"
              className="inline-flex h-8 items-center gap-1.5 rounded-[9px] border border-white/10 bg-white/[0.05] px-3 text-[11px] font-medium text-white/55 backdrop-blur-sm transition hover:bg-white/[0.09] hover:text-white"
            >
              <Download size={11} />
              <span className="hidden sm:inline">Export</span>
            </button>
            <label
              id="__mylist-import"
              className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[9px] bg-[#e8a020] px-3 text-[11px] font-bold text-black transition hover:brightness-110 active:scale-[0.98]"
            >
              <Upload size={11} />
              <span>Import</span>
              {/* actual input injected by parent */}
            </label>
          </div>
        </div>
      </div>

      {/* Spacer for tab row attachment */}
      <div className="relative z-10 h-6" />
    </div>
  );
}

// ── MyListView — main export ──────────────────────────────────────────────────

export function MyListView({
  library,
  watchlistKeys,
  watchedKeys,
  watchingKeys,
  waitingKeys,
  onOpen,
  onToggleWatchlist,
  onToggleWatched,
  onAddToWatching,
  onAddToWaiting,
  onRemoveFromLibrary,
  onExport,
  onImport,
  appLanguage: _appLanguage,
  initialTab,
}: {
  library: UserLibrary;
  watchlistKeys: Set<string>;
  watchedKeys: Set<string>;
  watchingKeys: Set<string>;
  waitingKeys: Set<string>;
  onOpen: (item: LibraryItem, mediaType: MediaType) => void;
  onToggleWatchlist: (item: LibraryItem, mediaType: MediaType) => void;
  onToggleWatched: (item: LibraryItem, mediaType: MediaType) => void;
  onAddToWatching: (item: LibraryItem, mediaType: MediaType) => void;
  onAddToWaiting: (item: LibraryItem, mediaType: MediaType) => void;
  onRemoveFromLibrary: (item: LibraryItem, mediaType: MediaType) => void;
  onExport: () => void;
  onImport: (file: File) => void;
  appLanguage?: AppLanguage;
  initialTab?: CatalogTab;
}) {
  const [tab, setTab] = useState<CatalogTab>(() => initialTab || "all");
  const [viewMode, setViewMode] = useState<CatalogView>("grid");
  const [sortBy, setSortBy] = useState<CatalogSort>("added");
  const [mediaFilter, setMediaFilter] = useState<MediaFilter>("all");
  const [query, setQuery] = useState("");
  const [showSortMenu, setShowSortMenu] = useState(false);

  const exportBtnRef = useRef<HTMLButtonElement>(null);

  // Wire up the export button inside QuoteHeader via DOM ref trick
  useEffect(() => {
    const el = document.getElementById("__mylist-export") as HTMLButtonElement | null;
    if (el) {
      const handler = () => onExport();
      el.addEventListener("click", handler);
      return () => el.removeEventListener("click", handler);
    }
  }, [onExport]);

  // Update tab when prop changes (e.g. navigation from stat cards)
  useEffect(() => { if (initialTab) setTab(initialTab); }, [initialTab]);

  // ── Merged item list with status annotation ──────────────────────────────
  const allItems = useMemo<AnnotatedItem[]>(() => {
    const seen = new Set<string>();
    const result: AnnotatedItem[] = [];
    (library.watchingItems || []).forEach((item) => {
      const k = keyFor(item);
      if (!seen.has(k)) { seen.add(k); result.push({ ...item, status: "watching" }); }
    });
    (library.waitingItems || []).forEach((item) => {
      const k = keyFor(item);
      if (!seen.has(k)) { seen.add(k); result.push({ ...item, status: "waiting" }); }
    });
    library.watchlist.forEach((item) => {
      const k = keyFor(item);
      if (!seen.has(k)) { seen.add(k); result.push({ ...item, status: "watchlist" }); }
    });
    library.watched.forEach((item) => {
      const k = keyFor(item);
      if (!seen.has(k)) { seen.add(k); result.push({ ...item, status: "watched" }); }
    });
    return result;
  }, [library.watchlist, library.watched, library.watchingItems, library.waitingItems]);

  const tabItems = useMemo(() => {
    if (tab === "all") return allItems;
    return allItems.filter((i) => i.status === tab);
  }, [allItems, tab]);

  const isAnime = useCallback(
    (item: AnnotatedItem) =>
      item.genre_ids?.includes(16) || item.genres?.some((g) => g.id === 16) || false,
    [],
  );

  const filteredItems = useMemo(() => {
    let items = tabItems;
    if (mediaFilter === "anime") items = items.filter((i) => isAnime(i));
    else if (mediaFilter === "tv") items = items.filter((i) => i.mediaType === "tv" && !isAnime(i));
    else if (mediaFilter === "movie") items = items.filter((i) => i.mediaType === "movie" && !isAnime(i));
    if (query.trim()) {
      const q = query.toLowerCase();
      items = items.filter((i) => i.title.toLowerCase().includes(q));
    }
    return items;
  }, [tabItems, mediaFilter, query, isAnime]);

  // Media-type sub-filter counts — scoped to the active status tab, so e.g.
  // "Watched" + "Series" shows only watched TV shows.
  const mediaCounts = useMemo(() => ({
    all:   tabItems.length,
    movie: tabItems.filter((i) => i.mediaType === "movie" && !isAnime(i)).length,
    tv:    tabItems.filter((i) => i.mediaType === "tv" && !isAnime(i)).length,
    anime: tabItems.filter((i) => isAnime(i)).length,
  }), [tabItems, isAnime]);

  const MEDIA_FILTERS: Array<{ key: MediaFilter; label: string }> = [
    { key: "all",   label: "All Types" },
    { key: "movie", label: "Movies" },
    { key: "tv",    label: "Series" },
    { key: "anime", label: "Anime" },
  ];

  const sortedItems = useMemo<AnnotatedItem[]>(() => {
    const arr = [...filteredItems];
    if (sortBy === "title") arr.sort((a, b) => a.title.localeCompare(b.title));
    else if (sortBy === "year") arr.sort((a, b) => (b.year || "0").localeCompare(a.year || "0"));
    else if (sortBy === "rating") {
      arr.sort((a, b) => {
        const ra = library.ratings[keyFor(a)] ?? -1;
        const rb = library.ratings[keyFor(b)] ?? -1;
        return rb - ra;
      });
    }
    return arr;
  }, [filteredItems, sortBy, library.ratings]);

  const stats = useMemo(() => {
    const total = allItems.length;
    const movies = allItems.filter((i) => i.mediaType === "movie" && !(i.genre_ids?.includes(16) || i.genres?.some((g) => g.id === 16))).length;
    const tv = allItems.filter((i) => i.mediaType === "tv" && !(i.genre_ids?.includes(16) || i.genres?.some((g) => g.id === 16))).length;
    const anime = allItems.filter((i) => i.genre_ids?.includes(16) || i.genres?.some((g) => g.id === 16)).length;
    const ratedItems = allItems.filter((i) => library.ratings[keyFor(i)] != null);
    const avgRating =
      ratedItems.length > 0
        ? ratedItems.reduce((s, i) => s + (library.ratings[keyFor(i)] || 0), 0) / ratedItems.length
        : null;
    const watchingCount = (library.watchingItems || []).length;
    const waitingCount  = (library.waitingItems  || []).length;
    const watchlistCount = library.watchlist.length;
    const watchedCount   = library.watched.length;
    return { total, movies, tv, anime, avgRating, watchingCount, waitingCount, watchlistCount, watchedCount };
  }, [allItems, library.ratings, library.watchingItems, library.waitingItems, library.watchlist.length, library.watched.length]);

  const sortLabels: Record<CatalogSort, string> = {
    added: "Date Added", title: "Title A→Z", year: "Release Date", rating: "My Rating",
  };

  const TABS: Array<{ key: CatalogTab; label: string; count: number }> = [
    { key: "all",       label: "All",       count: allItems.length },
    { key: "watchlist", label: "Watchlist", count: library.watchlist.length },
    { key: "watching",  label: "Watching",  count: (library.watchingItems || []).length },
    { key: "waiting",   label: "Waiting",   count: (library.waitingItems  || []).length },
    { key: "watched",   label: "Watched",   count: library.watched.length },
  ];

  const tabAccentLine = (key: CatalogTab) => {
    if (key === "watching") return "bg-[#22d3ee]";
    if (key === "waiting")  return "bg-[#f59e0b]";
    if (key === "watched")  return "bg-white/40";
    return "bg-[#d49636]";
  };
  const tabBadgeActive = (key: CatalogTab) => {
    if (key === "watching") return "bg-[#22d3ee]/22 text-[#22d3ee]";
    if (key === "waiting")  return "bg-[#f59e0b]/22 text-[#f59e0b]";
    if (key === "watched")  return "bg-white/14 text-white/60";
    return "bg-[#d49636]/22 text-[#d49636]";
  };

  // ── Render ─────────────────────────────────────────────────────────────────
  return (
    <div className="pb-8">

      {/* ══════════════════════════════════════════════════════════════════
          HEADER — Quote background + title + actions
          ══════════════════════════════════════════════════════════════════ */}
      <div className="relative -mx-3 sm:-mx-5 lg:-mx-10 xl:-mx-14 mb-0 overflow-hidden">
        {/* Dark base */}
        <div className="absolute inset-0 bg-[#07080d]" aria-hidden="true" />
        {/* Gold radial glow */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_70%_55%_at_50%_0%,rgba(239,180,63,0.07),transparent_70%)]" aria-hidden="true" />
        {/* Bottom bleed */}
        <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#07080d] to-transparent" aria-hidden="true" />

        {/* ── Cinematheque masthead ── */}
        <div className="relative z-10 px-3 sm:px-5 lg:px-10 xl:px-14 pb-0 pt-12">
          {/* Amber editorial rule */}
          <div className="mb-7 h-px w-full" style={{ background: "var(--gf-amber)", opacity: 0.55 }} />

          <div className="flex flex-wrap items-end justify-between gap-10">
            {/* Left: large Fraunces title + byline */}
            <div className="min-w-0">
              <div className="mb-5 flex items-center gap-3 font-mono text-[9px] font-medium uppercase tracking-[0.22em]" style={{ color: "var(--gf-muted)" }}>
                <span style={{ color: "var(--gf-amber)" }}>№ 001</span>
                <span>——</span>
                <span>Volume {String(stats.total).padStart(3, "0")}</span>
                <span>——</span>
                <span>{new Date().toLocaleString("en-US", { month: "long" }).toUpperCase()} {new Date().getFullYear()}</span>
              </div>
              <h1
                className="flex flex-wrap items-baseline gap-[0.18em] leading-[0.88]"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", letterSpacing: "-0.045em", margin: 0 }}
              >
                <span
                  className="italic"
                  style={{ fontWeight: 400, fontSize: "clamp(48px,7vw,96px)", color: "var(--gf-muted)" }}
                >
                  the
                </span>
                <span
                  style={{ fontWeight: 600, fontSize: "clamp(72px,11vw,156px)", color: "var(--gf-cream)", fontFeatureSettings: "'liga', 'dlig'" }}
                >
                  Library
                </span>
              </h1>
              <p className="mt-[22px] text-[14px]" style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontStyle: "italic", color: "var(--gf-muted)", letterSpacing: "0.01em" }}>
                A personal cinematheque <span style={{ color: "var(--gf-amber)", margin: "0 6px" }}>·</span> curated by D.
              </p>
            </div>

            {/* Right: stats grid only (Export/Import moved to sidebar) */}
            <div className="shrink-0 pb-2">
              <div className="flex items-stretch" style={{ borderTop: "1px solid rgba(245,239,225,0.08)", borderBottom: "1px solid rgba(245,239,225,0.08)", padding: "16px 0" }}>
                {([
                  { num: String(stats.movies).padStart(2, "0"), lbl: "Films",  amber: false },
                  { num: String(stats.tv).padStart(2, "0"),     lbl: "Series", amber: false },
                  { num: String(stats.anime).padStart(2, "0"),  lbl: "Anime",  amber: false },
                  { num: stats.avgRating != null ? stats.avgRating.toFixed(1) : "—", lbl: "Avg ★", amber: true },
                ] as const).map((s, i) => (
                  <React.Fragment key={s.lbl}>
                    {i > 0 && <div className="self-center" style={{ width: 1, height: 28, background: "rgba(245,239,225,0.08)" }} />}
                    <div className="flex flex-col items-center gap-1.5" style={{ padding: "0 22px", minWidth: 64 }}>
                      <span
                        className="leading-none"
                        style={{
                          fontFamily: "'Cormorant Garamond', Georgia, serif",
                          fontWeight: s.amber ? 400 : 500,
                          fontSize: 28,
                          fontStyle: s.amber ? "italic" : "normal",
                          color: s.amber ? "var(--gf-amber)" : "var(--gf-cream)",
                          letterSpacing: "-0.02em",
                        }}
                      >
                        {s.num}
                      </span>
                      <span className="font-mono text-[8.5px] font-medium uppercase tracking-[0.20em]" style={{ color: "var(--gf-dim)" }}>
                        {s.lbl}
                      </span>
                    </div>
                  </React.Fragment>
                ))}
              </div>
            </div>
          </div>
        </div>

      </div>

      {/* ══════════════════════════════════════════════════════════════════
          STATUS FILTER TABS — see Watched / Watching / Waiting / Watchlist alone
          ══════════════════════════════════════════════════════════════════ */}
      <div className="-mx-3 flex gap-2 overflow-x-auto px-3 pb-3 pt-4 [scrollbar-width:none] sm:-mx-5 sm:px-5 lg:-mx-10 lg:px-10 xl:-mx-14 xl:px-14">
        {TABS.map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={cn(
                "flex shrink-0 items-center gap-2 rounded-full px-3.5 py-2 text-[12px] font-semibold transition",
                active ? "bg-white/[0.09]" : "bg-white/[0.03] hover:bg-white/[0.06]",
              )}
              style={{ border: active ? "1px solid rgba(245,239,225,0.22)" : "1px solid rgba(245,239,225,0.08)" }}
            >
              <span className={cn("h-[6px] w-[6px] shrink-0 rounded-full", tabAccentLine(t.key))} style={{ opacity: active ? 1 : 0.45 }} />
              <span style={{ color: active ? "var(--gf-cream)" : "var(--gf-muted)" }}>{t.label}</span>
              <span
                className={cn(
                  "rounded-full px-[6px] py-[1px] text-[10px] font-bold tabular-nums",
                  active ? tabBadgeActive(t.key) : "bg-white/[0.06] text-white/35",
                )}
              >
                {t.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          MEDIA-TYPE SUB-FILTER — Movies / Series / Anime, scoped to active tab
          ══════════════════════════════════════════════════════════════════ */}
      <div className="-mx-3 flex gap-4 overflow-x-auto border-b border-white/[0.055] px-3 pb-0 sm:-mx-5 sm:px-5 lg:-mx-10 lg:px-10 xl:-mx-14 xl:px-14 [scrollbar-width:none]">
        {MEDIA_FILTERS.map((f) => {
          const count = mediaCounts[f.key];
          if (f.key !== "all" && count === 0) return null;
          const active = mediaFilter === f.key;
          return (
            <button
              key={f.key}
              onClick={() => setMediaFilter(f.key)}
              className="relative flex shrink-0 items-center gap-1.5 pb-2.5 pt-1 text-[12px] font-semibold transition"
              style={{ color: active ? "var(--gf-amber)" : "var(--gf-muted)" }}
            >
              {f.label}
              <span className="text-[10px] font-bold tabular-nums opacity-60">{count}</span>
              {active && (
                <span className="absolute inset-x-0 -bottom-px h-[2px] rounded-full" style={{ background: "var(--gf-amber)" }} />
              )}
            </button>
          );
        })}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          STICKY CONTROL BAR
          ══════════════════════════════════════════════════════════════════ */}
      <div className="sticky top-16 z-30 -mx-3 sm:-mx-5 lg:-mx-10 xl:-mx-14 border-b border-white/[0.055] bg-[#07080d]/95 backdrop-blur-xl sm:px-5 lg:px-10 xl:px-14" style={{ height: 64, display: "flex", alignItems: "center", paddingLeft: 12, paddingRight: 12 }}>

        {/* Search — underline only, Fraunces italic */}
        <div className="relative flex-1 min-w-[120px] sm:max-w-[280px]">
          <Search size={12} className="absolute left-0 top-1/2 -translate-y-1/2" style={{ color: "var(--gf-muted)" }} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search the catalogue…"
            className="w-full bg-transparent pl-5 pr-6 text-[13px] outline-none"
            style={{
              fontFamily: "'Cormorant Garamond', Georgia, serif",
              fontStyle: "italic",
              color: "var(--gf-cream)",
              borderBottom: "1px solid rgba(245,239,225,0.18)",
              paddingBottom: 4,
            }}
          />
          {query && (
            <button
              onClick={() => setQuery("")}
              className="absolute right-0 top-1/2 -translate-y-1/2 transition hover:opacity-80"
              style={{ color: "var(--gf-muted)" }}
            >
              <X size={11} />
            </button>
          )}
        </div>

        {/* Spacer */}
        <div style={{ width: 24 }} />

        {/* View mode toggle — bordered left+right, real icons with tooltips */}
        <div className="flex shrink-0 items-center overflow-hidden rounded-[7px]" style={{ border: "1px solid rgba(245,239,225,0.10)" }}>
          {([
            ["grid", "Grid", LayoutGrid],
            ["list", "List", List],
            ["rail", "Rail", GalleryHorizontal],
          ] as const).map(([mode, label, Icon]) => (
            <button
              key={mode}
              onClick={() => setViewMode(mode)}
              title={`${label} view`}
              aria-label={`${label} view`}
              className="flex h-8 w-8 items-center justify-center transition"
              style={{
                color: viewMode === mode ? "#110e0b" : "rgba(245,239,225,0.4)",
                background: viewMode === mode ? "var(--gf-amber)" : "transparent",
              }}
            >
              <Icon size={13} />
            </button>
          ))}
        </div>

        {/* Spacer */}
        <div style={{ width: 16 }} />

        {/* Sort button — mono prefix + Fraunces italic value */}
        <div className="relative shrink-0">
          <button
            onClick={() => setShowSortMenu((v) => !v)}
            className="inline-flex items-center gap-2 transition hover:opacity-80"
            style={{ color: "var(--gf-cream)" }}
          >
            <span className="font-mono text-[9px] uppercase tracking-[0.18em]" style={{ color: "var(--gf-muted)" }}>Sort —</span>
            <span style={{ fontFamily: "'Cormorant Garamond', Georgia, serif", fontStyle: "italic", fontSize: 13 }}>{sortLabels[sortBy]}</span>
            <ChevronRight size={10} className="rotate-90" style={{ color: "var(--gf-muted)", opacity: 0.7 }} />
          </button>
          {showSortMenu && (
            <div className="absolute right-0 top-full z-50 mt-1 w-[160px] overflow-hidden rounded-[10px] border border-white/10 bg-[#111318] py-1 shadow-2xl">
              {(Object.entries(sortLabels) as Array<[CatalogSort, string]>).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => { setSortBy(key); setShowSortMenu(false); }}
                  className={cn(
                    "w-full px-3 py-2 text-left text-[12px] transition hover:bg-white/[0.06]",
                    sortBy === key ? "text-[#d49636]" : "text-white/62",
                  )}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════
          GRID SUMMARY LINE
          ══════════════════════════════════════════════════════════════════ */}
      {sortedItems.length > 0 && (
        <div className="mt-4 mb-3 flex items-center justify-between">
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em]" style={{ color: "var(--gf-muted)" }}>
            <span style={{ color: "var(--gf-amber)" }}>{sortedItems.length}</span>{" "}
            {sortedItems.length === allItems.length
              ? `title${sortedItems.length !== 1 ? "s" : ""}`
              : `of ${allItems.length}`}
            {query && <span style={{ color: "rgba(255,255,255,0.38)" }}> · "{query}"</span>}
          </span>
          <span className="font-mono text-[9.5px] uppercase tracking-[0.16em]" style={{ color: "var(--gf-dim)" }}>
            ↕ {sortLabels[sortBy]}
          </span>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════
          CONTENT AREA
          ══════════════════════════════════════════════════════════════════ */}
      {sortedItems.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center">
          <div
            className="mb-5 flex h-14 w-14 items-center justify-center rounded-full"
            style={{ background: "rgba(232,160,32,0.06)", border: "1px solid rgba(232,160,32,0.14)" }}
          >
            {(() => {
              const EmptyIcon = mediaFilter === "tv" ? Tv : mediaFilter === "anime" ? Sparkles : Film;
              return <EmptyIcon size={22} style={{ color: "var(--gf-amber)", opacity: 0.6 }} />;
            })()}
          </div>
          <p className="text-[15px] font-semibold text-white/42">
            {query
              ? `No results for "${query}"`
              : tab === "all" && mediaFilter === "movie"
              ? "You haven't added any films yet"
              : tab === "all" && mediaFilter === "tv"
              ? "You haven't added any TV shows yet"
              : tab === "all" && mediaFilter === "anime"
              ? "You haven't added any anime yet"
              : tab === "all"
              ? "Your library is empty"
              : tab === "waiting"
              ? "Nothing in Waiting"
              : `No ${tab} titles`}
          </p>
          <p className="mt-1.5 text-[13px] text-white/26">
            {query
              ? "Try a different search term"
              : tab === "waiting"
              ? "Move titles here when they're not released yet or you're not ready to watch"
              : "Add movies and shows from the Home or Search tabs"}
          </p>
        </div>
      ) : viewMode === "grid" ? (
        <div className="grid grid-cols-2 gap-x-[18px] gap-y-7 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-5 2xl:grid-cols-6">
          {sortedItems.map((item) => {
            const k = keyFor(item);
            return (
              <CatalogGridCard
                key={k}
                item={item}
                status={item.status}
                userRating={library.ratings[k]}
                onOpen={() => onOpen(item, item.mediaType)}
                onToggleWatchlist={() => onToggleWatchlist(item, item.mediaType)}
                onToggleWatched={() => onToggleWatched(item, item.mediaType)}
                onWatching={() => onAddToWatching(item, item.mediaType)}
                onWaiting={() => onAddToWaiting(item, item.mediaType)}
                onRemove={() => onRemoveFromLibrary(item, item.mediaType)}
              />
            );
          })}
        </div>
      ) : viewMode === "list" ? (
        /* Design-spell: staggered cascade entrance — each row slides in with a cascading delay */
        <div className="space-y-0">
          {sortedItems.map((item, index) => {
            const k = keyFor(item);
            const watchData = item.mediaType === "tv" && library.watching[String(item.id)];
            const progress = watchData
              ? { season: watchData.season, watchedEpisodes: (watchData.watchedEpisodesBySeason?.[String(watchData.season)] || []).length }
              : undefined;
            return (
              <motion.div
                key={k}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{
                  delay: Math.min(index * 0.028, 0.42),
                  duration: 0.3,
                  ease: [0.22, 1, 0.36, 1],
                }}
              >
                <CatalogListRow
                  item={item}
                  status={item.status}
                  userRating={library.ratings[k]}
                  watching={progress}
                  onOpen={() => onOpen(item, item.mediaType)}
                  onToggleWatchlist={() => onToggleWatchlist(item, item.mediaType)}
                  onToggleWatched={() => onToggleWatched(item, item.mediaType)}
                  onWatching={() => onAddToWatching(item, item.mediaType)}
                  onWaiting={() => onAddToWaiting(item, item.mediaType)}
                  onRemove={() => onRemoveFromLibrary(item, item.mediaType)}
                />
              </motion.div>
            );
          })}
        </div>
      ) : (
        /* Rail view — grouped by status when tab === "all" */
        <div className="space-y-8 mt-6">
          {tab === "all" ? (
            <>
              {(library.watchingItems || []).length > 0 && (
                <RailSection
                  title="Watching"
                  items={(library.watchingItems || []).map((i) => ({ ...i, status: "watching" as const }))}
                  library={library}
                  onOpen={onOpen}
                  onToggleWatchlist={onToggleWatchlist}
                  onToggleWatched={onToggleWatched}
                  onAddToWatching={onAddToWatching}
                  onAddToWaiting={onAddToWaiting}
                  onRemoveFromLibrary={onRemoveFromLibrary}
                />
              )}
              {(library.waitingItems || []).length > 0 && (
                <RailSection
                  title="Waiting"
                  items={(library.waitingItems || []).map((i) => ({ ...i, status: "waiting" as const }))}
                  library={library}
                  onOpen={onOpen}
                  onToggleWatchlist={onToggleWatchlist}
                  onToggleWatched={onToggleWatched}
                  onAddToWatching={onAddToWatching}
                  onAddToWaiting={onAddToWaiting}
                  onRemoveFromLibrary={onRemoveFromLibrary}
                />
              )}
              {library.watchlist.length > 0 && (
                <RailSection
                  title="Watchlist"
                  items={library.watchlist.map((i) => ({ ...i, status: "watchlist" as const }))}
                  library={library}
                  onOpen={onOpen}
                  onToggleWatchlist={onToggleWatchlist}
                  onToggleWatched={onToggleWatched}
                  onAddToWatching={onAddToWatching}
                  onAddToWaiting={onAddToWaiting}
                  onRemoveFromLibrary={onRemoveFromLibrary}
                />
              )}
              {library.watched.length > 0 && (
                <RailSection
                  title="Watched"
                  items={library.watched.map((i) => ({ ...i, status: "watched" as const }))}
                  library={library}
                  onOpen={onOpen}
                  onToggleWatchlist={onToggleWatchlist}
                  onToggleWatched={onToggleWatched}
                  onAddToWatching={onAddToWatching}
                  onAddToWaiting={onAddToWaiting}
                  onRemoveFromLibrary={onRemoveFromLibrary}
                />
              )}
            </>
          ) : (
            <RailSection
              title={TABS.find((t) => t.key === tab)?.label || ""}
              items={sortedItems}
              library={library}
              onOpen={onOpen}
              onToggleWatchlist={onToggleWatchlist}
              onToggleWatched={onToggleWatched}
              onAddToWatching={onAddToWatching}
              onAddToWaiting={onAddToWaiting}
              onRemoveFromLibrary={onRemoveFromLibrary}
            />
          )}
        </div>
      )}
    </div>
  );
}

// ── RotatingQuoteLine — inline animated quote below stats ──────────────────

function RotatingQuoteLine() {
  const quote = useRotatingQuote(9000);
  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={quote.quote}
        initial={{ opacity: 0, x: -6 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: 6 }}
        transition={{ duration: 0.5, ease: "easeInOut" }}
        className="mt-3 flex items-baseline gap-2"
      >
        <Star size={10} className="shrink-0 translate-y-[1px] text-[#e8a020]/50" />
        <blockquote className="text-[11px] italic text-white/30 leading-snug">
          "{quote.quote}"
          <cite className="ml-1.5 not-italic text-white/20 text-[10px]">
            — {quote.character},{" "}
            <span className="text-[#e8a020]/35">{quote.show}</span>
          </cite>
        </blockquote>
      </motion.div>
    </AnimatePresence>
  );
}

// ── RailSection — horizontal scrollable row grouped by status ──────────────

function RailSection({
  title,
  items,
  library,
  onOpen,
  onToggleWatchlist,
  onToggleWatched,
  onAddToWatching,
  onAddToWaiting,
  onRemoveFromLibrary,
}: {
  title: string;
  items: AnnotatedItem[];
  library: UserLibrary;
  onOpen: (item: LibraryItem, mediaType: MediaType) => void;
  onToggleWatchlist: (item: LibraryItem, mediaType: MediaType) => void;
  onToggleWatched: (item: LibraryItem, mediaType: MediaType) => void;
  onAddToWatching: (item: LibraryItem, mediaType: MediaType) => void;
  onAddToWaiting: (item: LibraryItem, mediaType: MediaType) => void;
  onRemoveFromLibrary: (item: LibraryItem, mediaType: MediaType) => void;
}) {
  if (!items.length) return null;
  return (
    <div>
      <div className="mb-4 flex items-center gap-4">
        <div className="shrink-0">
          <div className="mb-[4px] h-px w-5 bg-[#e8a020]/55" />
          <h3 className="text-[11px] font-black uppercase tracking-[0.18em] text-white/60">{title}</h3>
        </div>
        <div className="h-px flex-1 bg-gradient-to-r from-white/[0.05] to-transparent" />
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
        {items.map((item) => {
          const k = keyFor(item);
          return (
            <div key={k} className="w-[120px] shrink-0 sm:w-[140px]">
              <CatalogGridCard
                item={item}
                status={item.status}
                userRating={library.ratings[k]}
                onOpen={() => onOpen(item, item.mediaType)}
                onToggleWatchlist={() => onToggleWatchlist(item, item.mediaType)}
                onToggleWatched={() => onToggleWatched(item, item.mediaType)}
                onWatching={() => onAddToWatching(item, item.mediaType)}
                onWaiting={() => onAddToWaiting(item, item.mediaType)}
                onRemove={() => onRemoveFromLibrary(item, item.mediaType)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
