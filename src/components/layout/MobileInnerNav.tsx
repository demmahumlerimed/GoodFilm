/**
 * GoodFilm — Mobile nav for inner screens (title detail, person, watch mode).
 *
 * Home's MobileTopBar lives inside App, so routed pages (/media/*, /person/*)
 * had no header on phones at all. This gives them one: back button (top-left),
 * logo/home link, search — plus the same floating bottom dock Home uses.
 * Phone only (< md); desktop keeps TopPillNav.
 */

import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, Home, Search, X } from "lucide-react";
import { useMultiSearch } from "../../hooks/useMultiSearch";
import { getTitle } from "../../utils/library";
import { POSTER_BASE } from "../../config";
import { MobileBottomNav } from "./MobileBottomNav";
import { TAB_TO_PATH } from "../../App";
import type { Tab } from "../../types";

export function MobileInnerNav() {
  const navigate = useNavigate();
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const { results, loading } = useMultiSearch(query);
  const closeSearch = () => { setSearchOpen(false); setQuery(""); };
  const onSearchOpen = () => setSearchOpen(true);
  const location = useLocation();

  // "default" key = this is the first entry of the session (deep link), so
  // history.back() would leave the site — send them Home instead.
  const goBack = () => {
    if (location.key !== "default") navigate(-1);
    else navigate("/");
  };

  return (
    <>
      <header
        className="sticky top-0 z-[60] md:hidden"
        style={{
          paddingTop: "env(safe-area-inset-top, 0px)",
          background: "rgba(12,13,17,0.92)",
          backdropFilter: "blur(24px) saturate(160%)",
          WebkitBackdropFilter: "blur(24px) saturate(160%)",
          borderBottom: "0.75px solid rgba(214,207,192,0.1)",
        }}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-1.5">
          <button
            onClick={goBack}
            aria-label="Go back"
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.06] text-white/80 active:bg-white/10"
          >
            <ArrowLeft size={19} />
          </button>

          <Link to="/" aria-label="GoodFilm home" className="flex items-center gap-2">
            <img src="/app-icon.png" alt="" className="h-[26px] w-[26px] shrink-0 rounded-[6px]" />
            <span className="font-body text-[15px] font-bold uppercase tracking-[0.16em] text-[#f5efe1]">GoodFilm</span>
          </Link>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onSearchOpen}
              aria-label="Search"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.06] text-white/70 active:bg-white/10"
            >
              <Search size={18} />
            </button>
            <Link
              to="/"
              aria-label="Home"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.06] text-white/70 active:bg-white/10"
            >
              <Home size={18} />
            </Link>
          </div>
        </div>
      </header>

      {searchOpen && (
        <div className="fixed inset-0 z-[80] flex flex-col bg-[#0C0D11] md:hidden" style={{ paddingTop: "env(safe-area-inset-top, 0px)" }}>
          <div className="flex items-center gap-2 px-3 py-2">
            <div className="flex min-h-[44px] flex-1 items-center gap-2 rounded-full bg-white/[0.07] px-4">
              <Search size={16} className="text-white/40" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search movies & series"
                enterKeyHint="search"
                className="min-w-0 flex-1 bg-transparent text-[16px] text-white outline-none placeholder:text-white/30"
              />
            </div>
            <button onClick={closeSearch} aria-label="Close search" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.06] text-white/70">
              <X size={18} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-8">
            {loading && <p className="px-2 py-4 text-[13px] text-white/40">Searching…</p>}
            {results.slice(0, 20).map((r) => {
              const type = r.media_type || (r.first_air_date ? "tv" : "movie");
              const year = (r.release_date || r.first_air_date || "").slice(0, 4);
              return (
                <button
                  key={`${type}-${r.id}`}
                  onClick={() => { closeSearch(); navigate(`/media/${type}/${r.id}`); }}
                  className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left active:bg-white/[0.06]"
                >
                  <div className="h-[60px] w-10 shrink-0 overflow-hidden rounded-md bg-white/[0.05]">
                    {r.poster_path && <img src={`${POSTER_BASE}${r.poster_path}`} alt="" className="h-full w-full object-cover" />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[14px] font-semibold text-white/90">{getTitle(r)}</p>
                    <p className="text-[11px] uppercase tracking-wide text-white/40">{type === "tv" ? "Series" : "Movie"}{year ? ` · ${year}` : ""}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <MobileBottomNav
        activeTab={"profile" as Tab}
        setActiveTab={(tab) => navigate(TAB_TO_PATH[tab] ?? "/")}
        onSearchOpen={onSearchOpen}
      />
    </>
  );
}
