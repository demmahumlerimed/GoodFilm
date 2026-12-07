import { useEffect, useState } from "react";
import { motion } from "framer-motion";

const SLOW_AFTER_MS = 10_000;

// Three light streaks sweeping across the canvas while the embed resolves.
const STREAKS = [
  { d: "M-40 150 C 220 140, 420 150, 520 190 S 760 260, 880 270", delay: 0 },
  { d: "M-40 210 C 180 205, 360 215, 470 240 S 700 300, 880 330", delay: 0.35 },
  { d: "M320 236 C 420 236, 480 222, 520 200", delay: 0.7 },
];

/**
 * Full-cover loading state for the stream iframe. After 10s it offers the
 * next server, since a stuck embed rarely recovers on its own.
 */
export function StreamLoader({
  serverName,
  nextServerName,
  onTryNext,
  compact = false,
}: {
  serverName: string;
  nextServerName?: string;
  onTryNext?: () => void;
  compact?: boolean;
}) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = window.setTimeout(() => setSlow(true), SLOW_AFTER_MS);
    return () => window.clearTimeout(t);
  }, []);

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="absolute inset-0 z-[15] flex items-center justify-center overflow-hidden bg-[var(--gf-bg-deep)]"
    >
      <svg
        viewBox="0 0 800 400"
        preserveAspectRatio="xMidYMid slice"
        className="pointer-events-none absolute inset-0 h-full w-full"
        aria-hidden
      >
        {STREAKS.map((s, i) => (
          <motion.path
            key={i}
            d={s.d}
            fill="none"
            stroke="var(--gf-amber)"
            strokeWidth={1.4}
            strokeLinecap="round"
            initial={{ pathLength: 0, pathOffset: 0, opacity: 0 }}
            animate={{ pathLength: [0, 0.55, 0], pathOffset: [0, 0.2, 1], opacity: [0, 0.8, 0] }}
            transition={{ duration: 2.6, repeat: Infinity, delay: s.delay, ease: "easeInOut" }}
            style={{ filter: "drop-shadow(0 0 6px var(--gf-amber-glow))" }}
          />
        ))}
      </svg>

      <div className="relative flex flex-col items-center gap-3 px-6 text-center">
        <span
          className={
            compact
              ? "text-[11px] font-semibold uppercase tracking-[0.18em] text-[var(--gf-text-muted)]"
              : "text-[12px] font-semibold uppercase tracking-[0.2em] text-[var(--gf-text-muted)]"
          }
        >
          Connecting to {serverName}
        </span>

        {slow && onTryNext && nextServerName && (
          <motion.div
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="flex flex-col items-center gap-2"
          >
            <span className="text-[12px] text-[var(--gf-text-dim)]">This server is slow right now.</span>
            <button
              onClick={onTryNext}
              className="min-h-[44px] rounded-full border border-[var(--gf-amber-glow)] bg-[var(--gf-amber-subtle)] px-5 text-[12px] font-bold text-[var(--gf-amber)] transition hover:bg-[var(--gf-amber-glow)]"
            >
              Try {nextServerName}
            </button>
          </motion.div>
        )}
      </div>
    </motion.div>
  );
}
