// ─────────────────────────────────────────────────────────────────────────────
// GoodFilm — Schedule tab: calendar of upcoming air/release dates for titles
// the user follows (watchlist / watching / waiting). Modeled on vivarium.st's
// day-strip + grouped-grid schedule layout.
// ─────────────────────────────────────────────────────────────────────────────

import { useEffect, useState } from "react";
import { Calendar, Film, Star } from "lucide-react";
import { fetchScheduleForLibrary, posterUrl, type ScheduleEntry } from "../../services/schedule";
import type { MediaType, UserLibrary } from "../../types";

function dayKey(iso: string): string {
  return iso.slice(0, 10);
}

function dayLabel(date: Date, isToday: boolean, isTomorrow: boolean): string {
  if (isToday) return "Today";
  if (isTomorrow) return "Tomorrow";
  return date.toLocaleDateString("en-US", { weekday: "short", day: "numeric" });
}

function fullDayLabel(date: Date, isToday: boolean, isTomorrow: boolean): string {
  const base = date.toLocaleDateString("en-US", { month: "long", day: "numeric" });
  if (isToday) return `Today · ${base}`;
  if (isTomorrow) return `Tomorrow · ${base}`;
  return date.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric" });
}

export function ScheduleView({
  library,
  onOpen,
}: {
  library: UserLibrary;
  onOpen: (tmdbId: number, mediaType: MediaType) => void;
}) {
  const [entries, setEntries] = useState<ScheduleEntry[] | null>(null);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const followKey = [
    ...library.watchlist, ...library.watchingItems, ...(library.waitingItems || []),
  ].map((i) => `${i.mediaType}-${i.id}`).sort().join(",");

  useEffect(() => {
    let cancelled = false;
    setEntries(null);
    fetchScheduleForLibrary(library).then((e) => { if (!cancelled) setEntries(e); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followKey]);

  const todayKey = dayKey(new Date().toISOString());

  // Next 7 days, each with a count of entries landing on it.
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    const key = dayKey(d.toISOString());
    const count = (entries || []).filter((e) => dayKey(e.date) === key).length;
    return { key, date: d, count, isToday: i === 0, isTomorrow: i === 1 };
  });

  const activeDay = selectedDay ?? todayKey;
  const activeDayInfo = days.find((d) => d.key === activeDay) || days[0];
  const dayEntries = (entries || []).filter((e) => dayKey(e.date) === activeDay);

  return (
    <div className="pb-8">
      <div className="mb-6 flex items-center gap-2.5">
        <Calendar size={20} style={{ color: "var(--gf-amber)" }} />
        <h1 className="text-[22px] font-black tracking-[-0.02em] text-white">Schedule</h1>
      </div>

      {/* Day strip */}
      <div className="-mx-3 mb-6 flex gap-2 overflow-x-auto px-3 pb-1 sm:-mx-5 sm:px-5 lg:-mx-10 lg:px-10 xl:-mx-14 xl:px-14 [scrollbar-width:none]">
        {days.map((d) => {
          const active = d.key === activeDay;
          return (
            <button
              key={d.key}
              onClick={() => setSelectedDay(d.key)}
              className="flex shrink-0 flex-col items-center gap-1 rounded-[12px] px-4 py-2 transition"
              style={{
                background: active ? "rgba(232,160,32,0.14)" : "rgba(255,255,255,0.03)",
                border: active ? "1px solid rgba(232,160,32,0.4)" : "1px solid rgba(245,239,225,0.08)",
              }}
            >
              <span
                className="text-[12px] font-bold"
                style={{ color: active ? "var(--gf-amber)" : "var(--gf-cream)" }}
              >
                {dayLabel(d.date, d.isToday, d.isTomorrow)}
              </span>
              <span className="text-[10px] font-semibold" style={{ color: active ? "var(--gf-amber)" : "var(--gf-muted)" }}>
                {d.count}
              </span>
            </button>
          );
        })}
      </div>

      <h2 className="mb-4 text-[15px] font-bold text-white/85">
        {fullDayLabel(activeDayInfo.date, activeDayInfo.isToday, activeDayInfo.isTomorrow)}
      </h2>

      {entries === null ? (
        <div className="flex items-center justify-center py-20">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-white/15 border-t-[#e8a020]" />
        </div>
      ) : dayEntries.length === 0 ? (
        <div className="flex flex-col items-center gap-2.5 py-20 text-center">
          <Calendar size={22} className="text-white/20" />
          <p className="text-[13px] text-white/40">Nothing airing or releasing this day</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {dayEntries.map((e) => (
            <button key={e.key} onClick={() => onOpen(e.tmdbId, e.mediaType)} className="group text-left">
              <div className="relative aspect-[16/9] overflow-hidden rounded-[10px] bg-[#0d0f14] shadow-[0_8px_24px_rgba(0,0,0,0.45)]">
                {posterUrl(e.posterPath) ? (
                  <img
                    src={posterUrl(e.posterPath)!}
                    alt={e.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.06]"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center">
                    <Film size={20} className="text-white/20" />
                  </div>
                )}
                <div
                  className="absolute left-2 top-2 flex items-center gap-1 rounded-full px-[7px] py-[3px] text-[9px] font-bold uppercase tracking-[0.05em]"
                  style={{
                    background: activeDayInfo.isToday ? "rgba(232,160,32,0.16)" : "rgba(10,8,7,0.8)",
                    border: `1px solid ${activeDayInfo.isToday ? "rgba(232,160,32,0.45)" : "rgba(255,255,255,0.14)"}`,
                    color: activeDayInfo.isToday ? "var(--gf-amber)" : "rgba(245,239,225,0.75)",
                  }}
                >
                  {e.kind === "premiere" ? <Star size={8.5} /> : null}
                  {e.kind === "premiere" ? "Premiere" : activeDayInfo.isToday ? "Today" : dayLabel(activeDayInfo.date, activeDayInfo.isToday, activeDayInfo.isTomorrow)}
                </div>
              </div>
              <p className="mt-2 line-clamp-1 text-[13px] font-semibold text-white">{e.title}</p>
              <p className="line-clamp-1 text-[11px] text-white/40">
                {e.kind === "episode" ? `Season ${e.season}, Episode ${e.episode}` : "Premiere"}
              </p>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
