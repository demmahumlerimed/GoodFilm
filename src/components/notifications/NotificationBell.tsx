import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, Check, Film } from "lucide-react";
import { cn } from "../../utils/cn";
import { posterUrl, type ScheduleEntry } from "../../services/schedule";
import type { MediaType } from "../../types";

function relativeDate(iso: string): string {
  const days = Math.round((Date.now() - new Date(iso + "T00:00:00").getTime()) / 86_400_000);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return `${days} days ago`;
}

export function NotificationBell({
  notifications,
  unreadCount,
  onMarkAllRead,
  onOpenItem,
  size = 18,
  buttonClassName = "h-9 w-9 coarse:h-11 coarse:w-11 text-[rgba(245,239,225,0.75)] hover:text-[#f5efe1]",
}: {
  notifications: ScheduleEntry[];
  unreadCount: number;
  onMarkAllRead: () => void;
  onOpenItem: (tmdbId: number, mediaType: MediaType) => void;
  size?: number;
  buttonClassName?: string;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className={cn("relative flex items-center justify-center rounded-full transition-colors duration-150", buttonClassName)}
        aria-label="Notifications"
      >
        <Bell size={size} strokeWidth={2} />
        {unreadCount > 0 && (
          <span
            className="absolute right-1 top-1 flex h-[15px] min-w-[15px] items-center justify-center rounded-full px-[3px] text-[9px] font-bold text-black"
            style={{ background: "#e8a020" }}
          >
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute right-0 top-full z-50 mt-2 w-[320px] overflow-hidden rounded-[14px] border border-white/10 bg-[#111318] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3">
              <span className="text-[13px] font-bold text-white">Notifications</span>
              {notifications.length > 0 && (
                <button
                  onClick={onMarkAllRead}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#e8a020] transition hover:brightness-110"
                >
                  <Check size={11} /> Mark all read
                </button>
              )}
            </div>
            <div className="max-h-[360px] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
                  <Bell size={20} className="text-white/20" />
                  <p className="text-[12px] text-white/40">You're all caught up</p>
                </div>
              ) : (
                notifications.map((n) => (
                  <button
                    key={n.key}
                    onClick={() => { onOpenItem(n.tmdbId, n.mediaType); setOpen(false); }}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition hover:bg-white/[0.05]"
                  >
                    <div className="h-[46px] w-[46px] shrink-0 overflow-hidden rounded-[8px] bg-white/[0.06]">
                      {posterUrl(n.posterPath) ? (
                        <img src={posterUrl(n.posterPath)!} alt={n.title} className="h-full w-full object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Film size={14} className="text-white/20" />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[12.5px] font-semibold text-white">{n.title}</p>
                      <p className="truncate text-[11px] text-white/45">
                        {n.kind === "episode"
                          ? `Season ${n.season}, Episode ${n.episode}${n.episodeName ? ` · ${n.episodeName}` : ""}`
                          : "Now available"}
                      </p>
                    </div>
                    <span className={cn("shrink-0 text-[10px]", "text-white/30")}>{relativeDate(n.date)}</span>
                  </button>
                ))
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
