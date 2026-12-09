/**
 * GoodFilm — Mobile Top Bar
 *
 * Replaces the full desktop TopPillNav on phone-sized screens.
 * Compact, sticky, frosted-glass header containing:
 *   • GoodFilm logo (taps → Home)
 *   • Search icon button
 *   • Profile / avatar button
 *
 * Visible only below the md (768 px) breakpoint.
 */

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { Film, Search, Settings, User } from "lucide-react";
import { cn } from "../../utils/cn";
import { NotificationBell } from "../notifications/NotificationBell";
import { useNotifications } from "../../hooks/useNotifications";
import type { Tab, CloudUser, UserProfile, UserLibrary, MediaType } from "../../types";

interface MobileTopBarProps {
  activeTab: Tab;
  setActiveTab: (tab: Tab) => void;
  onSearchOpen: () => void;
  onProfileOpen: () => void;
  onSettingsOpen: () => void;
  currentUser: CloudUser | null;
  userProfile: UserProfile | null;
  library: UserLibrary;
  onOpenItem: (tmdbId: number, mediaType: MediaType) => void;
}

export function MobileTopBar({
  setActiveTab,
  onSearchOpen,
  onProfileOpen,
  currentUser,
  userProfile,
  library,
  onOpenItem,
}: MobileTopBarProps) {
  const { notifications, unreadCount, markAllRead } = useNotifications(library);
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 12);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header
      className="sticky top-0 z-[60] md:hidden transition-all duration-300"
      style={{
        background: scrolled ? "rgba(12,13,17,0.96)" : "rgba(12,13,17,0.0)",
        backdropFilter: scrolled ? "blur(28px) saturate(160%)" : "blur(8px)",
        WebkitBackdropFilter: scrolled ? "blur(28px) saturate(160%)" : "blur(8px)",
        borderBottom: scrolled ? "0.75px solid rgba(214,207,192,0.1)" : "0.75px solid transparent",
        isolation: "isolate",
      }}
    >
      {/* Bottom hairline (always subtle) */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-px bg-[rgba(255,220,215,0.05)]" />

      <div className="relative flex items-center justify-between px-4 py-3">
        {/* ── Left: Logo ── */}
        <Link
          to="/"
          onClick={() => setActiveTab("home")}
          className="flex items-center gap-2"
          aria-label="GoodFilm home"
        >
          <div className="flex h-[30px] w-[30px] items-center justify-center rounded-full bg-[#e8a020] shadow-[0_0_12px_rgba(239,180,63,0.35)]">
            <Film size={13} className="text-black" />
          </div>
          <span className="text-[15px] font-black tracking-[-0.04em] text-white">
            GoodFilm
          </span>
        </Link>

        {/* ── Right: Actions ── */}
        <div className="flex items-center gap-2">
          {/* Search */}
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={onSearchOpen}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-white/[0.06] text-white/55 transition active:bg-white/10"
            aria-label="Search"
          >
            <Search size={17} />
          </motion.button>

          {/* Notifications */}
          <NotificationBell
            notifications={notifications}
            unreadCount={unreadCount}
            onMarkAllRead={markAllRead}
            onOpenItem={onOpenItem}
            size={17}
            buttonClassName="h-11 w-11 bg-white/[0.06] text-white/55 active:bg-white/10"
          />

          {/* Profile / Avatar */}
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={onProfileOpen}
            className={cn(
              "flex h-11 w-11 items-center justify-center rounded-full border transition",
              currentUser
                ? "border-[#e8a020]/35 bg-[#e8a020]/12 text-[#e8a020]"
                : "border-white/10 bg-white/[0.05] text-white/50"
            )}
            aria-label="Profile"
          >
            {currentUser && userProfile ? (
              userProfile.avatarUrl ? (
                <img
                  src={userProfile.avatarUrl}
                  alt={userProfile.username || "avatar"}
                  className="h-full w-full rounded-full object-cover"
                />
              ) : (
                <span className="text-[12px] font-black">
                  {(userProfile.username || currentUser.email || "U")
                    .slice(0, 1)
                    .toUpperCase()}
                </span>
              )
            ) : (
              <User size={16} />
            )}
          </motion.button>
        </div>
      </div>
    </header>
  );
}
