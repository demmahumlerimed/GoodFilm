import React, { useEffect, useLayoutEffect, useState, useCallback, useMemo, useRef } from "react";
import { createPortal } from "react-dom";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { Film, ArrowLeft, Star, Play, Plus, Eye, Search, Check, BookmarkCheck, Bell, Shuffle, ChevronLeft, ChevronRight, ChevronDown, ArrowUpDown, PlayCircle } from "lucide-react";
import { fetchTmdbMedia, fetchOmdbSupplement, type EnrichedMedia } from "../services/mediaEnrichment";
import { tmdbFetch } from "../services/tmdb";
import { POSTER_BASE, BACKDROP_BASE } from "../config";
import type { MediaType, LibraryItem, CloudUser, AuthMode, UserProfile, UserLibrary, Tab } from "../types";
import { defaultLibrary } from "../types";
import { SERVERS, type ServerKey } from "../constants/servers";
import { firstHealthyServer, useServerHealth } from "../hooks/useServerHealth";
import { useSubtitles } from "../hooks/useSubtitles";
import { useMultiSearch } from "../hooks/useMultiSearch";
import { AnimatePresence, motion } from "framer-motion";
import { StreamLoader } from "../components/player/StreamLoader";
import { FailoverToast } from "../components/player/FailoverToast";
import { AuthModal } from "../components/auth/AuthModal";
import { loadLibrary, saveLibrary, loadUserProfile } from "../utils/storage";
import { loadLanguage } from "../utils/i18n";
import { keyFor } from "../utils/library";
import { TopPillNav, TAB_TO_PATH } from "../App";
import { MobileInnerNav } from "../components/layout/MobileInnerNav";
import { supabase, uploadLibraryToCloud, getStoredSupabaseUser } from "../services/supabase";

// ── Types ─────────────────────────────────────────────────────────────────────

type Genre = { id: number; name: string };

type DetailData = {
  id: number; title?: string; name?: string;
  overview: string; poster_path: string | null; backdrop_path: string | null;
  vote_average: number; vote_count: number;
  release_date?: string; first_air_date?: string;
  runtime?: number; episode_run_time?: number[];
  genres: Genre[]; tagline?: string; status?: string;
  original_language?: string;
  number_of_seasons?: number; number_of_episodes?: number;
  production_companies?: Array<{ name: string; logo_path: string | null }>;
  credits?: { cast: Array<{ id: number; name: string; character: string; profile_path: string | null }> };
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function formatRuntime(m: number) {
  const h = Math.floor(m / 60), min = m % 60;
  return h > 0 ? `${h}h ${min}m` : `${min}m`;
}
function formatYear(d?: string) { return d ? d.slice(0, 4) : "—"; }
function formatAirDate(d?: string | null) {
  if (!d) return null;
  const date = new Date(d + "T00:00:00");
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}
// Low/mid/high legibility scale for rating displays — independent of the
// page's extracted ambient accent (a data-legibility need, not a brand color).
function scoreColor(score: number) {
  if (score <= 0) return "rgba(255,255,255,0.12)";
  if (score < 5) return "rgba(248,81,73,0.75)";
  if (score < 7) return "rgba(232,160,32,0.75)";
  return "rgba(74,222,128,0.75)";
}

// ── TV detail tabs ────────────────────────────────────────────────────────────

type TvTabKey = "episodes" | "similar" | "cast" | "trailers" | "ratings" | "details";
type MovieTabKey = "similar" | "cast" | "trailers" | "details";
type TabKey = TvTabKey | MovieTabKey;

type TmdbEpisode = {
  id: number;
  episode_number: number;
  name: string;
  overview: string;
  still_path: string | null;
  air_date: string | null;
  vote_average: number;
  runtime: number | null;
};

// ── Letterboxd-style star rating (1–5, half-star steps) ──────────────────────

function StarRatingPicker({
  value,
  onChange,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const display = hover ?? value;

  return (
    <div className="flex items-center gap-1.5">
      <div className="flex items-center gap-[2px]" onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((i) => {
          const full = display !== null && display >= i;
          const half = display !== null && !full && display >= i - 0.5;
          return (
            <div key={i} className="relative" style={{ width: 20, height: 20 }}>
              <Star
                size={18}
                fill="transparent"
                strokeWidth={1.5}
                style={{ color: "#3a3a3a", position: "absolute", inset: 1 }}
              />
              {(full || half) && (
                <div
                  style={{
                    position: "absolute",
                    inset: 1,
                    clipPath: half ? "inset(0 50% 0 0)" : undefined,
                  }}
                >
                  <Star size={18} fill="#e8a020" strokeWidth={0} style={{ color: "#e8a020" }} />
                </div>
              )}
              <div
                className="absolute top-0 left-0 h-full cursor-pointer"
                style={{ width: "50%" }}
                onMouseEnter={() => setHover(i - 0.5)}
                onClick={() => onChange(value === i - 0.5 ? null : i - 0.5)}
              />
              <div
                className="absolute top-0 right-0 h-full cursor-pointer"
                style={{ width: "50%" }}
                onMouseEnter={() => setHover(i)}
                onClick={() => onChange(value === i ? null : i)}
              />
            </div>
          );
        })}
      </div>
      <span
        className="text-[11px] font-semibold tabular-nums"
        style={{ color: value !== null ? "#e8a020" : "#3a3a3a", minWidth: 24 }}
      >
        {value !== null
          ? Number.isInteger(value)
            ? `${value}.0`
            : `${Math.floor(value)}½`
          : "Rate"}
      </span>
    </div>
  );
}

// ── Cast card ─────────────────────────────────────────────────────────────────

function CastCard({
  name,
  role,
  profilePath,
  isCredit,
  onPersonClick,
}: {
  name: string;
  role: string;
  profilePath: string | null;
  isCredit?: boolean;
  onPersonClick?: () => void;
}) {
  const initials = name.split(" ").map((n) => n[0]).slice(0, 2).join("");
  const clickable = !!onPersonClick;

  return (
    <div
      onClick={onPersonClick}
      className={`group flex flex-col items-center gap-2.5 text-center shrink-0 ${clickable ? "cursor-pointer" : ""}`}
      style={{ width: 88 }}
    >
      <div
        className="w-[72px] h-[72px] rounded-full overflow-hidden shrink-0 transition-all duration-200 group-hover:scale-[1.06]"
        style={{
          border: isCredit
            ? "2px solid rgba(232,160,32,0.45)"
            : "1px solid rgba(255,255,255,0.09)",
          background: isCredit ? "rgba(232,160,32,0.05)" : "rgba(255,255,255,0.03)",
          boxShadow: isCredit ? "0 0 16px rgba(232,160,32,0.12)" : "none",
        }}
      >
        {profilePath ? (
          <img
            src={`https://image.tmdb.org/t/p/w185${profilePath}`}
            alt={name}
            className="w-full h-full object-cover"
            loading="lazy"
          />
        ) : (
          <div
            className="w-full h-full flex items-center justify-center text-[13px] font-bold"
            style={{ color: isCredit ? "rgba(232,160,32,0.5)" : "rgba(255,255,255,0.18)" }}
          >
            {initials}
          </div>
        )}
      </div>
      <div>
        <p
          className="text-[11.5px] font-semibold leading-snug transition-colors duration-150 group-hover:text-white"
          style={{ color: "rgba(255,255,255,0.78)" }}
        >
          {name}
        </p>
        <p
          className="text-[10px] leading-snug mt-0.5"
          style={{
            color: isCredit ? "rgba(232,160,32,0.6)" : "#3d3d3d",
            fontStyle: isCredit ? "normal" : "italic",
            fontWeight: isCredit ? 600 : 400,
          }}
        >
          {role}
        </p>
      </div>
    </div>
  );
}

// ── Inline player ─────────────────────────────────────────────────────────────

function InlinePlayer({
  mediaType,
  tmdbId,
  season,
  episode,
  imdbId,
  currentServer,
  onServerChange,
  userPicked,
}: {
  mediaType: MediaType;
  tmdbId: string;
  season?: number;
  episode?: number;
  imdbId?: string | null;
  currentServer: ServerKey;
  onServerChange: (key: ServerKey) => void;
  /** True once the viewer has explicitly picked a server (e.g. via the
   *  external ServerPicker) — health updates then no longer override it. */
  userPicked?: boolean;
}) {
  const [loading, setLoading] = useState(true);
  const [failoverToast, setFailoverToast] = useState<{ from: string; to: string } | null>(null);
  const health = useServerHealth(true);
  const subtitle = useSubtitles(imdbId, season, episode);
  // Once the viewer picks a server, health updates no longer override it
  const userPickedRef = useRef(false);
  useEffect(() => { if (userPicked) userPickedRef.current = true; }, [userPicked]);

  const server = SERVERS.find((s) => s.key === currentServer) ?? SERVERS[0];
  const url = server.buildUrl({
    type: mediaType,
    tmdbId,
    season,
    episode,
    subUrl: subtitle?.url,
    subLabel: subtitle?.label,
  });
  const shortLabel = server.short;

  // Reported-down servers go last
  const orderedServers = useMemo(
    () => [...SERVERS.filter((s) => health[s.key] !== "down"), ...SERVERS.filter((s) => health[s.key] === "down")],
    [health]
  );
  const nextServer = orderedServers[(orderedServers.findIndex((s) => s.key === currentServer) + 1) % orderedServers.length];

  useEffect(() => { setLoading(true); }, [url]);

  // Health usually arrives after the player opens: leave a dead default server
  useEffect(() => {
    if (userPickedRef.current || health[currentServer] !== "down") return;
    const next = firstHealthyServer(health);
    if (next !== currentServer) onServerChange(next);
  }, [health, currentServer, onServerChange]);

  // Auto-failover, cinelite-style: after 10s of still loading, move to the
  // next server automatically instead of waiting for the viewer to notice.
  useEffect(() => {
    if (!loading || orderedServers.length < 2) return;
    const t = window.setTimeout(() => {
      if (!nextServer || nextServer.key === currentServer) return;
      setFailoverToast({ from: shortLabel, to: nextServer.short });
      onServerChange(nextServer.key);
    }, 10_000);
    return () => window.clearTimeout(t);
  }, [loading, currentServer, nextServer, orderedServers.length, onServerChange, shortLabel]);

  useEffect(() => {
    if (!failoverToast) return;
    const t = window.setTimeout(() => setFailoverToast(null), 4500);
    return () => window.clearTimeout(t);
  }, [failoverToast]);

  return (
    <div className="w-full animate-fade-up">
      <motion.div
        layout
        transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
        className="relative overflow-hidden rounded-2xl"
        style={{
          aspectRatio: "16 / 9",
          maxHeight: "calc(100vh - 150px)",
          background: "#050505",
          boxShadow: "0 0 0 1px rgba(232,160,32,0.22), 0 0 40px rgba(232,160,32,0.07), 0 32px 96px rgba(0,0,0,0.9)",
        }}
      >
        <AnimatePresence mode="sync">
          <motion.iframe
            key={url}
            src={url}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="absolute inset-0 w-full h-full"
            allowFullScreen
            allow="autoplay; fullscreen; picture-in-picture"
            style={{ border: "none" }}
            onLoad={() => setLoading(false)}
          />
        </AnimatePresence>

        <AnimatePresence>
          {loading && (
            <StreamLoader
              key={url}
              serverName={server.short}
            />
          )}
        </AnimatePresence>

        {/* No GoodFilm chrome over the embed itself — the player is left on
            its own (back/exit lives outside the player, above it; server
            switching lives in the action row below it). */}

        {/* Failover toast — cinelite-style */}
        <AnimatePresence>
          {failoverToast && (
            <div className="absolute right-3 top-14 z-30">
              <FailoverToast from={failoverToast.from} to={failoverToast.to} />
            </div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

// ── Server picker — dropdown pill, rendered beside the watch-mode action row ──

function ServerPicker({
  currentServer,
  onChange,
}: {
  currentServer: ServerKey;
  onChange: (key: ServerKey) => void;
}) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top?: number; bottom?: number; maxH: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const health = useServerHealth(true);
  const orderedServers = useMemo(
    () => [...SERVERS.filter((s) => health[s.key] !== "down"), ...SERVERS.filter((s) => health[s.key] === "down")],
    [health]
  );
  const server = SERVERS.find((s) => s.key === currentServer) ?? SERVERS[0];

  // The list is positioned `fixed` (portaled) and height-capped with its own
  // scroll: it can never add to the document's height, so opening it no longer
  // stretches the page and the player stays put. Flips upward when there is
  // more room above the button than below it.
  const toggle = () => {
    if (open) { setOpen(false); return; }
    const r = btnRef.current?.getBoundingClientRect();
    if (!r) return;
    const W = 288, M = 8;
    const spaceBelow = window.innerHeight - r.bottom - M;
    const spaceAbove = r.top - M;
    const below = spaceBelow >= 240 || spaceBelow >= spaceAbove;
    const maxH = Math.max(160, Math.min(340, (below ? spaceBelow : spaceAbove) - 6));
    const left = Math.min(Math.max(M, r.left), window.innerWidth - W - M);
    setPos({ left, maxH, ...(below ? { top: r.bottom + 6 } : { bottom: window.innerHeight - r.top + 6 }) });
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    window.addEventListener("scroll", close, { passive: true });
    window.addEventListener("resize", close);
    return () => { window.removeEventListener("scroll", close); window.removeEventListener("resize", close); };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={btnRef}
        onClick={toggle}
        aria-haspopup="listbox"
        aria-expanded={open}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-all active:scale-[0.97]"
        style={{
          background: open ? "rgba(232,160,32,0.1)" : "rgba(255,255,255,0.04)",
          color: open ? "#e8a020" : "rgba(255,255,255,0.7)",
          border: open ? "0.75px solid rgba(232,160,32,0.3)" : "0.75px solid rgba(255,255,255,0.08)",
        }}
      >
        <span
          className={"h-2 w-2 shrink-0 rounded-full " + (health[server.key] === "down" ? "bg-red-400" : "bg-emerald-400")}
        />
        {server.short}
        <ChevronDown size={16} style={{ opacity: 0.6 }} />
      </button>

      {createPortal(
        <AnimatePresence>
          {open && pos && (
            <>
              <div className="fixed inset-0 z-[90]" onClick={() => setOpen(false)} />
              <motion.div
                role="listbox"
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16 }}
                className="fixed z-[91] w-72 overflow-y-auto overscroll-contain rounded-xl"
                style={{
                  left: pos.left,
                  top: pos.top,
                  bottom: pos.bottom,
                  maxHeight: pos.maxH,
                  background: "rgba(10,10,10,0.98)",
                  border: "0.75px solid rgba(255,255,255,0.1)",
                  boxShadow: "0 16px 48px rgba(0,0,0,0.6)",
                }}
              >
                {orderedServers.map((srv) => {
                  const active = srv.key === currentServer;
                  const status = health[srv.key] ?? "unknown";
                  return (
                    <button
                      key={srv.key}
                      role="option"
                      aria-selected={active}
                      onClick={() => { onChange(srv.key); setOpen(false); }}
                      className="flex min-h-[48px] w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-white/[0.04]"
                      style={{ opacity: status === "down" && !active ? 0.5 : 1 }}
                    >
                      {active ? (
                        <Check size={13} style={{ color: "#e8a020" }} />
                      ) : (
                        <span className="h-[13px] w-[13px]" />
                      )}
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[14.5px] font-semibold" style={{ color: active ? "#e8a020" : "rgba(255,255,255,0.85)" }}>
                          {srv.short}
                        </span>
                        <span className="flex flex-wrap gap-1 pt-0.5">
                          {status === "down" && (
                            <span className="text-[10px] font-semibold uppercase text-red-400">Offline</span>
                          )}
                          {srv.badges.map((b) => (
                            <span key={b} className="text-[10px] font-medium" style={{ color: "#666" }}>{b}</span>
                          ))}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </motion.div>
            </>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}

// ── Season picker — rounded capsule dropdown, sits in the episode toolbar ────

function SeasonPicker({
  totalSeasons,
  seasons,
  currentSeason,
  onChange,
}: {
  totalSeasons: number;
  /** Real season numbers from TMDB (specials excluded); falls back to 1..totalSeasons. */
  seasons?: number[];
  currentSeason: number;
  onChange: (season: number) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative shrink-0">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-4 text-[14.5px] font-semibold transition-all active:scale-[0.97] coarse:min-h-[44px]"
        style={{
          background: open ? "rgba(232,160,32,0.1)" : "rgba(255,255,255,0.05)",
          color: open ? "#e8a020" : "rgba(255,255,255,0.85)",
          border: open ? "0.75px solid rgba(232,160,32,0.3)" : "0.75px solid rgba(255,255,255,0.08)",
        }}
      >
        Season {currentSeason}
        <ChevronDown size={13} style={{ opacity: 0.6 }} />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
            <motion.div
              initial={{ opacity: 0, y: -6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.16 }}
              className="absolute left-0 top-[calc(100%+6px)] z-40 max-h-72 w-40 overflow-y-auto rounded-xl py-1.5"
              style={{ background: "rgba(10,10,10,0.98)", border: "0.75px solid rgba(255,255,255,0.1)", boxShadow: "0 16px 48px rgba(0,0,0,0.6)" }}
            >
              {(seasons?.length ? seasons : Array.from({ length: totalSeasons }, (_, i) => i + 1)).map((s) => {
                const active = s === currentSeason;
                return (
                  <button
                    key={s}
                    onClick={() => { onChange(s); setOpen(false); }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left transition-colors hover:bg-white/[0.04]"
                  >
                    {active ? (
                      <Check size={13} style={{ color: "#e8a020" }} />
                    ) : (
                      <span className="h-[13px] w-[13px]" />
                    )}
                    <span className="text-[13px] font-semibold" style={{ color: active ? "#e8a020" : "rgba(255,255,255,0.85)" }}>
                      Season {s}
                    </span>
                  </button>
                );
              })}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Section heading (Instrument Serif italic) ─────────────────────────────────


// ── Underline tab bar (sliding "ink" indicator, matches TopPillNav's layoutId pattern) ──

function TabBar({
  tabs,
  active,
  onChange,
}: {
  tabs: Array<{ key: TabKey; label: string }>;
  active: TabKey;
  onChange: (k: TabKey) => void;
}) {
  return (
    <div
      className="flex items-center gap-1 overflow-x-auto"
      style={{ borderBottom: "0.75px solid rgba(255,255,255,0.08)" }}
    >
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className="relative shrink-0 px-4 py-3 text-[13px] font-semibold transition-colors whitespace-nowrap"
          style={{ color: active === t.key ? "#e8a020" : "rgba(255,255,255,0.45)" }}
        >
          {t.label}
          {active === t.key && (
            <motion.div
              layoutId="detail-tab-ink"
              className="absolute inset-x-0 -bottom-[0.75px] h-[2px] rounded-full"
              style={{ background: "#e8a020" }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            />
          )}
        </button>
      ))}
    </div>
  );
}

// ── Episode row (thumbnail + runtime/number badges, title, blurb, air date) ──
//
// Layout notes (fixes overlapping text on phones): the row is a plain flex
// box that sizes to its content — thumbnail on the left at a fixed width, text
// column beside it (min-w-0 so it can shrink and wrap) — instead of a CSS grid
// living inside a <button> (WebKit mis-sizes grid-in-button, so the text column
// painted over the next row). The watched toggle is a sibling <button> (not a
// nested role="button") and stays visible on touch screens.

function EpisodeRow({
  ep,
  watched,
  active,
  compact,
  onPlay,
  onToggleWatched,
}: {
  ep: TmdbEpisode;
  watched: boolean;
  active: boolean;
  /** Narrow containers (watch-mode sidebar): keep the thumbnail small. */
  compact?: boolean;
  onPlay: () => void;
  onToggleWatched: () => void;
}) {
  const stillUrl = ep.still_path ? `${BACKDROP_BASE}${ep.still_path}` : null;
  const airDate = formatAirDate(ep.air_date);
  return (
    <div
      className="group relative rounded-xl transition-colors hover:bg-white/[0.03]"
      style={{ background: active ? "rgba(232,160,32,0.06)" : undefined }}
    >
      <button
        onClick={onPlay}
        className="flex w-full items-start gap-3 rounded-xl p-1.5 text-left sm:gap-4"
      >
        <div
          className={
            "relative shrink-0 overflow-hidden rounded-lg " +
            (compact ? "w-[134px]" : "w-[112px] sm:w-[168px] lg:w-[200px]")
          }
          style={{ aspectRatio: "16 / 9", background: "#0a0a0a" }}
        >
          {stillUrl ? (
            <img src={stillUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="flex h-full w-full items-center justify-center">
              <Film size={22} className="text-white/10" />
            </div>
          )}
          <span
            className="absolute left-1 top-1 inline-flex items-center gap-1 rounded px-1.5 py-[1px] text-[10px] font-bold"
            style={{ background: "rgba(0,0,0,0.7)", color: watched ? "rgb(237,232,222)" : "#e8a020" }}
          >
            {watched && <Check size={9} strokeWidth={3} />}
            E{ep.episode_number}
          </span>
          {ep.runtime ? (
            <span
              className="absolute bottom-1 left-1 rounded px-1.5 py-[1px] text-[10px] font-semibold"
              style={{ background: "rgba(0,0,0,0.7)", color: "rgba(255,255,255,0.8)" }}
            >
              {formatRuntime(ep.runtime)}
            </span>
          ) : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1 py-0.5">
          <p className="line-clamp-2 break-words text-[14px] font-semibold leading-snug text-white/90">{ep.name}</p>
          {active && (
            <span className="text-[10px] font-bold uppercase tracking-wide" style={{ color: "#e8a020" }}>
              Now Playing
            </span>
          )}
          {ep.overview && (
            <p
              className="line-clamp-2 break-words text-[12.5px] leading-[1.5]"
              style={{ color: "rgba(255,255,255,0.4)" }}
            >
              {ep.overview}
            </p>
          )}
          {(airDate || ep.vote_average > 0) && (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 pt-0.5">
              {airDate && <span className="text-[11px]" style={{ color: "#6b6b6b" }}>{airDate}</span>}
              {ep.vote_average > 0 && (
                <span className="text-[11px] font-semibold" style={{ color: scoreColor(ep.vote_average) }}>
                  ★ {ep.vote_average.toFixed(1)}
                </span>
              )}
            </div>
          )}
        </div>
      </button>
      <button
        type="button"
        onClick={onToggleWatched}
        aria-pressed={watched}
        aria-label={watched ? "Unmark watched" : "Mark as watched"}
        title={watched ? "Unmark watched" : "Mark as watched"}
        className={
          "absolute bottom-0.5 right-0.5 flex h-9 w-9 items-center justify-center rounded-full transition-opacity coarse:h-11 coarse:w-11 " +
          (watched ? "opacity-100" : "opacity-100 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 focus-visible:opacity-100")
        }
      >
        <span
          className="flex h-6 w-6 items-center justify-center rounded-full"
          style={{
            background: watched ? "rgb(74,222,128)" : "rgba(0,0,0,0.6)",
            border: watched ? "none" : "0.75px solid rgba(255,255,255,0.18)",
            color: watched ? "#000" : "#777",
          }}
        >
          <Check size={12} strokeWidth={3} />
        </span>
      </button>
    </div>
  );
}

// ── Poster tile (More like this / recommendations grid) ──────────────────────

function PosterTile({
  id,
  mediaType,
  title,
  posterPath,
  year,
  rating,
}: {
  id: number;
  mediaType: MediaType;
  title: string;
  posterPath: string | null | undefined;
  year?: string;
  rating?: number;
}) {
  const navigate = useNavigate();
  return (
    <button
      onClick={() => navigate(`/media/${mediaType}/${id}`)}
      className="group flex flex-col gap-2 text-left"
    >
      <div
        className="relative overflow-hidden rounded-lg transition-transform group-hover:scale-[1.02]"
        style={{ aspectRatio: "2 / 3", background: "#0d0f14" }}
      >
        {posterPath ? (
          <img src={`${POSTER_BASE}${posterPath}`} alt={title} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Film size={24} className="text-white/10" />
          </div>
        )}
        {typeof rating === "number" && rating > 0 && (
          <span
            className="absolute bottom-1.5 right-1.5 rounded px-1.5 py-[1px] text-[10px] font-bold"
            style={{ background: "rgba(0,0,0,0.75)", color: scoreColor(rating) }}
          >
            ★ {rating.toFixed(1)}
          </span>
        )}
      </div>
      <div>
        <p className="truncate text-[12.5px] font-semibold text-white/85">{title}</p>
        {year && <p className="text-[11px]" style={{ color: "#555" }}>{year}</p>}
      </div>
    </button>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function MediaDetail({ mediaType }: { mediaType: MediaType }) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [, setNavScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setNavScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);
  const [data, setData] = useState<DetailData | null>(null);
  const [enriched, setEnriched] = useState<EnrichedMedia | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Player state
  const [selectedSeason, setSelectedSeason] = useState(1);
  const [selectedServer, setSelectedServer] = useState<ServerKey>(SERVERS[0].key);
  const [serverPickedManually, setServerPickedManually] = useState(false);

  // Tabs
  const [activeTab, setActiveTab] = useState<TabKey>(mediaType === "tv" ? "episodes" : "similar");

  // Per-season episode data (title/still/overview/air date/score) — fetched
  // lazily, shared between the Episodes tab, Ratings heatmap and watch mode.
  const [seasonEpisodes, setSeasonEpisodes] = useState<Record<number, TmdbEpisode[]>>({});
  const [loadingSeasons, setLoadingSeasons] = useState<Set<number>>(new Set());
  const [episodeSearch, setEpisodeSearch] = useState("");
  const [episodeSortDesc, setEpisodeSortDesc] = useState(false);

  // Watch mode — ?w=1&s=&e= drives a full-width player layout, same page/route
  const watchMode = searchParams.get("w") === "1";
  const watchSeason = Number(searchParams.get("s")) || 1;
  const watchEpisode = Number(searchParams.get("e")) || 1;

  // Person modal

  // Auth state
  const [cloudUser, setCloudUser] = useState<CloudUser | null>(getStoredSupabaseUser);
  useEffect(() => {
    supabase?.auth.getUser().then(({ data }) => {
      const u = data.user;
      setCloudUser(u ? { id: u.id, email: u.email ?? "", provider: "supabase" } : null);
    });
    const { data: sub } = supabase?.auth.onAuthStateChange((_e, session) => {
      const u = session?.user;
      setCloudUser(u ? { id: u.id, email: u.email ?? "", provider: "supabase" } : null);
    }) ?? { data: null };
    return () => sub?.subscription.unsubscribe();
  }, []);

  // ── Shared navbar (same TopPillNav as Home — one navbar site-wide) ────────
  const [navSearch, setNavSearch] = useState("");
  const { results: navSearchResults, loading: navSearchLoading, error: navSearchError } = useMultiSearch(navSearch);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<AuthMode>("login");
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [navLibrary, setNavLibrary] = useState<UserLibrary>(() => loadLibrary());
  useEffect(() => {
    const refresh = () => setNavLibrary(loadLibrary());
    window.addEventListener("library-updated", refresh);
    return () => window.removeEventListener("library-updated", refresh);
  }, []);
  useEffect(() => {
    setUserProfile(cloudUser ? loadUserProfile(cloudUser.email) : null);
  }, [cloudUser]);
  const handleNavSetActiveTab = useCallback((tab: Tab) => {
    navigate(TAB_TO_PATH[tab] ?? "/");
  }, [navigate]);
  const handleNavOpenProfile = useCallback((_view?: "profile" | "settings") => {
    if (!cloudUser) { setAuthMode("login"); setAuthOpen(true); }
    else navigate("/");
  }, [cloudUser, navigate]);
  const handleNavLogout = useCallback(() => {
    if (cloudUser?.provider === "supabase" && supabase) supabase.auth.signOut();
    setCloudUser(null);
    setUserProfile(null);
    const lib = defaultLibrary;
    saveLibrary(lib);
    setNavLibrary(lib);
    window.dispatchEvent(new Event("library-updated"));
    navigate("/");
  }, [cloudUser, navigate]);

  // Library state
  const [isWatched, setIsWatched] = useState(false);
  const [isInWatchlist, setIsInWatchlist] = useState(false);
  const [isWaiting, setIsWaiting] = useState(false);
  const [isFollowing, setIsFollowing] = useState(false);
  const [userRating, setUserRating] = useState<number | null>(null);
  const [watchedEps, setWatchedEps] = useState<Record<string, number[]>>({});

  const buildLibraryItem = useCallback((): LibraryItem | null => {
    if (!enriched) return null;
    return {
      id: enriched.id,
      mediaType,
      title: enriched.title,
      posterPath: enriched.posterPath,
      backdropPath: enriched.backdropPath,
      year: enriched.year ?? "",
      rating: enriched.voteAverage ?? null,
      genre_ids: enriched.genres.map((g) => g.id),
    };
  }, [enriched, mediaType]);

  const toggleWatched = useCallback(() => {
    const item = buildLibraryItem();
    if (!item) return;
    const lib = loadLibrary();
    const alreadyWatched = lib.watched.some((w) => w.id === item.id && w.mediaType === mediaType);
    if (alreadyWatched) {
      lib.watched = lib.watched.filter((w) => !(w.id === item.id && w.mediaType === mediaType));
    } else {
      lib.watched = [item, ...lib.watched.filter((w) => !(w.id === item.id && w.mediaType === mediaType))];
    }
    saveLibrary(lib);
    setIsWatched(!alreadyWatched);
    window.dispatchEvent(new Event("library-updated"));
    if (cloudUser) uploadLibraryToCloud(cloudUser, lib).catch(() => {});
  }, [buildLibraryItem, mediaType, cloudUser]);

  const toggleWatchlist = useCallback(() => {
    const item = buildLibraryItem();
    if (!item) return;
    const lib = loadLibrary();
    const inList = lib.watchlist.some((w) => w.id === item.id && w.mediaType === mediaType);
    if (inList) {
      lib.watchlist = lib.watchlist.filter((w) => !(w.id === item.id && w.mediaType === mediaType));
    } else {
      lib.watchlist = [item, ...lib.watchlist.filter((w) => !(w.id === item.id && w.mediaType === mediaType))];
    }
    saveLibrary(lib);
    setIsInWatchlist(!inList);
    window.dispatchEvent(new Event("library-updated"));
    if (cloudUser) uploadLibraryToCloud(cloudUser, lib).catch(() => {});
  }, [buildLibraryItem, mediaType, cloudUser]);

  // "Remind Me" — for unreleased movies. Adds to waitingItems (the existing
  // "not released yet" bucket), which the Schedule tab and notifications
  // already read from.
  const toggleWaiting = useCallback(() => {
    const item = buildLibraryItem();
    if (!item) return;
    const lib = loadLibrary();
    const inList = (lib.waitingItems || []).some((w) => w.id === item.id && w.mediaType === mediaType);
    if (inList) {
      lib.waitingItems = (lib.waitingItems || []).filter((w) => !(w.id === item.id && w.mediaType === mediaType));
    } else {
      lib.waitingItems = [item, ...(lib.waitingItems || []).filter((w) => !(w.id === item.id && w.mediaType === mediaType))];
    }
    saveLibrary(lib);
    setIsWaiting(!inList);
    window.dispatchEvent(new Event("library-updated"));
    if (cloudUser) uploadLibraryToCloud(cloudUser, lib).catch(() => {});
  }, [buildLibraryItem, mediaType, cloudUser]);

  // "Follow" — for ongoing/airing TV shows. Adds to watchingItems (the
  // existing "currently watching" bucket), which the Schedule tab and
  // notifications already read from.
  const toggleFollowing = useCallback(() => {
    const item = buildLibraryItem();
    if (!item) return;
    const lib = loadLibrary();
    const inList = (lib.watchingItems || []).some((w) => w.id === item.id && w.mediaType === mediaType);
    if (inList) {
      lib.watchingItems = (lib.watchingItems || []).filter((w) => !(w.id === item.id && w.mediaType === mediaType));
    } else {
      lib.watchingItems = [item, ...(lib.watchingItems || []).filter((w) => !(w.id === item.id && w.mediaType === mediaType))];
    }
    saveLibrary(lib);
    setIsFollowing(!inList);
    window.dispatchEvent(new Event("library-updated"));
    if (cloudUser) uploadLibraryToCloud(cloudUser, lib).catch(() => {});
  }, [buildLibraryItem, mediaType, cloudUser]);

  const handleRatingChange = useCallback((v: number | null) => {
    setUserRating(v);
    if (!id) return;
    const lib = loadLibrary();
    const ratingKey = keyFor({ id: Number(id), mediaType });
    if (v === null) {
      delete lib.ratings[ratingKey];
    } else {
      // Stored on the app-wide 0–10 scale (this picker is 1–5 half-star).
      lib.ratings[ratingKey] = v * 2;
    }
    saveLibrary(lib);
    window.dispatchEvent(new Event("library-updated"));
    if (cloudUser) uploadLibraryToCloud(cloudUser, lib).catch(() => {});
  }, [id, mediaType, cloudUser]);

  const persistWatchedEps = useCallback((next: Record<string, number[]>) => {
    if (!id) return;
    const lib = loadLibrary();
    if (!lib.watching[id]) {
      lib.watching[id] = { season: selectedSeason, selectedEpisodeBySeason: {}, watchedEpisodesBySeason: {} };
    }
    lib.watching[id].watchedEpisodesBySeason = next;
    lib.watching[id].lastWatchedAt = Date.now();
    saveLibrary(lib);
    window.dispatchEvent(new Event("library-updated"));
    if (cloudUser) {
      uploadLibraryToCloud(cloudUser, lib).catch(() => {});
    }
  }, [id, selectedSeason, cloudUser]);

  const toggleEpWatched = useCallback((season: number, ep: number) => {
    if (!id) return;
    setWatchedEps((prev) => {
      const key = String(season);
      const list = prev[key] ?? [];
      const updated = list.includes(ep) ? list.filter((e) => e !== ep) : [...list, ep];
      const next = { ...prev, [key]: updated };
      persistWatchedEps(next);
      return next;
    });
  }, [id, persistWatchedEps]);

  const markAllSeasonWatched = useCallback((season: number, totalEps: number) => {
    if (!id) return;
    setWatchedEps((prev) => {
      const key = String(season);
      const episodes = Array.from({ length: totalEps }, (_, i) => i + 1);
      const next = { ...prev, [key]: episodes };
      persistWatchedEps(next);
      return next;
    });
  }, [id, persistWatchedEps]);

  const resetSeasonWatched = useCallback((season: number) => {
    if (!id) return;
    setWatchedEps((prev) => {
      const next = { ...prev, [String(season)]: [] };
      persistWatchedEps(next);
      return next;
    });
  }, [id, persistWatchedEps]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);
    setData(null);
    setEnriched(null);
    setSelectedSeason(1);

    const lib = loadLibrary();
    setIsWatched(lib.watched.some((w) => w.id === Number(id) && w.mediaType === mediaType));
    setIsInWatchlist(lib.watchlist.some((w) => w.id === Number(id) && w.mediaType === mediaType));
    setIsWaiting((lib.waitingItems || []).some((w) => w.id === Number(id) && w.mediaType === mediaType));
    setIsFollowing((lib.watchingItems || []).some((w) => w.id === Number(id) && w.mediaType === mediaType));
    const storedRating = lib.ratings[keyFor({ id: Number(id), mediaType })];
    setUserRating(typeof storedRating === "number" ? storedRating / 2 : null);
    setWatchedEps(lib.watching[id]?.watchedEpisodesBySeason ?? {});

    fetchTmdbMedia(mediaType, id)
      .then((e) => {
        setEnriched(e);
        setData({
          id: e.id,
          title: e.title,
          name: e.title,
          overview: e.overview,
          poster_path: e.posterPath,
          backdrop_path: e.backdropPath,
          vote_average: e.voteAverage,
          vote_count: e.voteCount,
          release_date: mediaType === "movie" ? e.releaseDate ?? undefined : undefined,
          first_air_date: mediaType === "tv" ? e.releaseDate ?? undefined : undefined,
          runtime: e.runtime ?? undefined,
          episode_run_time: e.runtime ? [e.runtime] : undefined,
          genres: e.genres,
          tagline: e.tagline ?? undefined,
          status: e.status ?? undefined,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          original_language: (e._tmdb as any)?.original_language,
          number_of_seasons: e.numberOfSeasons ?? undefined,
          number_of_episodes: e.numberOfEpisodes ?? undefined,
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          production_companies: (e._tmdb as any)?.production_companies,
          credits: { cast: e.cast },
        });
        setLoading(false);
        if (e.imdbId) {
          fetchOmdbSupplement(e.imdbId, e.overview)
            .then((patch) => setEnriched((prev) => prev ? { ...prev, ...patch } : prev))
            .catch(() => {});
        }
      })
      .catch(() => {
        setError("Could not load details. Please try again.");
        setLoading(false);
      });

    setActiveTab(mediaType === "tv" ? "episodes" : "similar");
    setSeasonEpisodes({});
    setEpisodeSearch("");
    setServerPickedManually(false);
  }, [id, mediaType]);

  // Fetch a season's full episode list (title/still/overview/date/score) —
  // TMDB's base /tv/{id} call only gives per-season episode COUNTS, not the
  // episodes themselves, so this is a separate lazy call per season.
  const fetchSeason = useCallback((season: number) => {
    if (!id || mediaType !== "tv") return;
    setLoadingSeasons((prev) => {
      if (prev.has(season)) return prev;
      const next = new Set(prev);
      next.add(season);
      tmdbFetch<{ episodes: TmdbEpisode[] }>(`/tv/${id}/season/${season}`)
        .then((res) => {
          setSeasonEpisodes((p) => ({ ...p, [season]: res.episodes || [] }));
        })
        .catch(() => {})
        .finally(() => {
          setLoadingSeasons((p) => { const n = new Set(p); n.delete(season); return n; });
        });
      return next;
    });
  }, [id, mediaType]);

  useEffect(() => {
    if (mediaType !== "tv" || !data) return;
    if (!seasonEpisodes[selectedSeason] && !loadingSeasons.has(selectedSeason)) fetchSeason(selectedSeason);
  }, [mediaType, data, selectedSeason, seasonEpisodes, loadingSeasons, fetchSeason]);

  useEffect(() => {
    if (mediaType !== "tv" || !data || activeTab !== "ratings") return;
    const totalSeasons = data.number_of_seasons ?? 1;
    for (let s = 1; s <= totalSeasons; s++) {
      if (!seasonEpisodes[s] && !loadingSeasons.has(s)) fetchSeason(s);
    }
  }, [mediaType, data, activeTab, seasonEpisodes, loadingSeasons, fetchSeason]);

  useEffect(() => {
    if (mediaType !== "tv" || !data || !watchMode) return;
    if (!seasonEpisodes[watchSeason] && !loadingSeasons.has(watchSeason)) fetchSeason(watchSeason);
  }, [mediaType, data, watchMode, watchSeason, seasonEpisodes, loadingSeasons, fetchSeason]);

  // ── Derived values ──────────────────────────────────────────────────────────

  const title = data?.title || data?.name || "Unknown";
  const releaseDate = data?.release_date || data?.first_air_date;
  // Go by the actual release date, not TMDB's `status` field alone — TMDB
  // sometimes flips a movie's status to "Released" a few days early, which
  // would hide the Remind Me button before the movie is actually out.
  const isUpcoming = mediaType === "movie" && !!data &&
    (!releaseDate || releaseDate > new Date().toISOString().slice(0, 10));
  const isOngoing = mediaType === "tv" && !!data && data.status !== "Ended" && data.status !== "Canceled";
  const runtime = data?.runtime ?? data?.episode_run_time?.[0];
  const posterUrl = data?.poster_path ? `${POSTER_BASE}${data.poster_path}` : null;
  const backdropUrl = data?.backdrop_path ? `${BACKDROP_BASE}${data.backdrop_path}` : null;
  const rating = data ? Math.round(data.vote_average * 10) / 10 : null;
  const studio = data?.production_companies?.[0]?.name;
  const isAiring = data?.status === "Returning Series" || data?.status === "In Production";
  // Same override as isUpcoming — don't show a status label that contradicts
  // the Remind Me button sitting right below it.
  const displayStatus = isUpcoming ? "Upcoming" : data?.status;

  const director = enriched?.director ?? null;
  const directorId = enriched?.directorId ?? null;
  const directorProfilePath = enriched?.directorProfilePath ?? null;
  const creators = enriched?.creators ?? [];
  const topCast = enriched?.topCast ?? [];

  const totalSeasons = data?.number_of_seasons ?? 1;
  const totalEpisodes = data?.number_of_episodes ?? 12;
  // Use per-season episode_count from TMDB raw response; fall back to average
  const tmdbSeasons = (enriched?._tmdb as Record<string, unknown> | undefined)
    ?.seasons as Array<{ season_number: number; episode_count: number }> | undefined;
  const episodesThisSeason = Math.min(
    tmdbSeasons?.find((s) => s.season_number === selectedSeason)?.episode_count
      ?? Math.ceil(totalEpisodes / totalSeasons),
    60
  );

  // Real season numbers (TMDB lists "Specials" as season 0 — not part of the
  // play-through order) and the real episode count of any season.
  const seasonList = useMemo(() => {
    const real = (tmdbSeasons ?? []).filter((x) => x.season_number > 0).map((x) => x.season_number).sort((a, b) => a - b);
    return real.length ? real : Array.from({ length: totalSeasons }, (_, i) => i + 1);
  }, [tmdbSeasons, totalSeasons]);
  const countFor = useCallback((season: number) => (
    seasonEpisodes[season]?.length
      || tmdbSeasons?.find((x) => x.season_number === season)?.episode_count
      || Math.ceil(totalEpisodes / totalSeasons)
  ), [seasonEpisodes, tmdbSeasons, totalEpisodes, totalSeasons]);
  const watchCount = countFor(watchSeason);

  // Next/previous episode roll over season boundaries using the real counts:
  // last episode -> E1 of the next season; E1 -> last episode of the previous
  // season; null at the very start/end of the series (button disabled).
  const nextTarget = useMemo(() => {
    if (watchEpisode < watchCount) return { s: watchSeason, e: watchEpisode + 1 };
    const ns = seasonList.find((x) => x > watchSeason);
    return ns !== undefined ? { s: ns, e: 1 } : null;
  }, [watchSeason, watchEpisode, watchCount, seasonList]);
  const prevTarget = useMemo(() => {
    if (watchEpisode > 1) return { s: watchSeason, e: Math.min(watchEpisode - 1, watchCount) };
    const ps = [...seasonList].reverse().find((x) => x < watchSeason);
    return ps !== undefined ? { s: ps, e: countFor(ps) } : null;
  }, [watchSeason, watchEpisode, watchCount, seasonList, countFor]);

  // Watch mode is query-param driven (?w=1&s=&e=) so Play/episode clicks are
  // shareable URLs, matching Vivarium's pattern, instead of local-only state.
  const playEpisode = useCallback((season: number, episode: number) => {
    setSelectedSeason(season);
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("w", "1");
      next.set("s", String(season));
      next.set("e", String(episode));
      return next;
    });
  }, [setSearchParams]);

  const goNext = nextTarget ? () => playEpisode(nextTarget.s, nextTarget.e) : null;
  const goPrev = prevTarget ? () => playEpisode(prevTarget.s, prevTarget.e) : null;

  // Opening the player (from far down the details page) used to keep the old
  // scroll offset, landing the viewer mid-page. Jump to the top on entry...
  const playerRef = useRef<HTMLDivElement>(null);
  const [playerH, setPlayerH] = useState<number | null>(null);
  useEffect(() => {
    const el = playerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setPlayerH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [watchMode, data]);
  const playerMounted = watchMode && !!data && !loading;
  useLayoutEffect(() => {
    if (playerMounted) window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [playerMounted]);
  // ...and when switching episode, bring the player back into view if needed.
  useEffect(() => {
    if (!watchMode) return;
    const el = playerRef.current;
    if (el && el.getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [watchMode, watchSeason, watchEpisode]);
  // Keep the season picker on the season being watched (deep links, next/prev).
  useEffect(() => {
    if (watchMode && mediaType === "tv") setSelectedSeason(watchSeason);
  }, [watchMode, mediaType, watchSeason]);

  const exitWatchMode = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("w"); next.delete("s"); next.delete("e");
      return next;
    });
  }, [setSearchParams]);

  const handleWatchNow = () => {
    if (mediaType === "movie") {
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set("w", "1");
        return next;
      });
    } else {
      playEpisode(selectedSeason, 1);
    }
  };

  const tabs: Array<{ key: TabKey; label: string }> = mediaType === "tv"
    ? [
        { key: "episodes", label: "Episodes" },
        { key: "similar", label: "More like this" },
        { key: "cast", label: "Cast" },
        { key: "trailers", label: "Trailers" },
        { key: "ratings", label: "Ratings" },
        { key: "details", label: "Details" },
      ]
    : [
        { key: "similar", label: "More like this" },
        { key: "cast", label: "Cast" },
        { key: "trailers", label: "Trailers" },
        { key: "details", label: "Details" },
      ];

  const similarItems = enriched?.recommendations ?? [];
  const trailers = (enriched?.videos ?? []).filter((v) => v.site === "YouTube");

  const currentSeasonEpisodes = seasonEpisodes[selectedSeason] || [];
  const filteredEpisodes = useMemo(() => {
    let list = currentSeasonEpisodes;
    if (episodeSearch.trim()) {
      const q = episodeSearch.trim().toLowerCase();
      list = list.filter((e) => e.name.toLowerCase().includes(q) || e.overview.toLowerCase().includes(q));
    }
    return [...list].sort((a, b) =>
      episodeSortDesc ? b.episode_number - a.episode_number : a.episode_number - b.episode_number
    );
  }, [currentSeasonEpisodes, episodeSearch, episodeSortDesc]);

  const playRandomEpisode = () => {
    const list = currentSeasonEpisodes.length
      ? currentSeasonEpisodes
      : Array.from({ length: episodesThisSeason }, (_, i) => ({ episode_number: i + 1 } as TmdbEpisode));
    const pick = list[Math.floor(Math.random() * list.length)];
    if (pick) playEpisode(selectedSeason, pick.episode_number);
  };

  type RatingStat = { score: number; season: number; ep: number; title: string };
  const ratingsData = useMemo(() => {
    if (mediaType !== "tv") return null;
    const seasons = Object.keys(seasonEpisodes).map(Number).sort((a, b) => a - b);
    if (!seasons.length) return null;
    let best: RatingStat | null = null;
    let worst: RatingStat | null = null;
    let bestSeason: { season: number; avg: number } | null = null;
    let total = 0, count = 0;
    const maxEpisodes = Math.max(...seasons.map((s) => seasonEpisodes[s].length));
    seasons.forEach((s) => {
      const eps = seasonEpisodes[s].filter((e) => e.vote_average > 0);
      if (!eps.length) return;
      const avg = eps.reduce((sum, e) => sum + e.vote_average, 0) / eps.length;
      if (!bestSeason || avg > bestSeason.avg) bestSeason = { season: s, avg };
      eps.forEach((e) => {
        total += e.vote_average; count++;
        if (!best || e.vote_average > best.score) best = { score: e.vote_average, season: s, ep: e.episode_number, title: e.name };
        if (!worst || e.vote_average < worst.score) worst = { score: e.vote_average, season: s, ep: e.episode_number, title: e.name };
      });
    });
    if (!count) return null;
    const allScores = seasons.flatMap((s) => seasonEpisodes[s].filter((e) => e.vote_average > 0).map((e) => e.vote_average));
    return {
      seasons, maxEpisodes, best, worst, bestSeason,
      average: total / count,
      min: Math.min(...allScores),
      max: Math.max(...allScores),
      totalEpisodes: count,
    };
  }, [mediaType, seasonEpisodes]);

  // Meta tokens for the one-line strip
  const metaTokens: string[] = [];
  if (releaseDate) metaTokens.push(formatYear(releaseDate));
  if (runtime) metaTokens.push(formatRuntime(runtime));
  if (mediaType === "tv" && data?.number_of_seasons) {
    metaTokens.push(`${data.number_of_seasons} Season${data.number_of_seasons !== 1 ? "s" : ""}`);
    if (data.number_of_episodes) metaTokens.push(`${data.number_of_episodes} Eps`);
  }
  if (studio) metaTokens.push(studio);

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen pb-[var(--mobile-bottom-nav-height)] text-[#f0f0f0] font-ui md:pb-0" style={{ background: "#000" }}>
      {/* ── Nav — the exact same TopPillNav component Home uses, not a copy ── */}
      <TopPillNav
        activeTab={"profile" as Tab}
        setActiveTab={handleNavSetActiveTab}
        search={navSearch}
        setSearch={setNavSearch}
        onOpenProfile={handleNavOpenProfile}
        appLanguage={loadLanguage()}
        searchResults={navSearchResults}
        searchLoading={navSearchLoading}
        searchError={navSearchError}
        onOpenResult={(item, mt) => navigate(`/media/${mt}/${item.id}`)}
        currentUser={cloudUser}
        userProfile={userProfile}
        library={navLibrary}
        onLogout={handleNavLogout}
      />
      <MobileInnerNav />
      <AuthModal
        open={authOpen}
        mode={authMode}
        setMode={setAuthMode}
        onClose={() => setAuthOpen(false)}
        onSuccess={(user, _mode, profile) => {
          setCloudUser(user);
          if (profile) setUserProfile(profile);
          setAuthOpen(false);
        }}
      />

      {/* ── Loading ── */}
      {loading && (
        <div className="flex items-center justify-center py-40">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-[#e8a020]" />
        </div>
      )}

      {/* ── Error ── */}
      {error && (
        <div className="flex flex-col items-center justify-center gap-4 py-40 px-6 text-center">
          <p className="text-[15px]" style={{ color: "#777" }}>{error}</p>
          <button
            onClick={() => navigate(-1)}
            className="rounded-full bg-[#e8a020] px-5 py-2 text-sm font-bold text-black"
          >
            Go back
          </button>
        </div>
      )}

      {data && !loading && watchMode && (
        <div className="mx-auto w-full max-w-[2200px] px-4 pb-6 pt-3 sm:px-8 md:pt-[100px] lg:px-[clamp(40px,2.9vw,64px)]">

          <div style={playerH ? ({ ["--player-h" as string]: `${playerH}px` } as React.CSSProperties) : undefined} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_clamp(320px,22vw,460px)] lg:gap-7">
            <div className="min-w-0">
              <div ref={playerRef} style={{ scrollMarginTop: 72 }}>
              <InlinePlayer
                mediaType={mediaType}
                tmdbId={id!}
                season={mediaType === "tv" ? watchSeason : undefined}
                episode={mediaType === "tv" ? watchEpisode : undefined}
                imdbId={enriched?.imdbId ?? null}
                currentServer={selectedServer}
                onServerChange={setSelectedServer}
                userPicked={serverPickedManually}
              />
              </div>

              <div className="mt-5">
                <h1 className="font-display text-[26px] font-bold text-white md:text-[28px]">
                  {title}
                  {mediaType === "tv" && (
                    <span className="ml-2 text-[17px] font-semibold md:text-[18px]" style={{ color: "#999" }}>
                      S{watchSeason} E{watchEpisode}
                      {(seasonEpisodes[watchSeason] || []).find((e) => e.episode_number === watchEpisode)?.name
                        ? ` · ${(seasonEpisodes[watchSeason] || []).find((e) => e.episode_number === watchEpisode)!.name}`
                        : ""}
                    </span>
                  )}
                </h1>

                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <button
                    onClick={toggleWatchlist}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-all active:scale-[0.97]"
                    style={
                      isInWatchlist
                        ? { background: "rgba(232,160,32,0.1)", color: "#e8a020", border: "0.75px solid rgba(232,160,32,0.3)" }
                        : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", border: "0.75px solid rgba(255,255,255,0.08)" }
                    }
                  >
                    {isInWatchlist ? <BookmarkCheck size={17} /> : <Plus size={17} />}
                    {isInWatchlist ? "Saved" : "Save"}
                  </button>
                  <ServerPicker
                    currentServer={selectedServer}
                    onChange={(key) => { setServerPickedManually(true); setSelectedServer(key); }}
                  />
                  <button
                    onClick={toggleWatched}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-all active:scale-[0.97]"
                    style={
                      isWatched
                        ? { background: "rgba(74,222,128,0.08)", color: "rgb(74,222,128)", border: "0.75px solid rgba(74,222,128,0.28)" }
                        : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", border: "0.75px solid rgba(255,255,255,0.08)" }
                    }
                  >
                    <Eye size={17} fill={isWatched ? "currentColor" : "none"} strokeWidth={isWatched ? 0 : 1.5} />
                    {isWatched ? "Watched" : "Mark as watched"}
                  </button>
                  {mediaType === "tv" && (
                    <button
                      onClick={() => toggleEpWatched(watchSeason, watchEpisode)}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl px-5 text-[15px] font-semibold transition-all active:scale-[0.97]"
                      style={
                        (watchedEps[String(watchSeason)] ?? []).includes(watchEpisode)
                          ? { background: "rgba(74,222,128,0.08)", color: "rgb(74,222,128)", border: "0.75px solid rgba(74,222,128,0.28)" }
                          : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", border: "0.75px solid rgba(255,255,255,0.08)" }
                      }
                    >
                      <Check size={17} />
                      {(watchedEps[String(watchSeason)] ?? []).includes(watchEpisode) ? "Episode watched" : "Mark episode watched"}
                    </button>
                  )}
                  <div
                    className="inline-flex min-h-[44px] items-center rounded-xl px-4"
                    style={{ background: "rgba(255,255,255,0.04)", border: "0.75px solid rgba(255,255,255,0.08)" }}
                  >
                    <StarRatingPicker value={userRating} onChange={handleRatingChange} />
                  </div>
                  <button
                    onClick={exitWatchMode}
                    className="inline-flex min-h-[44px] items-center gap-1.5 px-2 text-[14px] font-semibold text-white/55 transition-colors hover:text-white/85 sm:ml-auto"
                  >
                    <ArrowLeft size={16} />
                    Back to {title}
                  </button>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1">
                  {formatAirDate(releaseDate) && (
                    <span className="text-[12px]" style={{ color: "#555" }}>{formatAirDate(releaseDate)}</span>
                  )}
                  {rating !== null && rating > 0 && (
                    <span className="font-mono text-[11px]" style={{ color: "#e8a020" }}>★ {rating} TMDB</span>
                  )}
                  {enriched?.imdbRating && (
                    <span className="font-mono text-[11px]" style={{ color: "#e8a020" }}>IMDb {enriched.imdbRating.toFixed(1)}</span>
                  )}
                  {enriched?.rottenTomatoes && (
                    <span className="text-[11px]" style={{ color: "rgba(255,80,50,0.9)" }}>🍅 {enriched.rottenTomatoes}</span>
                  )}
                </div>

                {(enriched?.richPlot || data.overview) && (
                  <p className="mt-4 max-w-2xl text-[13.5px] leading-[1.7]" style={{ color: "rgba(255,255,255,0.55)" }}>
                    {enriched?.richPlot || data.overview}
                  </p>
                )}
              </div>
            </div>

            {/* Episodes card (tv) then More Like This. Same system as Vivarium:
                lg+ the card sits beside the player at the player's height with its
                own scrolling list; below lg it drops under the player at full width. */}
            <div className="flex min-w-0 flex-col gap-6">
              {mediaType === "tv" && (
                <div
                  className="flex min-h-0 flex-col rounded-2xl p-3 lg:h-[var(--player-h,auto)] lg:min-h-[420px]"
                  style={{ background: "rgba(255,255,255,0.03)", border: "0.75px solid rgba(255,255,255,0.07)" }}
                >
                  <p className="mb-3 inline-flex w-fit border-b-2 border-[#e8a020] pb-1 text-[15px] font-semibold text-white/90">Episodes</p>
                  <div className="mb-3 flex items-center gap-2">
                    <SeasonPicker
                      totalSeasons={totalSeasons}
                      seasons={seasonList}
                      currentSeason={selectedSeason}
                      onChange={setSelectedSeason}
                    />
                    <button onClick={playRandomEpisode} title="Random episode" aria-label="Random episode" className="flex h-9 w-9 items-center justify-center rounded-lg coarse:h-11 coarse:w-11" style={{ background: "rgba(255,255,255,0.05)", color: "#999" }}>
                      <Shuffle size={14} />
                    </button>
                    <span className="text-[13px] font-medium" style={{ color: "#999" }}>
                      {watchEpisode} / {watchCount}
                    </span>
                    <div className="ml-auto flex items-center gap-1">
                      <button
                        onClick={() => goPrev?.()}
                        disabled={!goPrev}
                        aria-label="Previous episode"
                        className="flex h-9 w-9 items-center justify-center rounded-lg transition disabled:opacity-30 coarse:h-11 coarse:w-11"
                        style={{ background: "rgba(255,255,255,0.05)", color: "#999" }}
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        onClick={() => goNext?.()}
                        disabled={!goNext}
                        aria-label="Next episode"
                        className="flex h-9 w-9 items-center justify-center rounded-lg transition disabled:opacity-30 coarse:h-11 coarse:w-11"
                        style={{ background: "rgba(255,255,255,0.05)", color: "#999" }}
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>

                  <div
                    className="mb-3 flex min-h-[40px] items-center gap-3 rounded-lg px-3 py-1.5 coarse:min-h-[44px]"
                    style={{ background: "rgba(255,255,255,0.03)", border: "0.75px solid rgba(255,255,255,0.08)" }}
                  >
                    <Search size={14} style={{ color: "#666" }} />
                    <input
                      value={episodeSearch}
                      onChange={(e) => setEpisodeSearch(e.target.value)}
                      placeholder="Search episodes"
                      className="min-w-0 flex-1 bg-transparent text-[14px] text-white/80 outline-none placeholder:text-[#666]"
                    />
                    <button
                      onClick={() => setEpisodeSortDesc((v) => !v)}
                      title="Toggle sort order"
                      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-[14px] font-semibold text-white/75"
                    >
                      <ArrowUpDown size={12} />
                      {episodeSortDesc ? "Newest" : "Oldest"}
                    </button>
                  </div>

                  <div className="flex max-h-[60vh] min-h-0 flex-col gap-1 overflow-y-auto overscroll-contain pr-1 lg:max-h-none lg:flex-1">
                    {filteredEpisodes.map((ep) => (
                      <EpisodeRow
                        key={ep.id ?? ep.episode_number}
                        ep={ep}
                        compact
                        watched={(watchedEps[String(selectedSeason)] ?? []).includes(ep.episode_number)}
                        active={selectedSeason === watchSeason && ep.episode_number === watchEpisode}
                        onPlay={() => playEpisode(selectedSeason, ep.episode_number)}
                        onToggleWatched={() => toggleEpWatched(selectedSeason, ep.episode_number)}
                      />
                    ))}
                  </div>
                </div>
              )}

              {similarItems.length > 0 && (
                <div>
                  <p className="mb-3 text-[13px] font-semibold text-white/70">More Like This</p>
                  <div className="grid grid-cols-3 gap-3">
                    {similarItems.slice(0, 9).map((it) => (
                      <PosterTile
                        key={it.id}
                        id={it.id}
                        mediaType={it.media_type === "movie" || it.media_type === "tv" ? it.media_type : mediaType}
                        title={it.title || it.name || "Untitled"}
                        posterPath={it.poster_path}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {data && !loading && !watchMode && (
        <>
          {/* ── Hero ── */}
          <div className="relative overflow-hidden" style={{ height: "clamp(360px, 68vh, 720px)" }}>
            {backdropUrl ? (
              <img
                src={backdropUrl}
                alt={title}
                className="absolute inset-0 h-full w-full object-cover object-top"
                style={{ filter: "brightness(0.75)" }}
              />
            ) : (
              <div
                className="absolute inset-0"
                style={{ background: "linear-gradient(135deg,#1c1005,#000)" }}
              />
            )}

            {/* Multi-layer vignettes for depth */}
            {/* Bottom — heavy black crawl */}
            <div
              className="absolute inset-0"
              style={{ background: "linear-gradient(to top, #000 0%, rgba(0,0,0,0.72) 32%, rgba(0,0,0,0.14) 60%, transparent 100%)" }}
            />
            {/* Left — dark for legibility */}
            <div
              className="absolute inset-0"
              style={{ background: "linear-gradient(to right, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.38) 40%, transparent 70%)" }}
            />
            {/* Top — subtle overhead fade */}
            <div
              className="absolute inset-0"
              style={{ background: "linear-gradient(to bottom, rgba(0,0,0,0.32) 0%, transparent 28%)" }}
            />
          </div>

          {/* ── Poster + Info — overlaps hero ── */}
          <div
            className="relative px-6 md:px-12 lg:px-16 pb-6"
            style={{ marginTop: "clamp(-200px, -26vh, -240px)" }}
          >
            <div className="flex flex-col md:flex-row items-end md:items-start gap-8 md:gap-12">

              {/* Poster */}
              <div className="shrink-0 self-start">
                <div
                  className="overflow-hidden rounded-xl"
                  style={{
                    width: "clamp(110px, 11vw, 190px)",
                    boxShadow: "0 40px 96px rgba(0,0,0,0.92), 0 0 0 1px rgba(255,255,255,0.06)",
                  }}
                >
                  {posterUrl ? (
                    <img src={posterUrl} alt={title} className="w-full object-cover" />
                  ) : (
                    <div
                      className="flex aspect-[2/3] items-center justify-center"
                      style={{ background: "rgba(255,255,255,0.04)" }}
                    >
                      <Film size={40} className="text-white/15" />
                    </div>
                  )}
                </div>
              </div>

              {/* Info column */}
              <div className="flex-1 min-w-0 flex flex-col gap-4 md:pt-28 lg:pt-36">

                {/* Genre labels — amber text, dot-separated */}
                {data.genres.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {data.genres.slice(0, 5).map((g, i) => (
                      <React.Fragment key={g.id}>
                        {i > 0 && (
                          <span style={{ color: "rgba(232,160,32,0.3)", fontSize: 10 }}>·</span>
                        )}
                        <span
                          className="text-[11px] font-bold uppercase tracking-widest"
                          style={{ color: "rgba(232,160,32,0.75)", letterSpacing: "1px" }}
                        >
                          {g.name}
                        </span>
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {/* Title */}
                <h1
                  className="font-display text-[52px] md:text-[72px] lg:text-[84px] leading-[0.88] text-white"
                  style={{ letterSpacing: "-0.015em", textShadow: "0 4px 32px rgba(0,0,0,0.8)" }}
                >
                  {title}
                </h1>

                {/* Tagline — Instrument Serif italic */}
                {enriched?.tagline && (
                  <p
                    className="font-serif text-[14px]"
                    style={{ color: "rgba(232,160,32,0.65)", maxWidth: 560 }}
                  >
                    "{enriched.tagline}"
                  </p>
                )}

                {/* Meta strip — single line with separators */}
                {metaTokens.length > 0 && (
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {/* TMDb rating */}
                    {rating !== null && rating > 0 && (
                      <>
                        <span className="font-mono text-[11px] uppercase tracking-[0.08em]" style={{ color: "#e8a020" }}>★ {rating}</span>
                        <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 10 }}>·</span>
                      </>
                    )}
                    {/* Status badge */}
                    {isAiring ? (
                      <>
                        <span
                          className="inline-flex items-center gap-1 text-[11px] font-semibold"
                          style={{ color: "rgb(74,222,128)" }}
                        >
                          <span
                            className="inline-block w-[6px] h-[6px] rounded-full animate-live-pulse"
                            style={{ background: "rgb(74,222,128)" }}
                          />
                          Airing
                        </span>
                        <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 10 }}>·</span>
                      </>
                    ) : displayStatus ? (
                      <>
                        <span className="text-[12px] font-medium" style={{ color: isUpcoming ? "#e8a020" : "#555" }}>
                          {displayStatus}
                        </span>
                        <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 10 }}>·</span>
                      </>
                    ) : null}
                    {metaTokens.map((tok, i) => (
                      <React.Fragment key={i}>
                        {i > 0 && <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 10 }}>·</span>}
                        <span className="font-mono text-[11px] uppercase tracking-[0.08em]" style={{ color: "rgba(255,255,255,0.45)" }}>{tok}</span>
                      </React.Fragment>
                    ))}
                  </div>
                )}

                {/* External ratings row */}
                {(enriched?.imdbRating || enriched?.rottenTomatoes || enriched?.metacritic) && (
                  <div className="flex flex-wrap items-center gap-4">
                    {enriched?.imdbRating && (
                      <span className="flex items-center gap-2 text-[12px]">
                        <span
                          className="rounded-[3px] px-[6px] py-[2px] text-[9px] font-black text-black tracking-wide"
                          style={{ background: "#e8a020" }}
                        >
                          IMDb
                        </span>
                        <span className="font-bold" style={{ color: "#e8a020" }}>
                          {enriched.imdbRating.toFixed(1)}
                        </span>
                        {enriched.imdbVotes && (
                          <span className="text-[11px]" style={{ color: "#3d3d3d" }}>
                            {enriched.imdbVotes.toLocaleString()}
                          </span>
                        )}
                      </span>
                    )}
                    {enriched?.rottenTomatoes && (
                      <span className="flex items-center gap-1.5 text-[12px]">
                        <span>🍅</span>
                        <span className="font-semibold" style={{ color: "rgba(255,80,50,0.9)" }}>
                          {enriched.rottenTomatoes}
                        </span>
                      </span>
                    )}
                    {enriched?.metacritic && (
                      <span className="flex items-center gap-1.5 text-[12px]">
                        <span
                          className="rounded-[3px] px-[5px] py-[1px] text-[9px] font-black tracking-wide"
                          style={{ background: "#f8cf29", color: "#000" }}
                        >
                          MC
                        </span>
                        <span className="font-semibold" style={{ color: "#c8a820" }}>
                          {enriched.metacritic}
                        </span>
                      </span>
                    )}
                  </div>
                )}

                {/* Synopsis */}
                {data.overview && (
                  <p
                    className="text-[14px] leading-[1.75] max-w-[640px]"
                    style={{ color: "rgba(255,255,255,0.55)" }}
                  >
                    {enriched?.richPlot || data.overview}
                  </p>
                )}

                {/* Awards */}
                {enriched?.awards && (
                  <p className="text-[11px] font-medium" style={{ color: "#454545", maxWidth: 560 }}>
                    {enriched.awards}
                  </p>
                )}

                {/* ── Action buttons ── */}
                <div className="flex flex-wrap items-center gap-3 pt-1">

                  {/* Watch Now — primary amber fill; hidden until the movie actually releases */}
                  {!isUpcoming && (
                    <button
                      onClick={handleWatchNow}
                      className="inline-flex items-center gap-2 rounded-lg px-5 py-[11px] text-[13px] font-bold transition-all hover:brightness-110 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:ring-[#e8a020]"
                      style={{ background: "#e8a020", color: "#000" }}
                    >
                      <Play size={13} fill="currentColor" strokeWidth={0} />
                      Watch Now
                    </button>
                  )}

                  {/* Remind Me — unreleased movies only */}
                  {isUpcoming && (
                    <button
                      onClick={toggleWaiting}
                      className="inline-flex items-center gap-2 rounded-lg px-5 py-[11px] text-[13px] font-semibold transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:ring-[#e8a020]/60"
                      style={
                        isWaiting
                          ? { background: "rgba(232,160,32,0.1)", color: "#e8a020", border: "0.75px solid rgba(232,160,32,0.3)" }
                          : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", border: "0.75px solid rgba(255,255,255,0.08)" }
                      }
                    >
                      <Bell size={13} fill={isWaiting ? "currentColor" : "none"} strokeWidth={isWaiting ? 0 : 1.5} />
                      {isWaiting ? "Reminding" : "Remind Me"}
                    </button>
                  )}

                  {/* Follow — ongoing/airing TV shows only */}
                  {isOngoing && (
                    <button
                      onClick={toggleFollowing}
                      className="inline-flex items-center gap-2 rounded-lg px-5 py-[11px] text-[13px] font-semibold transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:ring-[#e8a020]/60"
                      style={
                        isFollowing
                          ? { background: "rgba(232,160,32,0.1)", color: "#e8a020", border: "0.75px solid rgba(232,160,32,0.3)" }
                          : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", border: "0.75px solid rgba(255,255,255,0.08)" }
                      }
                    >
                      <Bell size={13} fill={isFollowing ? "currentColor" : "none"} strokeWidth={isFollowing ? 0 : 1.5} />
                      {isFollowing ? "Following" : "Follow"}
                    </button>
                  )}

                  {/* Watchlist */}
                  <button
                    onClick={toggleWatchlist}
                    className="inline-flex items-center gap-2 rounded-lg px-5 py-[11px] text-[13px] font-semibold transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:ring-[#e8a020]/60"
                    style={
                      isInWatchlist
                        ? { background: "rgba(232,160,32,0.1)", color: "#e8a020", border: "0.75px solid rgba(232,160,32,0.3)" }
                        : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", border: "0.75px solid rgba(255,255,255,0.08)" }
                    }
                  >
                    {isInWatchlist
                      ? <BookmarkCheck size={14} strokeWidth={2} />
                      : <Plus size={14} strokeWidth={2} />}
                    {isInWatchlist ? "In Watchlist" : "Watchlist"}
                  </button>

                  {/* Watched */}
                  <button
                    onClick={toggleWatched}
                    className="inline-flex items-center gap-2 rounded-lg px-5 py-[11px] text-[13px] font-semibold transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-black focus-visible:ring-[#e8a020]/60"
                    style={
                      isWatched
                        ? { background: "rgba(74,222,128,0.08)", color: "rgb(74,222,128)", border: "0.75px solid rgba(74,222,128,0.28)" }
                        : { background: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.5)", border: "0.75px solid rgba(255,255,255,0.08)" }
                    }
                  >
                    <Eye size={13} fill={isWatched ? "currentColor" : "none"} strokeWidth={isWatched ? 0 : 1.5} />
                    {isWatched ? "Watched" : "Mark Watched"}
                  </button>

                  {/* Rating */}
                  <div
                    className="inline-flex items-center rounded-lg px-4 py-[10px]"
                    style={{
                      background: "rgba(255,255,255,0.04)",
                      border: "0.75px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <StarRatingPicker value={userRating} onChange={handleRatingChange} />
                  </div>
                </div>

              </div>
            </div>
          </div>

          {/* ── Divider ── */}
          <div
            className="mx-6 md:mx-12 lg:mx-16 my-8"
            style={{ height: "0.75px", background: "rgba(255,255,255,0.055)" }}
          />

          {/* ── Tabs ── */}
          <div className="px-6 md:px-12 lg:px-16 pb-20" id="ep-section" style={{ scrollMarginTop: 80 }}>
            <TabBar tabs={tabs} active={activeTab} onChange={setActiveTab} />

            <AnimatePresence mode="wait">
              <motion.div
                key={activeTab}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="pt-8"
              >
              {/* Episodes (TV only) */}
              {activeTab === "episodes" && mediaType === "tv" && (
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-6">
                    {totalSeasons > 1 && (
                      <SeasonPicker
                        totalSeasons={totalSeasons}
                        seasons={seasonList}
                        currentSeason={selectedSeason}
                        onChange={setSelectedSeason}
                      />
                    )}
                    <div
                      className="flex min-w-[180px] flex-1 items-center gap-2 rounded-full px-4 py-2"
                      style={{ background: "rgba(255,255,255,0.05)", border: "0.75px solid rgba(255,255,255,0.08)" }}
                    >
                      <Search size={13} style={{ color: "#555" }} />
                      <input
                        value={episodeSearch}
                        onChange={(e) => setEpisodeSearch(e.target.value)}
                        placeholder="Search episodes"
                        className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white/80 outline-none placeholder:text-[#444]"
                      />
                    </div>
                    <button
                      onClick={() => setEpisodeSortDesc((v) => !v)}
                      className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
                      style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.85)", border: "0.75px solid rgba(255,255,255,0.08)" }}
                    >
                      <ArrowUpDown size={12} />
                      {episodeSortDesc ? "Newest" : "Oldest"}
                    </button>
                    <button
                      onClick={() => markAllSeasonWatched(selectedSeason, countFor(selectedSeason))}
                      className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
                      style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.85)", border: "0.75px solid rgba(255,255,255,0.08)" }}
                      title="Mark all episodes this season as watched"
                    >
                      <Check size={12} />
                      Mark as watched
                    </button>
                    <button
                      onClick={playRandomEpisode}
                      className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold"
                      style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.85)", border: "0.75px solid rgba(255,255,255,0.08)" }}
                      title="Play a random episode from this season"
                    >
                      <Shuffle size={12} />
                      Random episode
                    </button>
                    {(watchedEps[String(selectedSeason)] ?? []).length > 0 && (
                      <button
                        onClick={() => resetSeasonWatched(selectedSeason)}
                        className="rounded-full px-4 py-2 text-[12.5px] font-semibold"
                        style={{ background: "rgba(255,255,255,0.03)", color: "rgba(255,255,255,0.3)", border: "0.75px solid rgba(255,255,255,0.08)" }}
                      >
                        Reset
                      </button>
                    )}
                  </div>

                  {loadingSeasons.has(selectedSeason) && !currentSeasonEpisodes.length ? (
                    <div className="flex items-center justify-center py-16">
                      <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/10 border-t-[#e8a020]" />
                    </div>
                  ) : filteredEpisodes.length ? (
                    <div className="flex flex-col gap-1">
                      {filteredEpisodes.map((ep) => (
                        <EpisodeRow
                          key={ep.id ?? ep.episode_number}
                          ep={ep}
                          watched={(watchedEps[String(selectedSeason)] ?? []).includes(ep.episode_number)}
                          active={selectedSeason === watchSeason && ep.episode_number === watchEpisode && watchMode}
                          onPlay={() => playEpisode(selectedSeason, ep.episode_number)}
                          onToggleWatched={() => toggleEpWatched(selectedSeason, ep.episode_number)}
                        />
                      ))}
                    </div>
                  ) : (
                    <p className="py-10 text-center text-[13px]" style={{ color: "#444" }}>
                      {episodeSearch ? "No episodes match your search." : "No episode data available."}
                    </p>
                  )}
                </div>
              )}

              {/* More like this */}
              {activeTab === "similar" && (
                similarItems.length ? (
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-x-4 gap-y-6">
                    {similarItems.map((it) => (
                      <PosterTile
                        key={it.id}
                        id={it.id}
                        mediaType={it.media_type === "movie" || it.media_type === "tv" ? it.media_type : mediaType}
                        title={it.title || it.name || "Untitled"}
                        posterPath={it.poster_path}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="py-10 text-center text-[13px]" style={{ color: "#444" }}>No similar titles found.</p>
                )
              )}

              {/* Cast */}
              {activeTab === "cast" && (
                (director || creators.length > 0 || topCast.length > 0) ? (
                  <div className="flex flex-wrap gap-6">
                    {director && (
                      <CastCard
                        name={director}
                        role="Director"
                        profilePath={directorProfilePath}
                        isCredit
                        onPersonClick={directorId ? () => navigate('/person/' + directorId) : undefined}
                      />
                    )}
                    {creators.map((c) => (
                      <CastCard key={c} name={c} role="Creator" profilePath={null} isCredit />
                    ))}
                    {topCast.map((m) => (
                      <CastCard
                        key={m.id}
                        name={m.name}
                        role={m.character || ""}
                        profilePath={m.profile_path}
                        onPersonClick={() => navigate('/person/' + m.id)}
                      />
                    ))}
                  </div>
                ) : (
                  <p className="py-10 text-center text-[13px]" style={{ color: "#444" }}>No cast info available.</p>
                )
              )}

              {/* Trailers */}
              {activeTab === "trailers" && (
                trailers.length ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                    {trailers.map((v) => (
                      <button
                        key={v.id}
                        onClick={() => window.open(`https://www.youtube.com/watch?v=${v.key}`, "_blank", "noopener,noreferrer")}
                        className="group flex flex-col gap-2 text-left"
                      >
                        <div className="relative overflow-hidden rounded-lg" style={{ aspectRatio: "16 / 9", background: "#0a0a0a" }}>
                          <img
                            src={`https://img.youtube.com/vi/${v.key}/hqdefault.jpg`}
                            alt={v.name}
                            className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
                            loading="lazy"
                          />
                          <div className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(0,0,0,0.25)" }}>
                            <PlayCircle size={40} style={{ color: "rgba(255,255,255,0.85)" }} />
                          </div>
                        </div>
                        <p className="truncate text-[12.5px] font-semibold text-white/80">{v.name}</p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="py-10 text-center text-[13px]" style={{ color: "#444" }}>No trailers available.</p>
                )
              )}

              {/* Ratings heatmap (TV only) */}
              {activeTab === "ratings" && mediaType === "tv" && (
                ratingsData ? (
                  <div className="flex flex-col gap-8 lg:flex-row">
                    <div className="flex-1 overflow-x-auto">
                      <div
                        className="grid gap-1"
                        style={{ gridTemplateColumns: `40px repeat(${ratingsData.seasons.length}, minmax(36px, 1fr))` }}
                      >
                        <div />
                        {ratingsData.seasons.map((s) => (
                          <div key={s} className="pb-2 text-center text-[11px] font-semibold" style={{ color: "#666" }}>S{s}</div>
                        ))}
                        {Array.from({ length: ratingsData.maxEpisodes }, (_, row) => row + 1).map((epNum) => (
                          <React.Fragment key={epNum}>
                            <div className="flex items-center text-[10px] font-semibold" style={{ color: "#555" }}>E{epNum}</div>
                            {ratingsData.seasons.map((s) => {
                              const ep = (seasonEpisodes[s] || []).find((e) => e.episode_number === epNum);
                              return (
                                <div
                                  key={s}
                                  title={ep ? `${ep.name} — ${ep.vote_average.toFixed(1)}` : undefined}
                                  className="flex aspect-square items-center justify-center rounded text-[10px] font-bold"
                                  style={{
                                    background: ep && ep.vote_average > 0 ? scoreColor(ep.vote_average) : "rgba(255,255,255,0.03)",
                                    color: ep && ep.vote_average > 0 ? "#000" : "transparent",
                                  }}
                                >
                                  {ep && ep.vote_average > 0 ? ep.vote_average.toFixed(1) : ""}
                                </div>
                              );
                            })}
                          </React.Fragment>
                        ))}
                      </div>
                      <div className="mt-6 flex items-center gap-3">
                        <span className="text-[11px]" style={{ color: "#555" }}>{ratingsData.min.toFixed(1)}</span>
                        <div className="h-2 flex-1 rounded-full" style={{ background: "linear-gradient(to right, rgba(248,81,73,0.75), rgba(232,160,32,0.75), rgba(74,222,128,0.75))" }} />
                        <span className="text-[11px]" style={{ color: "#555" }}>{ratingsData.max.toFixed(1)}</span>
                      </div>
                    </div>

                    <div className="flex w-full flex-col lg:w-64 lg:shrink-0">
                      {[
                        ratingsData.best && {
                          label: "Best episode",
                          value: ratingsData.best.score.toFixed(1),
                          color: "rgb(74,222,128)",
                          detail: `S${ratingsData.best.season}:E${ratingsData.best.ep} ${ratingsData.best.title}`,
                        },
                        ratingsData.worst && {
                          label: "Worst episode",
                          value: ratingsData.worst.score.toFixed(1),
                          color: "rgba(248,81,73,0.85)",
                          detail: `S${ratingsData.worst.season}:E${ratingsData.worst.ep} ${ratingsData.worst.title}`,
                        },
                        ratingsData.bestSeason && {
                          label: "Best season",
                          value: ratingsData.bestSeason.avg.toFixed(1),
                          color: "#e8a020",
                          detail: `Season ${ratingsData.bestSeason.season}`,
                        },
                        {
                          label: "Show average",
                          value: ratingsData.average.toFixed(1),
                          color: "rgba(237,232,222,0.9)",
                          detail: `${ratingsData.totalEpisodes} episodes`,
                        },
                      ].filter((row): row is { label: string; value: string; color: string; detail: string } => Boolean(row))
                        .map((row, i) => (
                          <div
                            key={row.label}
                            className="flex items-baseline gap-4 py-4"
                            style={i > 0 ? { borderTop: "0.75px solid rgba(255,255,255,0.06)" } : undefined}
                          >
                            <p className="font-serif text-[34px] leading-none" style={{ color: row.color }}>{row.value}</p>
                            <div className="min-w-0">
                              <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em]" style={{ color: "rgba(232,160,32,0.5)" }}>{row.label}</p>
                              <p className="truncate text-[12px]" style={{ color: "#888" }}>{row.detail}</p>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-center py-16">
                    <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/10 border-t-[#e8a020]" />
                  </div>
                )
              )}

              {/* Details */}
              {activeTab === "details" && (
                <div className="max-w-2xl">
                  {enriched?.tagline && (
                    <p className="font-serif text-[16px] mb-3" style={{ color: "rgba(232,160,32,0.7)" }}>"{enriched.tagline}"</p>
                  )}
                  {(enriched?.richPlot || data.overview) && (
                    <p className="text-[14px] leading-[1.75] mb-8" style={{ color: "rgba(255,255,255,0.6)" }}>
                      {enriched?.richPlot || data.overview}
                    </p>
                  )}
                  <div>
                    {[
                      ["Type", mediaType === "tv" ? "Series" : "Movie"],
                      ["First aired", formatAirDate(releaseDate) || "—"],
                      mediaType === "tv" && data.number_of_episodes
                        ? ["Episodes", `${data.number_of_episodes} in ${data.number_of_seasons} season${data.number_of_seasons !== 1 ? "s" : ""}`]
                        : null,
                      ["Status", data.status || "—"],
                      enriched?.networks?.length ? ["Network", enriched.networks.join(", ")] : null,
                      data.genres.length ? ["Genres", data.genres.map((g) => g.name).join(", ")] : null,
                      rating ? ["Rating", `${rating} from ${data.vote_count.toLocaleString()} votes`] : null,
                    ].filter((row): row is [string, string] => row !== null).map(([label, value], i) => (
                      <div
                        key={label}
                        className="grid grid-cols-[140px_1fr] gap-x-6 py-3"
                        style={i > 0 ? { borderTop: "0.75px solid rgba(255,255,255,0.055)" } : undefined}
                      >
                        <p className="text-[11px] font-semibold uppercase tracking-[0.1em]" style={{ color: "rgba(232,160,32,0.55)" }}>{label}</p>
                        <p className="text-[13.5px]" style={{ color: "rgba(255,255,255,0.82)" }}>{value}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              </motion.div>
            </AnimatePresence>
          </div>
        </>
      )}

      {/* ── Footer ── */}
      <footer
        className="border-t px-6 md:px-12 py-8 text-center text-[11px]"
        style={{ borderColor: "rgba(255,255,255,0.04)", color: "rgba(255,255,255,0.16)" }}
      >
        Data provided by{" "}
        <a
          href="https://www.themoviedb.org"
          target="_blank"
          rel="noopener noreferrer"
          className="hover:text-white/40 transition-colors"
        >
          TMDB
        </a>
      </footer>
    </div>
  );
}
