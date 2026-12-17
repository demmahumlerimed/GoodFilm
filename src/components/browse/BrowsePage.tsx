import { useEffect, useMemo, useState, useCallback } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Search, X, ChevronDown, Plus, Check, Shuffle, Film } from "lucide-react";
import { tmdbFetch } from "../../services/tmdb";
import { POSTER_BASE } from "../../config";
import { getTitle, getYear, keyFor } from "../../utils/library";
import { useBrowseCatalog, type CatalogOption } from "../../hooks/useBrowseCatalog";
import type { MediaItem, MediaType } from "../../types";

// ── Torn-paper bottom edge, evoking the reference's ripped-ticket poster cards ──
function tornEdgeClipPath(teeth = 8): string {
  const points = ["0% 0%", "100% 0%"];
  for (let i = 0; i <= teeth; i++) {
    const x = 100 - (i / teeth) * 100;
    points.push(`${x}% ${i % 2 === 0 ? "100%" : "95%"}`);
  }
  return `polygon(${points.join(", ")})`;
}
const TORN_EDGE = tornEdgeClipPath();

// ── Shared pill-dropdown used for every filter ────────────────────────────────

function FilterDropdown({
  label,
  value,
  options,
  onChange,
  searchable,
}: {
  label: string;
  value: string;
  options: CatalogOption[];
  onChange: (v: string) => void;
  searchable?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const selected = options.find((o) => o.value === value);
  const filtered = searchable && query.trim()
    ? options.filter((o) => o.label.toLowerCase().includes(query.trim().toLowerCase()))
    : options;

  return (
    <div className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold transition"
        style={{
          background: value ? "rgba(232,160,32,0.12)" : "rgba(255,255,255,0.05)",
          color: value ? "#e8a020" : "rgba(255,255,255,0.7)",
          border: value ? "0.75px solid rgba(232,160,32,0.3)" : "0.75px solid rgba(255,255,255,0.08)",
        }}
      >
        {selected ? selected.label : label}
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
              transition={{ duration: 0.15 }}
              className="absolute left-0 top-[calc(100%+6px)] z-40 max-h-72 w-52 overflow-y-auto rounded-xl py-1.5"
              style={{ background: "rgba(10,10,10,0.98)", border: "0.75px solid rgba(255,255,255,0.1)", boxShadow: "0 16px 48px rgba(0,0,0,0.6)" }}
            >
              {searchable && (
                <div className="sticky top-0 px-2 pb-1.5" style={{ background: "rgba(10,10,10,0.98)" }}>
                  <input
                    autoFocus
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder={`Search ${label.toLowerCase()}…`}
                    className="w-full rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px] text-white outline-none placeholder:text-white/30"
                  />
                </div>
              )}
              <button
                onClick={() => { onChange(""); setOpen(false); }}
                className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] transition hover:bg-white/[0.04]"
                style={{ color: !value ? "#e8a020" : "rgba(255,255,255,0.6)" }}
              >
                {!value ? <Check size={13} /> : <span className="w-[13px]" />}
                Any {label}
              </button>
              {filtered.map((o) => (
                <button
                  key={o.value}
                  onClick={() => { onChange(o.value); setOpen(false); setQuery(""); }}
                  className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-[13px] transition hover:bg-white/[0.04]"
                  style={{ color: value === o.value ? "#e8a020" : "rgba(255,255,255,0.85)" }}
                >
                  {value === o.value ? <Check size={13} /> : <span className="w-[13px]" />}
                  <span className="truncate">{o.label}</span>
                </button>
              ))}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Poster card ────────────────────────────────────────────────────────────────

function BrowseCard({
  item,
  mediaType,
  genreMap,
  inWatchlist,
  inWatched,
  onOpen,
  onToggleWatchlist,
  onToggleWatched,
}: {
  item: MediaItem;
  mediaType: MediaType;
  genreMap: Map<number, string>;
  inWatchlist: boolean;
  inWatched: boolean;
  onOpen: () => void;
  onToggleWatchlist: () => void;
  onToggleWatched: () => void;
}) {
  const genreName = item.genre_ids?.map((id) => genreMap.get(id)).find(Boolean);
  return (
    <div className="flex flex-col gap-2">
      <button
        onClick={onOpen}
        className="group relative block w-full overflow-hidden bg-white/[0.04]"
        style={{ aspectRatio: "2 / 3", clipPath: TORN_EDGE, borderRadius: "10px 10px 0 0" }}
      >
        {item.poster_path ? (
          <img
            src={`${POSTER_BASE}${item.poster_path}`}
            alt={getTitle(item)}
            loading="lazy"
            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center">
            <Film size={28} className="text-white/10" />
          </div>
        )}
        <div className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/15" />
        <div className="absolute right-1.5 top-1.5 flex flex-col gap-1.5 opacity-0 transition-opacity group-hover:opacity-100 [@media(hover:none)]:opacity-100">
          <span
            role="button"
            tabIndex={-1}
            onClick={(e) => { e.stopPropagation(); onToggleWatchlist(); }}
            className="flex h-7 w-7 items-center justify-center rounded-full"
            style={{
              background: inWatchlist ? "#e8a020" : "rgba(0,0,0,0.65)",
              color: inWatchlist ? "#000" : "#fff",
              border: inWatchlist ? "none" : "0.75px solid rgba(255,255,255,0.25)",
            }}
            title={inWatchlist ? "Remove from watchlist" : "Add to watchlist"}
          >
            <Plus size={14} strokeWidth={2.5} style={{ transform: inWatchlist ? "rotate(45deg)" : "none" }} />
          </span>
          <span
            role="button"
            tabIndex={-1}
            onClick={(e) => { e.stopPropagation(); onToggleWatched(); }}
            className="flex h-7 w-7 items-center justify-center rounded-full"
            style={{
              background: inWatched ? "rgb(74,222,128)" : "rgba(0,0,0,0.65)",
              color: inWatched ? "#000" : "#fff",
              border: inWatched ? "none" : "0.75px solid rgba(255,255,255,0.25)",
            }}
            title={inWatched ? "Unmark watched" : "Mark as watched"}
          >
            <Check size={14} strokeWidth={2.5} />
          </span>
        </div>
      </button>
      <button onClick={onOpen} className="text-left">
        <p className="truncate text-[12.5px] font-semibold text-white/90">{getTitle(item)}</p>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px]" style={{ color: "#666" }}>
          {item.vote_average != null && item.vote_average > 0 && (
            <span className="font-semibold" style={{ color: "#e8a020" }}>★ {item.vote_average.toFixed(1)}</span>
          )}
          <span>{getYear(item)}</span>
          {genreName && <span className="truncate">{genreName}</span>}
        </div>
      </button>
    </div>
  );
}

// ── Browse page ────────────────────────────────────────────────────────────────

type SortKey = "popularity.desc" | "vote_average.desc" | "date.desc";

export function BrowsePage({
  mediaType,
  title,
  onOpen,
  onToggleWatchlist,
  onToggleWatched,
  watchlistKeys,
  watchedKeys,
}: {
  mediaType: MediaType;
  title: string;
  onOpen: (item: MediaItem, mediaType: MediaType) => void;
  onToggleWatchlist: (item: MediaItem, mediaType: MediaType) => void;
  onToggleWatched: (item: MediaItem, mediaType: MediaType) => void;
  watchlistKeys: Set<string>;
  watchedKeys: Set<string>;
}) {
  const catalog = useBrowseCatalog(mediaType);
  const genreMap = useMemo(() => new Map(catalog.genres.map((g) => [Number(g.value), g.label])), [catalog.genres]);

  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<SortKey>("popularity.desc");
  const [genre, setGenre] = useState("");
  const [year, setYear] = useState("");
  const [rating, setRating] = useState("");
  const [service, setService] = useState("");
  const [country, setCountry] = useState("");
  const [language, setLanguage] = useState("");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<MediaItem[]>([]);
  const [totalResults, setTotalResults] = useState(0);
  const [loading, setLoading] = useState(true);

  const years = useMemo(() => {
    const current = new Date().getFullYear();
    return Array.from({ length: current - 1920 + 2 }, (_, i) => String(current + 1 - i))
      .map((y) => ({ value: y, label: y }));
  }, []);
  const ratings = [9, 8, 7, 6, 5].map((r) => ({ value: String(r), label: `${r}+` }));

  // Reset to page 1 whenever a filter/sort/search changes
  useEffect(() => { setPage(1); }, [search, sort, genre, year, rating, service, country, language, mediaType]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    const dateField = mediaType === "movie" ? "primary_release_date" : "first_air_date";
    const yearField = mediaType === "movie" ? "primary_release_year" : "first_air_date_year";
    const sortBy = sort === "date.desc" ? `${dateField}.desc` : sort;

    const req = search.trim()
      ? tmdbFetch<{ results: MediaItem[]; total_results: number }>(`/search/${mediaType}`, {
          query: search.trim(),
          page: String(page),
        })
      : tmdbFetch<{ results: MediaItem[]; total_results: number }>(`/discover/${mediaType}`, {
          sort_by: sortBy,
          page: String(page),
          ...(genre ? { with_genres: genre } : {}),
          ...(year ? { [yearField]: year } : {}),
          ...(rating ? { "vote_average.gte": rating } : {}),
          ...(service ? { with_watch_providers: service, watch_region: "US" } : {}),
          ...(country ? { with_origin_country: country } : {}),
          ...(language ? { with_original_language: language } : {}),
        });

    req
      .then((res) => {
        if (cancelled) return;
        setResults((prev) => (page === 1 ? (res.results || []) : [...prev, ...(res.results || [])]));
        setTotalResults(res.total_results || 0);
      })
      .catch(() => { if (!cancelled && page === 1) { setResults([]); setTotalResults(0); } })
      .finally(() => { if (!cancelled) setLoading(false); });

    return () => { cancelled = true; };
  }, [mediaType, search, sort, genre, year, rating, service, country, language, page]);

  const surpriseMe = useCallback(() => {
    if (!results.length) return;
    const pick = results[Math.floor(Math.random() * results.length)];
    onOpen(pick, mediaType);
  }, [results, mediaType, onOpen]);

  const totalPages = Math.min(Math.ceil(totalResults / 20) || 1, 500);

  return (
    <div className="px-3 sm:px-5 lg:px-10 xl:px-14 pt-4 sm:pt-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
        <div>
          <h1 className="text-[28px] font-black tracking-[-0.03em] text-white sm:text-[34px]">{title}</h1>
          <p className="mt-1 text-[12px] text-white/40">{totalResults.toLocaleString()} titles</p>
        </div>
        <div className="flex items-center gap-1 rounded-full p-1" style={{ background: "rgba(255,255,255,0.04)" }}>
          {([
            ["popularity.desc", "Popular"],
            ["vote_average.desc", "Top rated"],
            ["date.desc", "Newest"],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setSort(key)}
              className="rounded-full px-3.5 py-1.5 text-[12.5px] font-semibold transition"
              style={sort === key ? { background: "#e8a020", color: "#000" } : { color: "rgba(255,255,255,0.5)" }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-5">
        <div
          className="flex min-w-[160px] flex-1 items-center gap-2 rounded-full px-4 py-2"
          style={{ background: "rgba(255,255,255,0.05)", border: "0.75px solid rgba(255,255,255,0.08)" }}
        >
          <Search size={13} style={{ color: "#555" }} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`Search ${mediaType === "movie" ? "movies" : "series"}…`}
            className="min-w-0 flex-1 bg-transparent text-[12.5px] text-white/80 outline-none placeholder:text-[#444]"
          />
          {search && (
            <button onClick={() => setSearch("")} style={{ color: "#555" }}><X size={13} /></button>
          )}
        </div>
        <FilterDropdown label="Genre" value={genre} options={catalog.genres} onChange={setGenre} searchable />
        <FilterDropdown label="Year" value={year} options={years} onChange={setYear} searchable />
        <FilterDropdown label="Service" value={service} options={catalog.services} onChange={setService} searchable />
        <FilterDropdown label="Country" value={country} options={catalog.countries} onChange={setCountry} searchable />
        <FilterDropdown label="Language" value={language} options={catalog.languages} onChange={setLanguage} searchable />
        <FilterDropdown label="Rating" value={rating} options={ratings} onChange={setRating} />
        <button
          onClick={surpriseMe}
          className="ml-auto inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-[12.5px] font-semibold transition"
          style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.7)", border: "0.75px solid rgba(255,255,255,0.08)" }}
        >
          <Shuffle size={13} />
          Surprise me
        </button>
      </div>

      {loading && page === 1 ? (
        <div className="flex items-center justify-center py-24">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/10 border-t-[#e8a020]" />
        </div>
      ) : results.length === 0 ? (
        <p className="py-24 text-center text-[13px]" style={{ color: "#444" }}>
          {search ? "No titles match your search." : "No titles match these filters."}
        </p>
      ) : (
        <>
          <div className="grid gap-x-4 gap-y-7" style={{ gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))" }}>
            {results.map((item) => {
              const k = keyFor({ id: item.id, mediaType });
              return (
                <BrowseCard
                  key={k}
                  item={item}
                  mediaType={mediaType}
                  genreMap={genreMap}
                  inWatchlist={watchlistKeys.has(k)}
                  inWatched={watchedKeys.has(k)}
                  onOpen={() => onOpen(item, mediaType)}
                  onToggleWatchlist={() => onToggleWatchlist(item, mediaType)}
                  onToggleWatched={() => onToggleWatched(item, mediaType)}
                />
              );
            })}
          </div>

          {page < totalPages && (
            <div className="mt-8 flex justify-center">
              <button
                onClick={() => setPage((p) => p + 1)}
                disabled={loading}
                className="rounded-full px-6 py-2.5 text-[13px] font-semibold transition disabled:opacity-50"
                style={{ background: "rgba(255,255,255,0.05)", color: "rgba(255,255,255,0.75)", border: "0.75px solid rgba(255,255,255,0.08)" }}
              >
                {loading ? "Loading…" : "Load more"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
