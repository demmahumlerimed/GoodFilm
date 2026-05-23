import React, { useMemo, useState } from "react";
import { ChevronLeft, Film, X } from "lucide-react";
import { POSTER_BASE } from "../../config";
import type { CustomList, LibraryItem, MediaItem, MediaType, UserLibrary, FollowedPerson } from "../../types";

// ─── Static curated canons (editorial placeholders) ───────────────────────────
const CURATED_CANONS = [
  { id: "I",   sigil: "canon",    title: "1001 Movies You Must See Before You Die", author: "S. J. Schneider, ed.",    source: "Cassell",         count: 1001, watched: 47,  tags: ["Canonical", "Bucket"],      following: true  },
  { id: "II",  sigil: "survey",   title: "Sight & Sound — Greatest Films of All Time", author: "British Film Institute", source: "Polled 2022",    count: 250,  watched: 28,  tags: ["Critical", "Polled"],        following: false },
  { id: "III", sigil: "register", title: "They Shoot Pictures, Don’t They?",   author: "Bill Georgaris",          source: "TSPDT · Annual", count: 1000, watched: 22,  tags: ["Aggregate", "Statistical"],  following: false },
  { id: "IV",  sigil: "series",   title: "The Criterion Collection",                 author: "Criterion · est. 1984",  source: "Spine-numbered", count: 1247, watched: 65,  tags: ["Curatorial"],                following: true  },
  { id: "V",   sigil: "list",     title: "AFI’s 100 Years… 100 Movies",    author: "American Film Institute", source: "10th Anniv.",    count: 100,  watched: 35,  tags: ["American"],                  following: false },
  { id: "VI",  sigil: "guide",    title: "New York Times — The Best Movies of the 21st Century", author: "The NYT Critics", source: "2025",        count: 100,  watched: 12,  tags: ["Modern"],                    following: false },
];

// ─── Colour palettes (exact values from Library.html handoff) ────────────────
const LF_PALETTES = {
  reading: { bg:"#0A0908", surface:"#15130F", text:"#D6CFC0", textSoft:"#A8A293", textMuted:"#7E7867", textFaint:"rgba(214,207,192,.28)", rule:"rgba(214,207,192,.16)", ruleSoft:"rgba(214,207,192,.08)", accent:"#C8A572" },
  slate:   { bg:"#08090B", surface:"#13151A", text:"#C6CCD3", textSoft:"#9CA3AB", textMuted:"#6E7480", textFaint:"rgba(198,204,211,.28)", rule:"rgba(198,204,211,.15)", ruleSoft:"rgba(198,204,211,.08)", accent:"#9DB5C8" },
  plum:    { bg:"#0A080C", surface:"#16121A", text:"#D5CDD8", textSoft:"#A09AA8", textMuted:"#736D7B", textFaint:"rgba(213,205,216,.28)", rule:"rgba(213,205,216,.15)", ruleSoft:"rgba(213,205,216,.08)", accent:"#B89BC5" },
  forest:  { bg:"#08090A", surface:"#121418", text:"#C9CFC8", textSoft:"#9DA39C", textMuted:"#6D726B", textFaint:"rgba(201,207,200,.28)", rule:"rgba(201,207,200,.15)", ruleSoft:"rgba(201,207,200,.08)", accent:"#A8C595" },
  ember:   { bg:"#0A0807", surface:"#17120F", text:"#D5C9BE", textSoft:"#A89A8E", textMuted:"#7A6E63", textFaint:"rgba(213,201,190,.28)", rule:"rgba(213,201,190,.15)", ruleSoft:"rgba(213,201,190,.08)", accent:"#D08A6A" },
  paper:   { bg:"#F0EADC", surface:"#E5DCC8", text:"#1A1612", textSoft:"#3A332A", textMuted:"#7A6F60", textFaint:"rgba(26,22,18,.32)",   rule:"rgba(26,22,18,.22)",   ruleSoft:"rgba(26,22,18,.12)",   accent:"#7A4A20" },
} as const;
type PaletteKey = keyof typeof LF_PALETTES;

// ─── CSS (scoped under .library-folio) ───────────────────────────────────────
const CSS = `
@keyframes lf-rise  { from { transform: translateY(16px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
@keyframes lf-drift { from { transform: translateX(-14px); opacity: 0; } to { transform: translateX(0); opacity: 1; } }
@keyframes lf-btn-press { 0%{transform:scale(1)} 40%{transform:scale(.95)} 70%{transform:scale(1.025)} 100%{transform:scale(1)} }
@keyframes lf-btn-flash { 0%{background:var(--lf-text)} 30%{background:var(--lf-accent)} 100%{background:var(--lf-accent)} }
@keyframes lf-fade-in { from { opacity: 0; } to { opacity: 1; } }

.library-folio {
  --lf-bg: #0C0D11;
  --lf-surface: #131418;
  --lf-text: #D6CFC0;
  --lf-text-soft: #A8A293;
  --lf-text-muted: #7E7867;
  --lf-text-faint: rgba(214,207,192,.28);
  --lf-rule: rgba(214,207,192,.16);
  --lf-rule-soft: rgba(214,207,192,.08);
  --lf-accent: #C8A572;
  --lf-serif: 'Instrument Serif', 'Times New Roman', serif;
  --lf-sans: 'Space Grotesk', system-ui, sans-serif;
  --lf-mono: 'JetBrains Mono', monospace;
  --lf-ease: cubic-bezier(0.16, 1, 0.3, 1);

  /* Full-bleed escape from the app's padded max-width container */
  position: relative;
  left: 50%;
  right: 50%;
  margin-left: -50vw;
  margin-right: -50vw;
  width: 100vw;

  min-height: 100vh;
  background: var(--lf-bg);
  color: var(--lf-text);
  font-family: var(--lf-sans);
  -webkit-font-smoothing: antialiased;
  overflow-x: hidden;
  padding-bottom: 80px;
}

.library-folio::before {
  content: '';
  position: fixed;
  inset: 0;
  pointer-events: none;
  z-index: 1;
  background-image:
    radial-gradient(circle, rgba(180,170,150,.06) .4px, transparent .4px),
    radial-gradient(circle, rgba(180,170,150,.04) .4px, transparent .4px);
  background-size: 3px 3px, 6px 6px;
  background-position: 0 0, 1.5px 1.5px;
  mix-blend-mode: overlay;
}

.library-folio * { box-sizing: border-box; }
.library-folio a { text-decoration: none; color: inherit; }
.library-folio button { font-family: inherit; cursor: pointer; border: none; background: none; color: inherit; }

/* ── Masthead ── */
.lf-masthead { border-bottom: 1px solid var(--lf-rule); }
.lf-masthead-inner {
  max-width: 1320px; margin: 0 auto; padding: 10px 40px;
  display: flex; align-items: center; justify-content: space-between;
  font-family: var(--lf-mono); font-size: 10px; letter-spacing: 2px;
  text-transform: uppercase; color: var(--lf-text-soft);
}
.lf-masthead-center { flex: 1; text-align: center; color: var(--lf-text-muted); }

/* ── Breadcrumb ── */
.lf-breadcrumb {
  max-width: 1320px; margin: 0 auto; padding: 16px 40px 0;
  display: flex; align-items: center; justify-content: space-between;
}
.lf-wordmark { font-family: var(--lf-serif); font-size: 22px; letter-spacing: .3px; line-height: 1; }
.lf-wordmark em { font-style: italic; }
.lf-wordmark-period { color: var(--lf-accent); font-style: normal; }
.lf-folio-label {
  font-family: var(--lf-mono); font-size: 10px; letter-spacing: 2px;
  text-transform: uppercase; color: var(--lf-text-muted);
}

/* ── Container ── */
.lf-container { max-width: 1320px; margin: 0 auto; padding: 0 40px; }

/* ── Top grid ── */
.lf-top-grid {
  display: grid; grid-template-columns: 1.4fr 1fr;
  gap: 48px; align-items: stretch; padding: 40px 0;
}
.lf-hero-kicker {
  display: flex; align-items: center; gap: 14px; margin-bottom: 14px;
  animation: lf-drift .6s var(--lf-ease) .1s both;
}
.lf-hero-kicker-rule { width: 24px; height: 1px; background: var(--lf-accent); }
.lf-hero-kicker-text {
  font-family: var(--lf-mono); font-size: 10px; letter-spacing: 2.5px;
  color: var(--lf-accent); text-transform: uppercase; font-weight: 500;
}
.lf-hero-headline {
  font-family: var(--lf-serif); font-style: italic;
  font-size: clamp(72px, 12vw, 168px); font-weight: 400;
  line-height: .85; letter-spacing: -.045em; color: var(--lf-text);
  margin-bottom: 18px; animation: lf-rise .7s var(--lf-ease) .2s both;
}
.lf-hero-period { color: var(--lf-accent); font-style: normal; }
.lf-hero-lede {
  font-family: var(--lf-serif); font-size: 19px; line-height: 1.38;
  color: var(--lf-text-soft); max-width: 520px;
  animation: lf-rise .7s var(--lf-ease) .35s both;
}

/* ── Browse card ── */
.lf-browse-card {
  display: flex; flex-direction: column; justify-content: space-between;
  padding: 28px 30px; border: 1.5px solid var(--lf-text);
  position: relative; transition: all .25s var(--lf-ease);
  text-decoration: none; min-height: 260px; cursor: pointer;
  animation: lf-rise .7s var(--lf-ease) .5s both;
  width: 100%; text-align: left; background: transparent;
}
.lf-browse-card:hover {
  background: var(--lf-surface);
  transform: translateY(-4px);
  border-color: var(--lf-accent);
  box-shadow: 0 24px 56px -18px rgba(0,0,0,.7);
}
.lf-corner-tick {
  position: absolute; width: 8px; height: 8px;
  background: var(--lf-bg); border: 1.5px solid var(--lf-text);
}
.lf-browse-top-label {
  font-family: var(--lf-mono); font-size: 10px; letter-spacing: 2.5px;
  text-transform: uppercase; color: var(--lf-text-muted);
  display: flex; align-items: center; gap: 8px;
}
.lf-browse-title {
  font-family: var(--lf-serif); font-style: italic; font-size: 58px;
  line-height: .92; color: var(--lf-text); letter-spacing: -.025em; margin-top: 20px;
}
.lf-browse-title-period { color: var(--lf-accent); font-style: normal; }
.lf-browse-stats {
  display: flex; align-items: baseline; gap: 14px;
  font-family: var(--lf-serif); font-size: 13px; color: var(--lf-text-soft);
  flex-wrap: wrap; margin-top: 18px; padding-top: 16px;
  border-top: 1px solid var(--lf-rule-soft);
}
.lf-stat-num { font-style: italic; font-size: 22px; color: var(--lf-text); }
.lf-stat-num-accent { font-style: italic; font-size: 22px; color: var(--lf-accent); }
.lf-stat-dot { color: var(--lf-text-muted); }
.lf-browse-btn {
  display: flex; align-items: center; justify-content: space-between; gap: 12px;
  margin-top: 18px; padding: 13px 16px;
  background: var(--lf-text); color: var(--lf-bg);
  font-family: var(--lf-mono); font-size: 10.5px; letter-spacing: 2.2px;
  text-transform: uppercase; font-weight: 500;
  transition: background .25s; width: 100%;
}
.lf-browse-card:hover .lf-browse-btn { background: var(--lf-accent); }
.lf-browse-btn:active { animation: lf-btn-press .35s var(--lf-ease), lf-btn-flash .35s ease; }

/* ── Section head ── */
.lf-section-head { margin-bottom: 20px; }
.lf-section-rule-top { height: 1.5px; background: var(--lf-text); margin-bottom: 12px; }
.lf-section-head-inner {
  display: flex; align-items: flex-end; justify-content: space-between;
  gap: 24px; flex-wrap: wrap;
}
.lf-section-title-group { display: flex; align-items: baseline; gap: 12px; }
.lf-section-glyph {
  font-family: var(--lf-mono); font-size: 10px; color: var(--lf-text-muted);
  letter-spacing: 2px; line-height: 1;
}
.lf-section-title {
  font-family: var(--lf-serif); font-style: italic; font-size: 36px; font-weight: 400;
  line-height: .95; color: var(--lf-text); letter-spacing: -.015em;
}
.lf-section-subtitle {
  font-family: var(--lf-serif); font-size: 13px; color: var(--lf-text-muted);
  max-width: 340px; line-height: 1.35; margin-left: 6px;
}
.lf-section-rule-bottom { height: 1px; background: var(--lf-rule); margin-top: 10px; }
.lf-action-btn-filled {
  padding: 8px 14px; font-family: var(--lf-mono); font-size: 10px;
  letter-spacing: 1.8px; text-transform: uppercase;
  color: var(--lf-bg); background: var(--lf-text); transition: background .15s;
}
.lf-action-btn-filled:hover { background: var(--lf-text-soft); }
.lf-action-btn-outline {
  padding: 8px 14px; font-family: var(--lf-mono); font-size: 10px;
  letter-spacing: 1.8px; text-transform: uppercase;
  color: var(--lf-text); background: transparent; border: 1px solid var(--lf-text);
  transition: all .15s;
}
.lf-action-btn-outline:hover { background: var(--lf-text); color: var(--lf-bg); }

/* ── Curated canons ── */
.lf-section { max-width: 1320px; margin: 0 auto; padding: 0 40px 52px; }
.lf-canons-grid { display: grid; grid-template-columns: 1fr 1fr; border: 1px solid var(--lf-rule-soft); }
.lf-canon-cell { border-right: 1px solid var(--lf-rule-soft); border-bottom: 1px solid var(--lf-rule-soft); }
.lf-canon-cell:nth-child(even) { border-right: none; }
.lf-canon-cell:nth-last-child(-n+2) { border-bottom: none; }

.lf-canon-card {
  position: relative; display: grid; grid-template-columns: 44px 1fr;
  gap: 12px; padding: 18px 20px; background: transparent;
  transition: background .2s ease; cursor: pointer; width: 100%; text-align: left;
  border: none;
}
.lf-canon-card:hover { background: var(--lf-surface); }
.lf-canon-numeral {
  font-family: var(--lf-serif); font-style: italic; font-size: 32px;
  line-height: .9; color: var(--lf-text); transition: color .2s;
}
.lf-canon-card:hover .lf-canon-numeral { color: var(--lf-accent); }
.lf-canon-sigil {
  font-family: var(--lf-mono); font-size: 8px; color: var(--lf-text-muted);
  letter-spacing: 1.5px; text-transform: uppercase; margin-top: 5px;
}
.lf-canon-title {
  font-family: var(--lf-serif); font-size: 18px; line-height: 1.15; color: var(--lf-text);
  font-weight: 400; margin-bottom: 5px; font-style: normal; transition: font-style .2s;
}
.lf-canon-card:hover .lf-canon-title { font-style: italic; }
.lf-canon-meta { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-bottom: 10px; }
.lf-canon-author {
  font-family: var(--lf-mono); font-size: 8.5px; color: var(--lf-text-muted);
  letter-spacing: 1.5px; text-transform: uppercase;
}
.lf-canon-dot { width: 3px; height: 3px; background: var(--lf-text-muted); border-radius: 50%; flex-shrink: 0; }
.lf-canon-bottom { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.lf-canon-tags { display: flex; gap: 5px; flex-wrap: wrap; }
.lf-canon-tag {
  font-family: var(--lf-mono); font-size: 8px; letter-spacing: 1.3px; text-transform: uppercase;
  padding: 2px 6px; border: 1px solid var(--lf-rule); color: var(--lf-text-soft);
}
.lf-canon-right { display: flex; align-items: center; gap: 12px; flex-shrink: 0; }
.lf-canon-progress-nums { display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
.lf-canon-count-row { display: flex; align-items: baseline; gap: 3px; line-height: .9; }
.lf-canon-count-big {
  font-family: var(--lf-serif); font-style: italic; font-size: 24px;
  color: var(--lf-text); letter-spacing: -.02em;
}
.lf-canon-count-total { font-family: var(--lf-serif); font-size: 14px; color: var(--lf-text-muted); }
.lf-canon-pct {
  font-family: var(--lf-mono); font-size: 7.5px; color: var(--lf-text-muted);
  letter-spacing: 1.3px; text-transform: uppercase; white-space: nowrap;
}
.lf-follow-btn {
  padding: 5px 10px; font-family: var(--lf-mono); font-size: 8.5px;
  letter-spacing: 1.5px; text-transform: uppercase; font-weight: 500; white-space: nowrap;
  border: 1px solid var(--lf-text-soft); background: transparent; color: var(--lf-text-soft);
  transition: all .15s; cursor: pointer;
}
.lf-follow-btn.active { border-color: var(--lf-accent); background: var(--lf-accent); color: var(--lf-bg); }
.lf-follow-btn:not(.active):hover { border-color: var(--lf-text); color: var(--lf-text); }
.lf-canon-bar-wrap {
  position: absolute; bottom: 0; left: 0; right: 0;
  height: 2px; background: var(--lf-rule-soft); overflow: hidden;
}
.lf-canon-bar-fill { height: 100%; background: var(--lf-text-soft); transition: width .4s var(--lf-ease), background .2s; }
.lf-canon-card:hover .lf-canon-bar-fill { background: var(--lf-accent); }

/* ── My lists ── */
.lf-mylist-row {
  display: grid; grid-template-columns: 64px 1fr auto;
  gap: 16px; align-items: center; padding: 16px 0;
  border-bottom: 1px solid var(--lf-rule-soft);
  transition: padding-left .25s var(--lf-ease); cursor: pointer;
}
.lf-mylist-row:hover { padding-left: 10px; }
.lf-mylist-idx {
  font-family: var(--lf-mono); font-size: 9px; color: var(--lf-text-muted);
  letter-spacing: 1.5px; text-transform: uppercase;
}
.lf-mylist-name {
  font-family: var(--lf-serif); font-style: italic; font-size: 21px;
  line-height: 1.2; color: var(--lf-text);
}
.lf-mylist-sub {
  font-family: var(--lf-mono); font-size: 8.5px; color: var(--lf-text-muted);
  letter-spacing: 1.5px; text-transform: uppercase; margin-top: 4px;
}
.lf-mylist-actions { display: flex; gap: 5px; opacity: 0.35; transition: opacity .2s; }
.lf-mylist-row:hover .lf-mylist-actions { opacity: 1; }
.lf-mylist-btn {
  padding: 6px 10px; font-family: var(--lf-mono); font-size: 9px;
  letter-spacing: 1.4px; text-transform: uppercase;
  border: 1px solid var(--lf-rule); color: var(--lf-text-soft);
  transition: all .15s; background: none; cursor: pointer;
}
.lf-mylist-btn:hover { border-color: var(--lf-text); color: var(--lf-text); }
.lf-mylist-btn-danger:hover { border-color: #C8311E !important; color: #C8311E !important; }
.lf-newlist-row {
  display: flex; align-items: center; gap: 12px; padding: 16px 0;
  color: var(--lf-text-muted); transition: color .15s, padding-left .25s;
  background: none; cursor: pointer; width: 100%; text-align: left; border: none;
}
.lf-newlist-row:hover { color: var(--lf-text); padding-left: 10px; }
.lf-newlist-circle {
  width: 28px; height: 28px; border-radius: 50%;
  border: 1px dashed currentColor; display: flex; align-items: center; justify-content: center;
  font-size: 16px; font-family: var(--lf-serif); font-style: italic; flex-shrink: 0;
}
.lf-newlist-row:hover .lf-newlist-circle { border-style: solid; }
.lf-newlist-label { font-family: var(--lf-serif); font-style: italic; font-size: 20px; }
.lf-create-input-row {
  display: flex; align-items: center; gap: 10px; padding: 12px 0;
  border-bottom: 1px solid var(--lf-accent); margin-bottom: 4px;
}
.lf-create-input {
  flex: 1; background: transparent; border: none; outline: none;
  font-family: var(--lf-serif); font-style: italic; font-size: 20px; color: var(--lf-text);
}
.lf-create-input::placeholder { color: var(--lf-text-muted); }
.lf-create-save {
  font-family: var(--lf-mono); font-size: 9px; letter-spacing: 1.5px;
  text-transform: uppercase; color: var(--lf-accent); font-weight: 500;
  cursor: pointer; background: none; border: none;
}
.lf-create-cancel {
  color: var(--lf-text-muted); transition: color .15s; cursor: pointer;
  background: none; border: none; padding: 0; display: flex;
}
.lf-create-cancel:hover { color: var(--lf-text); }
.lf-rename-input {
  background: transparent; border: none; border-bottom: 1px solid var(--lf-accent);
  outline: none; font-family: var(--lf-serif); font-style: italic;
  font-size: 21px; color: var(--lf-text); width: 100%;
}

/* ── Auteurs grid ── */
.lf-auteurs-grid { display: grid; grid-template-columns: repeat(4, 1fr); border: 1px solid var(--lf-rule-soft); }
.lf-auteur-cell { border-right: 1px solid var(--lf-rule-soft); border-bottom: 1px solid var(--lf-rule-soft); }
.lf-auteur-cell:nth-child(4n) { border-right: none; }
.lf-auteur-cell:nth-last-child(-n+4) { border-bottom: none; }
.lf-auteur-card {
  display: flex; flex-direction: column; align-items: center; gap: 10px;
  padding: 16px 10px 20px; text-align: center; cursor: pointer;
  transition: background .15s; background: transparent; width: 100%; border: none;
}
.lf-auteur-card:hover { background: var(--lf-surface); }
.lf-auteur-avatar {
  width: 80px; height: 80px; border-radius: 50%;
  background: var(--lf-text); color: var(--lf-bg);
  display: flex; align-items: center; justify-content: center;
  font-family: var(--lf-serif); font-size: 38px; font-style: italic; line-height: 1;
  overflow: hidden; box-shadow: 0 8px 18px -8px rgba(0,0,0,.4);
  transition: transform .25s var(--lf-ease), box-shadow .25s var(--lf-ease);
}
.lf-auteur-card:hover .lf-auteur-avatar { transform: translateY(-4px); box-shadow: 0 14px 32px -8px rgba(0,0,0,.65), 0 0 0 2px var(--lf-accent); }
.lf-auteur-avatar img { width: 100%; height: 100%; object-fit: cover; }
.lf-auteur-name {
  font-family: var(--lf-serif); font-size: 15px; line-height: 1.15; color: var(--lf-text);
  font-style: italic; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 120px;
}
.lf-auteur-role {
  font-family: var(--lf-mono); font-size: 8px; letter-spacing: 1.5px;
  text-transform: uppercase; color: var(--lf-text-muted); margin-top: 3px;
}
.lf-auteur-empty {
  grid-column: 1 / -1; padding: 40px 20px; text-align: center;
  border: 1px dashed var(--lf-rule);
  font-family: var(--lf-serif); font-style: italic; font-size: 16px; color: var(--lf-text-muted);
}

/* ── Bottom section ── */
.lf-bottom-grid { display: grid; grid-template-columns: 2.4fr 1fr; gap: 48px; align-items: flex-start; padding-bottom: 56px; }
.lf-friend-tile {
  display: flex; align-items: center; gap: 12px; padding: 10px 0;
  border-bottom: 1px solid var(--lf-rule-soft); transition: padding-left .2s;
  cursor: pointer; background: none; border-top: none; border-left: none; border-right: none;
  width: 100%; text-align: left;
}
.lf-friend-tile:hover { padding-left: 7px; }
.lf-friend-avatar {
  width: 40px; height: 40px; border-radius: 50%;
  background: var(--lf-surface); border: 1px solid var(--lf-text);
  display: flex; align-items: center; justify-content: center;
  font-family: var(--lf-serif); font-size: 18px; font-style: italic;
  flex-shrink: 0; overflow: hidden;
}
.lf-friend-avatar img { width: 100%; height: 100%; object-fit: cover; }
.lf-friend-name { font-family: var(--lf-serif); font-size: 17px; font-style: italic; color: var(--lf-text); line-height: 1.1; }
.lf-friend-sub {
  font-family: var(--lf-mono); font-size: 8px; color: var(--lf-text-muted);
  letter-spacing: 1.4px; text-transform: uppercase; margin-top: 2px;
}
.lf-browse-auteurs-btn {
  display: flex; align-items: center; gap: 12px; padding: 12px 0;
  color: var(--lf-text-muted); transition: color .15s;
  cursor: pointer; background: none; border: none; width: 100%; text-align: left;
}
.lf-browse-auteurs-btn:hover { color: var(--lf-text); }
.lf-browse-auteurs-circle {
  width: 40px; height: 40px; border-radius: 50%;
  border: 1px dashed currentColor; display: flex; align-items: center; justify-content: center;
  font-size: 16px; flex-shrink: 0;
}
.lf-colophon {
  margin-top: 36px; padding-top: 16px; border-top: 1px solid var(--lf-rule-soft);
  font-family: var(--lf-mono); font-size: 9px; letter-spacing: 1.4px;
  text-transform: uppercase; color: var(--lf-text-muted);
  display: flex; justify-content: space-between;
}

/* ── Detail view ── */
.lf-detail-back {
  display: flex; align-items: center; gap: 12px; padding: 16px 0 20px;
  border-bottom: 1px solid var(--lf-rule); margin-bottom: 24px;
}
.lf-detail-back-btn {
  width: 38px; height: 38px; border-radius: 50%; border: 1px solid var(--lf-rule);
  display: flex; align-items: center; justify-content: center;
  color: var(--lf-text-soft); transition: all .15s; cursor: pointer; background: none; flex-shrink: 0;
}
.lf-detail-back-btn:hover { border-color: var(--lf-text); color: var(--lf-text); }
.lf-detail-title { font-family: var(--lf-serif); font-style: italic; font-size: 28px; color: var(--lf-text); line-height: 1.1; }
.lf-detail-count {
  margin-left: auto; font-family: var(--lf-mono); font-size: 9.5px;
  letter-spacing: 1.5px; text-transform: uppercase; color: var(--lf-text-muted);
}
.lf-poster-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: 12px; }
.lf-poster-frame {
  position: relative; aspect-ratio: 2/3; overflow: hidden;
  background: var(--lf-surface); cursor: pointer; transition: transform .25s ease;
}
.lf-poster-frame:hover { transform: translateY(-4px); }
.lf-poster-frame img { width: 100%; height: 100%; object-fit: cover; }
.lf-poster-overlay { position: absolute; inset: 0; background: linear-gradient(to top, rgba(0,0,0,.9) 0%, transparent 50%); }
.lf-poster-title {
  position: absolute; bottom: 0; left: 0; right: 0; padding: 8px;
  font-family: var(--lf-serif); font-style: italic; font-size: 12px; color: var(--lf-text); line-height: 1.2;
}
.lf-poster-remove {
  position: absolute; top: 6px; right: 6px; width: 22px; height: 22px; border-radius: 50%;
  background: rgba(0,0,0,.75); color: var(--lf-text-soft);
  display: flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity .15s; cursor: pointer; border: none;
}
.lf-poster-frame:hover .lf-poster-remove { opacity: 1; }
.lf-poster-remove:hover { color: var(--lf-text); }
.lf-detail-empty {
  text-align: center; padding: 60px 20px;
  font-family: var(--lf-serif); font-style: italic; font-size: 18px; color: var(--lf-text-muted);
}

/* ── Selection ── */
.library-folio ::selection { background: var(--lf-accent); color: var(--lf-bg); }

/* ── Focus rings ── */
.library-folio button:focus-visible, .library-folio input:focus-visible {
  outline: 1.5px solid var(--lf-accent); outline-offset: 2px;
}

/* ── Inline palette swatches ── */
.lf-palette-row { display: flex; align-items: center; gap: 5px; }
.lf-palette-swatch {
  width: 14px; height: 14px; border-radius: 50%;
  background: var(--swatch-bg, #111);
  border: 1.5px solid rgba(255,255,255,.1);
  position: relative; overflow: hidden;
  cursor: pointer; padding: 0; flex-shrink: 0;
  transition: transform .2s var(--lf-ease), border-color .2s, box-shadow .2s;
}
.lf-palette-swatch::after {
  content: ''; position: absolute; bottom: 0; right: 0;
  width: 50%; height: 50%; background: var(--swatch-accent, #C8A572);
  border-radius: 50% 0 0 0;
}
.lf-palette-swatch:hover { transform: scale(1.3); border-color: rgba(255,255,255,.28); }
.lf-palette-swatch.active {
  transform: scale(1.45);
  border-color: rgba(255,255,255,.5);
  box-shadow: 0 0 0 1.5px var(--swatch-accent, #C8A572);
}

/* ── Anchor scroll offset ── */
#lf-filmmakers, #lf-cinephiles { scroll-margin-top: 80px; }

/* ── Responsive ── */
@media (max-width: 1279px) {
  .lf-masthead-inner, .lf-breadcrumb, .lf-container, .lf-section { padding-left: 32px; padding-right: 32px; }
}
@media (max-width: 1023px) {
  .lf-top-grid { grid-template-columns: 1fr; gap: 28px; padding: 28px 0; }
  .lf-canons-grid { grid-template-columns: 1fr; }
  .lf-canon-cell { border-right: none; border-bottom: 1px solid var(--lf-rule-soft); }
  .lf-canon-cell:last-child { border-bottom: none; }
  .lf-auteurs-grid { grid-template-columns: repeat(2, 1fr); }
  .lf-auteur-cell { border-right: 1px solid var(--lf-rule-soft); border-bottom: 1px solid var(--lf-rule-soft); }
  .lf-auteur-cell:nth-child(2n) { border-right: none; }
  .lf-auteur-cell:nth-last-child(-n+2) { border-bottom: none; }
  .lf-bottom-grid { grid-template-columns: 1fr; gap: 32px; }
  .lf-poster-grid { grid-template-columns: repeat(4, 1fr); }
}
@media (max-width: 767px) {
  .lf-masthead-inner, .lf-breadcrumb, .lf-container, .lf-section { padding-left: 20px; padding-right: 20px; }
  .lf-masthead-center { display: none; }
  .lf-hero-headline { font-size: clamp(58px, 16vw, 120px); }
  .lf-section-title { font-size: 28px; }
  .lf-poster-grid { grid-template-columns: repeat(3, 1fr); }
  .lf-auteurs-grid { grid-template-columns: repeat(2, 1fr); }
}
`;

// ─── Helpers ──────────────────────────────────────────────────────────────────
function todayLabel(): string {
  const months = ["JANUARY","FEBRUARY","MARCH","APRIL","MAY","JUNE","JULY","AUGUST","SEPTEMBER","OCTOBER","NOVEMBER","DECEMBER"];
  const d = new Date();
  return `${months[d.getMonth()]} ${String(d.getDate()).padStart(2,"0")}, ${d.getFullYear()}`;
}

function formatListDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  } catch {
    return iso;
  }
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SectionHead({
  section, title, subtitle, action,
}: {
  section: string;
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="lf-section-head">
      <div className="lf-section-rule-top" />
      <div className="lf-section-head-inner">
        <div className="lf-section-title-group">
          <span className="lf-section-glyph">§ {section}</span>
          <h3 className="lf-section-title">{title}</h3>
          {subtitle && <span className="lf-section-subtitle">— {subtitle}</span>}
        </div>
        {action}
      </div>
      <div className="lf-section-rule-bottom" />
    </div>
  );
}

function CuratedCard({
  canon, following, onToggleFollow,
}: {
  canon: typeof CURATED_CANONS[0];
  following: boolean;
  onToggleFollow: () => void;
}) {
  const pct = canon.count > 0 ? (canon.watched / canon.count) * 100 : 0;
  const pctDisplay = pct > 0 && pct < 1 ? "<1" : Math.round(pct);
  return (
    <article className="lf-canon-card">
      <div>
        <div className="lf-canon-numeral">{canon.id}</div>
        <div className="lf-canon-sigil">{canon.sigil}</div>
      </div>
      <div style={{ minWidth: 0 }}>
        <h4 className="lf-canon-title">{canon.title}</h4>
        <div className="lf-canon-meta">
          <span className="lf-canon-author">{canon.author}</span>
          <span className="lf-canon-dot" />
          <span className="lf-canon-author">{canon.source}</span>
        </div>
        <div className="lf-canon-bottom">
          <div className="lf-canon-tags">
            {canon.tags.map((tag) => <span key={tag} className="lf-canon-tag">{tag}</span>)}
          </div>
          <div className="lf-canon-right">
            <div className="lf-canon-progress-nums">
              <div className="lf-canon-count-row">
                <span className="lf-canon-count-big">{canon.watched}</span>
                <span className="lf-canon-count-total">/ {canon.count.toLocaleString()}</span>
              </div>
              <span className="lf-canon-pct">{pctDisplay}% watched</span>
            </div>
            <button
              className={`lf-follow-btn${following ? " active" : ""}`}
              onClick={(e) => { e.stopPropagation(); onToggleFollow(); }}
            >
              {following ? "✓ Following" : "Follow"}
            </button>
          </div>
        </div>
      </div>
      <div className="lf-canon-bar-wrap">
        <div className="lf-canon-bar-fill" style={{ width: `${pct}%` }} />
      </div>
    </article>
  );
}

function FilmmakerCard({ person, onOpen }: { person: FollowedPerson; onOpen: (id: number) => void }) {
  const initial = person.name.trim().charAt(0).toUpperCase();
  return (
    <button className="lf-auteur-card" onClick={() => onOpen(person.id)}>
      <div className="lf-auteur-avatar">
        {person.profilePath ? <img src={`${POSTER_BASE}${person.profilePath}`} alt={person.name} /> : initial}
      </div>
      <div>
        <div className="lf-auteur-name">{person.name}</div>
        <div className="lf-auteur-role">{person.knownFor}</div>
      </div>
    </button>
  );
}

function FriendTile({ person, onOpen }: { person: FollowedPerson; onOpen: (id: number) => void }) {
  const initial = person.name.trim().charAt(0).toUpperCase();
  return (
    <button className="lf-friend-tile" onClick={() => onOpen(person.id)}>
      <div className="lf-friend-avatar">
        {person.profilePath ? <img src={`${POSTER_BASE}${person.profilePath}`} alt={person.name} /> : initial}
      </div>
      <div>
        <div className="lf-friend-name">{person.name}</div>
        <div className="lf-friend-sub">{person.knownFor}</div>
      </div>
    </button>
  );
}

// ─── Main export ──────────────────────────────────────────────────────────────

export function ListsView({
  library,
  customLists,
  ratings: _ratings,
  onOpenLibrary,
  onCreateList,
  onDeleteList,
  onRenameList,
  onAddToList: _onAddToList,
  onRemoveFromList,
  onOpen,
  followedPeople = [],
  onOpenPerson,
}: {
  library: UserLibrary;
  customLists: CustomList[];
  ratings: Record<string, number>;
  onOpenLibrary: () => void;
  onCreateList: (name: string) => void;
  onDeleteList: (id: string) => void;
  onRenameList: (id: string, name: string) => void;
  onAddToList: (listId: string, item: MediaItem | LibraryItem, mediaType: MediaType) => void;
  onRemoveFromList: (listId: string, itemId: number, mediaType: MediaType) => void;
  onOpen: (item: MediaItem | LibraryItem, mediaType: MediaType) => void;
  followedPeople?: FollowedPerson[];
  onOpenPerson?: (id: number) => void;
}) {
  const [creating, setCreating] = useState(false);
  const [newListName, setNewListName] = useState("");
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [openListId, setOpenListId] = useState<string | null>(null);

  const [followedCanons, setFollowedCanons] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem("goodfilm.followedCanons");
      if (raw) return JSON.parse(raw) as string[];
    } catch { /* ignore */ }
    return ["I", "IV"];
  });

  function toggleCanon(id: string) {
    setFollowedCanons((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem("goodfilm.followedCanons", JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }

  const [paletteKey, setPaletteKey] = useState<PaletteKey>(() => {
    try {
      const raw = localStorage.getItem("goodfilm.listsPalette");
      if (raw && raw in LF_PALETTES) return raw as PaletteKey;
    } catch { /* ignore */ }
    return "reading";
  });
  const palette = LF_PALETTES[paletteKey];

  function switchPalette(key: PaletteKey) {
    setPaletteKey(key);
    try { localStorage.setItem("goodfilm.listsPalette", key); } catch { /* ignore */ }
  }

  const paletteStyle = {
    "--lf-bg":         palette.bg,
    "--lf-surface":    palette.surface,
    "--lf-text":       palette.text,
    "--lf-text-soft":  palette.textSoft,
    "--lf-text-muted": palette.textMuted,
    "--lf-text-faint": palette.textFaint,
    "--lf-rule":       palette.rule,
    "--lf-rule-soft":  palette.ruleSoft,
    "--lf-accent":     palette.accent,
  } as React.CSSProperties;

  const watchedCount  = library.watched.length;
  const awaitingCount = library.watchlist.length + (library.waitingItems ?? []).length;
  const totalCount    = library.watched.length + library.watchlist.length +
                        (library.watchingItems ?? []).length + (library.waitingItems ?? []).length;

  function handleCreateSubmit() {
    const name = newListName.trim();
    if (name) { onCreateList(name); setNewListName(""); setCreating(false); }
  }

  function handleRenameSubmit(id: string) {
    const name = renameValue.trim();
    if (name) onRenameList(id, name);
    setRenamingId(null);
    setRenameValue("");
  }

  // ── Detail view ─────────────────────────────────────────────────────────────
  const openedCustomList = openListId ? customLists.find((l) => l.id === openListId) : null;

  if (openListId && openedCustomList) {
    const items = openedCustomList.items;
    return (
      <div className="library-folio" style={paletteStyle}>
        <style dangerouslySetInnerHTML={{ __html: CSS }} />
        <div className="lf-section" style={{ paddingTop: 32 }}>
          <div className="lf-detail-back">
            <button className="lf-detail-back-btn" onClick={() => setOpenListId(null)}>
              <ChevronLeft size={16} />
            </button>
            <span className="lf-detail-title">"{openedCustomList.name}"</span>
            <span className="lf-detail-count">{items.length} {items.length === 1 ? "title" : "titles"}</span>
          </div>
          {items.length === 0 ? (
            <p className="lf-detail-empty">No titles in this list yet — add them from any film or series page.</p>
          ) : (
            <div className="lf-poster-grid">
              {items.map((item) => (
                <div
                  key={`${item.mediaType}:${item.id}`}
                  className="lf-poster-frame"
                  onClick={() => onOpen(item as unknown as LibraryItem, item.mediaType)}
                >
                  {item.posterPath
                    ? <img src={`${POSTER_BASE}${item.posterPath}`} alt={item.title} />
                    : <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center" }}>
                        <Film size={22} style={{ color: "var(--lf-text-muted)" }} />
                      </div>
                  }
                  <div className="lf-poster-overlay" />
                  <p className="lf-poster-title">{item.title}</p>
                  <button
                    className="lf-poster-remove"
                    onClick={(e) => { e.stopPropagation(); onRemoveFromList(openListId!, item.id, item.mediaType); }}
                  >
                    <X size={9} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Main editorial layout ────────────────────────────────────────────────────
  const recentlyFollowed = useMemo(() => followedPeople.slice(0, 3), [followedPeople]);
  const auteurs          = useMemo(() => followedPeople.slice(0, 8), [followedPeople]);
  const hasFollowed      = followedPeople.length > 0;

  return (
    <div className="library-folio" style={paletteStyle}>
      <style dangerouslySetInnerHTML={{ __html: CSS }} />

      {/* ── Masthead ── */}
      <div className="lf-masthead">
        <div className="lf-masthead-inner">
          <span>GoodFilm · A Compendium</span>
          <span className="lf-masthead-center">VOL. II — Of Lists &amp; The People Who Make Them</span>
          <span>{todayLabel()}</span>
        </div>
      </div>

      {/* ── Breadcrumb ── */}
      <div className="lf-breadcrumb">
        <span className="lf-wordmark">
          Good<em>film</em><span className="lf-wordmark-period">.</span>
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
          <div className="lf-palette-row">
            {(Object.keys(LF_PALETTES) as PaletteKey[]).map((key) => {
              const p = LF_PALETTES[key];
              return (
                <button
                  key={key}
                  title={`${key} palette`}
                  onClick={() => switchPalette(key)}
                  className={`lf-palette-swatch${key === paletteKey ? " active" : ""}`}
                  style={{ "--swatch-bg": p.bg, "--swatch-accent": p.accent } as React.CSSProperties}
                />
              );
            })}
          </div>
          <span className="lf-folio-label">§ Lists · folio oo2</span>
        </div>
      </div>

      {/* ── Top grid ── */}
      <div className="lf-container">
        <div className="lf-top-grid">
          {/* Left hero */}
          <div>
            <div className="lf-hero-kicker">
              <div className="lf-hero-kicker-rule" />
              <span className="lf-hero-kicker-text">Folio oo2 · Collections, creators &amp; canons</span>
            </div>
            <h1 className="lf-hero-headline">
              Lists<span className="lf-hero-period">.</span>
            </h1>
            <p className="lf-hero-lede">
              The canons others have drawn — and the ones you draw yourself. Plus the directors, actors, and friends whose taste you trust enough to follow.
            </p>
          </div>

          {/* Right browse card */}
          <button className="lf-browse-card" onClick={onOpenLibrary}>
            {([{ top: -5, left: -5 }, { top: -5, right: -5 }, { bottom: -5, left: -5 }, { bottom: -5, right: -5 }] as React.CSSProperties[]).map((pos, i) => (
              <span key={i} className="lf-corner-tick" style={pos} />
            ))}
            <div className="lf-browse-top-label">
              <svg width="14" height="10" viewBox="0 0 14 10" fill="none">
                <path d="M5 1L1 5l4 4M1 5h12" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Turn to folio · oo1
            </div>
            <div className="lf-browse-title">
              Your<br />Library<span className="lf-browse-title-period">.</span>
            </div>
            <div className="lf-browse-stats">
              <span><span className="lf-stat-num">{watchedCount}</span> watched</span>
              <span className="lf-stat-dot">·</span>
              <span><span className="lf-stat-num">{awaitingCount}</span> awaiting</span>
              <span className="lf-stat-dot">·</span>
              <span><span className="lf-stat-num-accent">{totalCount}</span> total</span>
            </div>
            <div className="lf-browse-btn">
              <span>Browse my library</span>
              <svg width="18" height="14" viewBox="0 0 18 14" fill="none">
                <path d="M1 7h15m-5-5l5 5-5 5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </div>
          </button>
        </div>
      </div>

      {/* ── § I — Curated canons ── */}
      <div className="lf-section">
        <SectionHead section="I" title="Curated canons" subtitle="critics, institutions & obsessives" />
        <div className="lf-canons-grid">
          {CURATED_CANONS.map((canon) => (
            <div key={canon.id} className="lf-canon-cell">
              <CuratedCard
                canon={canon}
                following={followedCanons.includes(canon.id)}
                onToggleFollow={() => toggleCanon(canon.id)}
              />
            </div>
          ))}
        </div>
      </div>

      {/* ── § II — Your lists ── */}
      <div className="lf-section">
        <SectionHead
          section="II"
          title="Your lists"
          subtitle="canons of your own design"
          action={
            <button className="lf-action-btn-filled" onClick={() => setCreating(true)}>
              + New list
            </button>
          }
        />
        {creating && (
          <div className="lf-create-input-row">
            <input
              autoFocus
              className="lf-create-input"
              placeholder="Name your list…"
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") handleCreateSubmit();
                if (e.key === "Escape") { setCreating(false); setNewListName(""); }
              }}
            />
            <button className="lf-create-save" onClick={handleCreateSubmit}>Save</button>
            <button className="lf-create-cancel" onClick={() => { setCreating(false); setNewListName(""); }}>
              <X size={13} />
            </button>
          </div>
        )}
        <div>
          {customLists.map((list, i) => (
            <div key={list.id} className="lf-mylist-row" onClick={() => setOpenListId(list.id)}>
              <span className="lf-mylist-idx">list/{String(i + 1).padStart(2, "0")}</span>
              <div style={{ minWidth: 0 }}>
                {renamingId === list.id ? (
                  <input
                    autoFocus
                    className="lf-rename-input"
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleRenameSubmit(list.id);
                      if (e.key === "Escape") { setRenamingId(null); setRenameValue(""); }
                    }}
                    onBlur={() => handleRenameSubmit(list.id)}
                    onClick={(e) => e.stopPropagation()}
                  />
                ) : (
                  <div className="lf-mylist-name">"{list.name}"</div>
                )}
                <div className="lf-mylist-sub">
                  {list.items.length} item{list.items.length !== 1 ? "s" : ""} · Updated {formatListDate(list.createdAt)}
                </div>
              </div>
              <div className="lf-mylist-actions" onClick={(e) => e.stopPropagation()}>
                <button
                  className="lf-mylist-btn"
                  onClick={(e) => { e.stopPropagation(); setRenamingId(list.id); setRenameValue(list.name); }}
                >Edit</button>
                <button
                  className="lf-mylist-btn lf-mylist-btn-danger"
                  onClick={(e) => { e.stopPropagation(); onDeleteList(list.id); }}
                >Delete</button>
              </div>
            </div>
          ))}
          <button className="lf-newlist-row" onClick={() => setCreating(true)}>
            <span className="lf-newlist-circle">+</span>
            <span className="lf-newlist-label">Begin a new list…</span>
          </button>
        </div>
      </div>

      {/* ── § III + IV ── */}
      <div className="lf-section">
        <div className={hasFollowed ? "lf-bottom-grid" : ""}>
          {/* § III — Auteurs */}
          <div id="lf-filmmakers">
            <SectionHead
              section="III"
              title="Auteurs you follow"
              subtitle="directors, writers & performers worth tracking"
              action={<button className="lf-action-btn-outline">Discover more</button>}
            />
            {auteurs.length === 0 ? (
              <div className="lf-auteurs-grid">
                <div className="lf-auteur-empty">
                  No auteurs followed yet · pull from any Person page →
                </div>
              </div>
            ) : (
              <div className="lf-auteurs-grid">
                {auteurs.map((person) => (
                  <div key={person.id} className="lf-auteur-cell">
                    <FilmmakerCard person={person} onOpen={(id) => onOpenPerson?.(id)} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* § IV — Recently followed */}
          {hasFollowed && (
            <div id="lf-cinephiles">
              <SectionHead section="IV" title="Recently followed" subtitle="trusted taste" />
              <div>
                {recentlyFollowed.map((person) => (
                  <FriendTile key={person.id} person={person} onOpen={(id) => onOpenPerson?.(id)} />
                ))}
                <button
                  className="lf-browse-auteurs-btn"
                  onClick={() => document.getElementById("lf-filmmakers")?.scrollIntoView({ behavior: "smooth" })}
                >
                  <div className="lf-browse-auteurs-circle">+</div>
                  <div>
                    <div style={{ fontFamily: "var(--lf-serif)", fontSize: 17, fontStyle: "italic" }}>Browse all auteurs</div>
                    <div style={{ fontFamily: "var(--lf-mono)", fontSize: 8.5, letterSpacing: "1.5px", textTransform: "uppercase", marginTop: 3 }}>scroll to § III</div>
                  </div>
                </button>
              </div>
              <div className="lf-colophon">
                <span>— fin —</span>
                <span>vol. II</span>
              </div>
            </div>
          )}
        </div>

        {!hasFollowed && (
          <div className="lf-colophon" style={{ marginTop: 40 }}>
            <span>— fin —</span>
            <span>vol. II</span>
          </div>
        )}
      </div>

    </div>
  );
}
