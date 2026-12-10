// ─────────────────────────────────────────────────────────────────────────────
// GoodFilm — Notifications for episode/movie releases on followed titles.
// Pull-based: checks followed items' known air/release dates against a
// locally-stored "seen" set, no backend/push infrastructure required.
// ─────────────────────────────────────────────────────────────────────────────

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchScheduleForLibrary, type ScheduleEntry } from "../services/schedule";
import type { UserLibrary } from "../types";

const SEEN_KEY = "goodfilm_notif_seen";
const MIN_RECHECK_MS = 15 * 60 * 1000; // avoid re-fetching on every render/library tick

function loadSeen(): Record<string, true> {
  try {
    const raw = localStorage.getItem(SEEN_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveSeen(seen: Record<string, true>): void {
  localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
}

export function useNotifications(library: UserLibrary) {
  const [notifications, setNotifications] = useState<ScheduleEntry[]>([]);
  const lastCheckRef = useRef(0);

  const followKey = [
    ...library.watchlist, ...library.watchingItems, ...(library.waitingItems || []),
  ].map((i) => `${i.mediaType}-${i.id}`).sort().join(",");

  const refresh = useCallback(async () => {
    lastCheckRef.current = Date.now();
    const entries = await fetchScheduleForLibrary(library);
    const today = new Date().toISOString().slice(0, 10);
    const seen = loadSeen();
    const newOnes = entries.filter((e) => e.date <= today && !seen[e.key]);
    setNotifications(newOnes);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [followKey]);

  useEffect(() => {
    if (Date.now() - lastCheckRef.current < MIN_RECHECK_MS) return;
    refresh();
  }, [refresh]);

  const markAllRead = useCallback(() => {
    const seen = loadSeen();
    notifications.forEach((n) => { seen[n.key] = true; });
    saveSeen(seen);
    setNotifications([]);
  }, [notifications]);

  return { notifications, unreadCount: notifications.length, markAllRead, refresh };
}
