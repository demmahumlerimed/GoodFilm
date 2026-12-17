import React, { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { POSTER_BASE } from "../config";
import { tmdbFetch } from "../services/tmdb";
import type { MediaType } from "../types";
import { loadLibrary, saveLibrary } from "../utils/storage";
import { MobileInnerNav } from "../components/layout/MobileInnerNav";

// ── TMDB genre dictionary ─────────────────────────────────────────────────────
const GENRE_MAP: Record<number, string> = {
  28:"Action",12:"Adventure",16:"Animation",35:"Comedy",80:"Crime",
  99:"Documentary",18:"Drama",10751:"Family",14:"Fantasy",36:"History",
  27:"Horror",10402:"Music",9648:"Mystery",10749:"Romance",878:"Sci-Fi",
  10770:"TV Movie",53:"Thriller",10752:"War",37:"Western",
  10759:"Action & Adventure",10762:"Kids",10763:"News",10764:"Reality",
  10765:"Sci-Fi & Fantasy",10766:"Soap",10767:"Talk",10768:"War & Politics",
};

type PersonData = {
  id: number; name: string; biography?: string; birthday?: string;
  deathday?: string | null; place_of_birth?: string; profile_path?: string | null;
  known_for_department?: string; also_known_as?: string[]; gender?: number;
};
type PersonCredit = {
  id: number; title?: string; name?: string; poster_path?: string | null;
  release_date?: string; first_air_date?: string;
  vote_average?: number; character?: string; job?: string;
  media_type?: string; genre_ids?: number[];
};
type ExternalIds = { imdb_id?: string; instagram_id?: string; twitter_id?: string };

// ── helpers ───────────────────────────────────────────────────────────────────
const pad4 = (n: number) => String(n).padStart(4, "0");
const NOW = new Date();
const TODAY_STR = NOW.toISOString().slice(0, 10);
const TODAY_LABEL = NOW.toLocaleDateString("en-US", { month: "short", day: "2-digit", year: "numeric" }).toUpperCase();

function getYear(c: PersonCredit) { return (c.release_date || c.first_air_date || "").slice(0, 4); }
function isUpcoming(c: PersonCredit) { const d = c.release_date || c.first_air_date; return Boolean(d) && d! > TODAY_STR; }
function signatureGenres(credits: PersonCredit[]): string {
  const counts: Record<string, number> = {};
  credits.forEach((c) => (c.genre_ids || []).forEach((id) => {
    const g = GENRE_MAP[id]; if (g) counts[g] = (counts[g] || 0) + 1;
  }));
  return Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([g]) => g).join(", ") || "—";
}

// ── Skeleton ──────────────────────────────────────────────────────────────────
function Skeleton() {
  return (
    <div className="person-index" style={{ minHeight: "100vh", background: "#0d0c0a" }}>
      <div style={{ maxWidth: 1440, margin: "0 auto", padding: "28px 56px 80px" }}>
        <div style={{ height: 40, borderBottom: "1px solid #2a2620", marginBottom: 64, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
          <div style={{ width: 160, height: 12, background: "rgba(243,236,224,.07)", borderRadius: 2 }} className="animate-pulse" />
          <div style={{ width: 120, height: 12, background: "rgba(243,236,224,.05)", borderRadius: 2 }} className="animate-pulse" />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "1.05fr .95fr", gap: 64, paddingBottom: 36, borderBottom: "1px solid #2a2620" }}>
          <div>
            {[220, 280].map((w, i) => (
              <div key={i} style={{ width: w, height: i === 0 ? 70 : 90, marginBottom: 16, background: "rgba(243,236,224,.07)", borderRadius: 2 }} className="animate-pulse" />
            ))}
            {[1, 2, 3].map(i => (
              <div key={i} style={{ height: 32, borderBottom: "1px dashed rgba(110,101,87,.35)", display: "grid", gridTemplateColumns: "90px 1fr", gap: 14 }}>
                <div style={{ width: 60, height: 10, alignSelf: "center", background: "rgba(243,236,224,.05)", borderRadius: 2 }} className="animate-pulse" />
                <div style={{ width: "60%", height: 12, alignSelf: "center", background: "rgba(243,236,224,.07)", borderRadius: 2 }} className="animate-pulse" />
              </div>
            ))}
          </div>
          <div style={{ aspectRatio: "4/5", background: "rgba(243,236,224,.05)", border: "1px solid #2a2620" }} className="animate-pulse" />
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", borderBottom: "1px solid #2a2620" }}>
          {[1, 2, 3, 4].map(i => (
            <div key={i} style={{ padding: "36px 28px 28px", borderRight: i < 4 ? "1px solid #2a2620" : "none" }}>
              <div style={{ width: 80, height: 10, background: "rgba(243,236,224,.05)", borderRadius: 2, marginBottom: 14 }} className="animate-pulse" />
              <div style={{ width: 60, height: 72, background: "rgba(243,236,224,.07)", borderRadius: 2 }} className="animate-pulse" />
            </div>
          ))}
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(6,1fr)", gap: 18, padding: "28px 0" }}>
          {Array.from({ length: 12 }).map((_, i) => (
            <div key={i} style={{ aspectRatio: "2/3", background: "rgba(243,236,224,.05)", border: "1px solid #2a2620" }} className="animate-pulse" />
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Scoped styles ─────────────────────────────────────────────────────────────
const CSS = `
  .person-index{
    --ink:#f3ece0;--ink-soft:#c9bfae;--ink-faint:#6e6557;
    --paper:#0d0c0a;--paper-2:#16140f;--rule:#2a2620;--amber:#e8a33d;
    --serif:'Bodoni Moda','Bodoni 72',Georgia,serif;
    --sans:'Inter Tight',ui-sans-serif,system-ui,sans-serif;
    --mono:'JetBrains Mono',ui-monospace,monospace;
    min-height:100vh;background:var(--paper);color:var(--ink);
    font-family:var(--sans);font-size:14px;line-height:1.55;
    -webkit-font-smoothing:antialiased;position:relative;
  }
  .person-index::before{
    content:"";position:fixed;inset:0;pointer-events:none;z-index:50;
    opacity:.18;mix-blend-mode:overlay;
    background-image:url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.6 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>");
  }
  .person-index::after{
    content:"";position:fixed;inset:0;pointer-events:none;z-index:49;
    background:radial-gradient(120% 80% at 50% 30%,transparent 40%,rgba(0,0,0,.55) 100%);
  }
  .pi-page{max-width:1440px;margin:0 auto;padding:28px 56px 80px;position:relative;}
  /* Rail */
  .pi-rail{display:flex;justify-content:space-between;align-items:baseline;padding-bottom:18px;
    border-bottom:1px solid var(--rule);font-family:var(--mono);font-size:11px;letter-spacing:.08em;
    text-transform:uppercase;color:var(--ink-soft);}
  .pi-rail-l{display:flex;gap:24px;align-items:baseline;}
  .pi-rail-r{display:flex;gap:18px;align-items:baseline;color:var(--ink-faint);}
  .pi-rail .dot{display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--amber);
    transform:translateY(-1px);margin-right:8px;box-shadow:0 0 8px var(--amber);}
  .pi-rail .reg{display:inline-block;width:8px;height:8px;border:1px solid var(--ink-soft);
    transform:rotate(45deg);margin-right:6px;vertical-align:middle;}
  .pi-back{background:none;border:1px solid var(--rule);color:var(--ink-soft);font-family:var(--mono);
    font-size:10px;letter-spacing:.12em;text-transform:uppercase;padding:5px 10px;cursor:pointer;
    transition:border-color .2s,color .2s;}
  .pi-back:hover{border-color:var(--ink-soft);color:var(--ink);}
  /* Hero */
  .pi-hero{display:grid;grid-template-columns:1.05fr .95fr;gap:64px;align-items:end;
    padding:64px 0 36px;border-bottom:1px solid var(--rule);position:relative;}
  .pi-name{font-family:var(--serif);font-weight:700;font-style:italic;
    font-size:clamp(44px,7.5vw,128px);line-height:.88;letter-spacing:-.015em;margin:0 0 28px;color:var(--ink);
    text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;}
  .pi-name .row{display:block;white-space:nowrap;word-break:keep-all;}
  .pi-name .row.up{transform:translateX(-.06em);}
  .pi-name .row.dn{transform:translateX(.3em);font-style:normal;font-weight:900;letter-spacing:-.02em;}
  .pi-name em{font-style:italic;color:var(--amber);}
  .pi-meta-row{display:grid;grid-template-columns:90px 1fr;gap:14px;align-items:baseline;
    padding:6px 0;border-bottom:1px dashed rgba(110,101,87,.35);}
  .pi-meta-row .k{font-family:var(--mono);font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-faint);}
  .pi-meta-row .v{font-size:14px;color:var(--ink);font-weight:500;}
  .pi-socials{display:flex;flex-wrap:wrap;gap:6px;margin-top:18px;}
  .pi-pill{display:inline-flex;align-items:center;gap:8px;padding:6px 10px;border:1px solid var(--rule);
    font-family:var(--mono);font-size:10px;letter-spacing:.12em;text-transform:uppercase;
    color:var(--ink-soft);background:transparent;cursor:pointer;text-decoration:none;
    transition:border-color .2s,color .2s;}
  .pi-pill:hover{border-color:var(--ink-soft);color:var(--ink);}
  .pi-pill .sw{width:6px;height:6px;border-radius:50%;}
  .pi-portrait{position:relative;aspect-ratio:4/5;border:1px solid var(--rule);
    background:linear-gradient(180deg,#1a1813 0%,#0e0c08 100%);overflow:hidden;
    box-shadow:inset 0 0 0 1px rgba(243,236,224,.04),0 30px 80px rgba(0,0,0,.5);}
  .pi-portrait::after{content:"";position:absolute;inset:0;
    background:linear-gradient(180deg,rgba(232,163,61,.08),rgba(176,58,46,.06) 60%,rgba(0,0,0,.5));
    mix-blend-mode:overlay;pointer-events:none;}
  .pi-portrait img{width:100%;height:100%;object-fit:cover;display:block;}
  .pi-portrait .stripes{position:absolute;inset:0;
    background-image:repeating-linear-gradient(0deg,transparent 0 23px,rgba(243,236,224,.04) 23px 24px);
    pointer-events:none;}
  .pi-portrait .corners{position:absolute;inset:14px;pointer-events:none;}
  .pi-portrait .corners::before,.pi-portrait .corners::after{content:"";position:absolute;
    width:18px;height:18px;border:1px solid var(--ink-soft);opacity:.45;}
  .pi-portrait .corners::before{top:0;left:0;border-right:0;border-bottom:0;}
  .pi-portrait .corners::after{bottom:0;right:0;border-left:0;border-top:0;}
  .pi-portrait .tag{position:absolute;top:14px;right:14px;font-family:var(--mono);font-size:9px;
    letter-spacing:.18em;color:var(--ink-soft);background:rgba(0,0,0,.55);padding:5px 8px;
    border:1px solid var(--rule);z-index:2;}
  .pi-portrait .bot{position:absolute;left:14px;right:14px;bottom:14px;display:flex;
    justify-content:space-between;font-family:var(--mono);font-size:9px;
    letter-spacing:.18em;color:var(--ink-soft);z-index:2;}
  .pi-portrait .ph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;
    flex-direction:column;gap:10px;color:var(--ink-faint);font-family:var(--mono);font-size:10px;
    letter-spacing:.18em;text-transform:uppercase;}
  .pi-portrait .ph .glyph{font-family:var(--serif);font-size:120px;font-style:italic;
    color:var(--ink-soft);opacity:.32;line-height:1;}
  .pi-file-no{position:absolute;right:-28px;top:24px;writing-mode:vertical-rl;
    font-family:var(--mono);font-size:10px;letter-spacing:.3em;color:var(--ink-faint);text-transform:uppercase;}
  /* Ticker */
  .pi-ticker{display:flex;justify-content:space-between;align-items:center;gap:28px;
    padding:14px 0;border-bottom:1px solid var(--rule);font-family:var(--mono);font-size:11px;
    letter-spacing:.12em;text-transform:uppercase;color:var(--ink-faint);}
  .pi-ticker-mid{flex:1;display:flex;overflow:hidden;
    mask-image:linear-gradient(90deg,transparent,#000 8%,#000 92%,transparent);}
  .pi-ticker-mid span{white-space:nowrap;display:inline-flex;align-items:center;gap:24px;}
  .pi-ticker b{color:var(--ink);font-weight:500;}
  .pi-ticker i{font-style:normal;color:var(--amber);}
  /* Stats */
  .pi-stats{display:grid;grid-template-columns:repeat(4,1fr);border-bottom:1px solid var(--rule);}
  .pi-stat{padding:36px 28px 44px;border-right:1px solid var(--rule);position:relative;}
  .pi-stat:last-child{border-right:0;}
  .pi-stat .lbl{font-family:var(--mono);font-size:10px;letter-spacing:.18em;text-transform:uppercase;color:var(--ink-faint);}
  .pi-stat .num{font-family:var(--serif);font-weight:900;font-size:80px;line-height:1;
    margin-top:14px;letter-spacing:-.04em;color:var(--ink);}
  .pi-stat .num em{font-style:italic;font-weight:700;color:var(--amber);}
  .pi-stat .bar{position:absolute;left:28px;right:28px;bottom:18px;height:2px;
    background:rgba(243,236,224,.08);overflow:hidden;}
  .pi-stat .bar i{display:block;height:100%;background:var(--amber);}
  /* Bio */
  .pi-bio-wrap{display:grid;grid-template-columns:200px 1fr 300px;gap:48px;
    padding:48px 0;border-bottom:1px solid var(--rule);}
  .pi-side-lbl{font-family:var(--mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;
    color:var(--ink-faint);margin-bottom:18px;display:block;}
  .pi-actions{display:flex;flex-direction:column;gap:8px;margin-top:24px;}
  .pi-act{display:flex;align-items:center;justify-content:space-between;padding:14px 16px;
    border:1px solid var(--rule);background:transparent;color:var(--ink);font-family:var(--mono);
    font-size:10px;letter-spacing:.18em;text-transform:uppercase;cursor:pointer;
    transition:border-color .2s,background .2s;text-decoration:none;width:100%;box-sizing:border-box;}
  .pi-act:hover{border-color:var(--ink-soft);background:rgba(243,236,224,.04);}
  .pi-act.primary{background:var(--amber);color:#1a1206;border-color:var(--amber);font-weight:700;}
  .pi-act.primary:hover{background:#f0b558;border-color:#f0b558;}
  .pi-bio-text{font-family:var(--serif);font-size:17px;font-weight:400;line-height:1.72;
    color:var(--ink);max-width:64ch;
    text-rendering:optimizeLegibility;-webkit-font-smoothing:antialiased;
    -moz-osx-font-smoothing:grayscale;font-feature-settings:"liga","kern","onum";}
  .pi-bio-text p{margin:0 0 1.2em;letter-spacing:.01em;}
  .pi-bio-text .dropcap::first-letter{font-family:var(--serif);font-style:italic;font-weight:900;
    float:left;font-size:76px;line-height:.82;padding:6px 14px 0 0;color:var(--amber);
    text-rendering:geometricPrecision;-webkit-font-smoothing:antialiased;}
  .pi-glance-row{display:grid;grid-template-columns:110px 1fr;gap:10px;align-items:baseline;
    padding:8px 0;border-bottom:1px dashed rgba(110,101,87,.35);}
  .pi-glance-row .k{font-family:var(--mono);font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:var(--ink-faint);}
  .pi-glance-row .v{font-size:13px;color:var(--ink);font-weight:500;}
  .pi-glance-row .v.amber{color:var(--amber);}
  .pi-editor-note{margin-top:20px;padding:14px;border:1px solid var(--rule);font-family:var(--mono);
    font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--ink-faint);line-height:1.6;}
  /* Section */
  .pi-sec{padding:48px 0 24px;display:flex;align-items:baseline;justify-content:space-between;
    gap:24px;flex-wrap:wrap;}
  .pi-sec h2{font-family:var(--serif);font-weight:400;font-style:italic;font-size:48px;line-height:1;
    margin:0;letter-spacing:-.01em;}
  .pi-sec h2 b{font-style:normal;font-weight:900;color:var(--amber);}
  .pi-tabs{display:flex;gap:0;border:1px solid var(--rule);}
  .pi-tab{appearance:none;background:transparent;color:var(--ink-soft);border:0;
    border-right:1px solid var(--rule);padding:10px 16px;font-family:var(--mono);font-size:10px;
    letter-spacing:.18em;text-transform:uppercase;cursor:pointer;transition:background .15s,color .15s;}
  .pi-tab:last-child{border-right:0;}
  .pi-tab.on{background:var(--ink);color:var(--paper);font-weight:700;}
  .pi-tab:hover:not(.on){color:var(--ink);}
  .pi-sort{appearance:none;background:var(--paper);border:1px solid var(--rule);color:var(--ink-soft);
    font-family:var(--mono);font-size:10px;letter-spacing:.18em;text-transform:uppercase;
    padding:10px 14px;cursor:pointer;margin-left:8px;}
  .pi-sort:focus{outline:none;}
  /* Contact sheet */
  .pi-sheet{display:grid;grid-template-columns:repeat(6,1fr);gap:18px;padding:6px 0 16px;}
  .pi-frame{position:relative;aspect-ratio:2/3;border:1px solid var(--rule);
    background:linear-gradient(180deg,#1a1712,#0b0a07);overflow:hidden;
    transition:transform .25s ease,border-color .2s ease;cursor:pointer;}
  .pi-frame:hover{transform:translateY(-3px);border-color:var(--ink-soft);}
  .pi-frame::before{content:"";position:absolute;inset:0;
    background:repeating-linear-gradient(135deg,transparent 0 9px,rgba(243,236,224,.035) 9px 10px);}
  .pi-frame::after{content:"";position:absolute;inset:0;
    background:linear-gradient(180deg,rgba(0,0,0,0) 50%,rgba(0,0,0,.85) 100%);}
  .pi-frame img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;}
  .pi-perf{position:absolute;top:0;bottom:0;left:0;width:14px;
    background:linear-gradient(180deg,var(--paper) 0 50%,transparent 0) 0 0/100% 22px repeat-y,var(--paper-2);
    border-right:1px solid var(--rule);opacity:.85;z-index:3;}
  .pi-perf.r{left:auto;right:0;border-right:0;border-left:1px solid var(--rule);}
  .pi-frame-no{position:absolute;top:10px;right:22px;font-family:var(--mono);font-size:9px;
    letter-spacing:.16em;color:var(--ink-soft);opacity:.7;z-index:4;}
  .pi-frame-meta{position:absolute;left:22px;right:22px;bottom:14px;z-index:4;}
  .pi-frame-meta .yr{font-family:var(--mono);font-size:9px;letter-spacing:.2em;color:var(--amber);
    text-transform:uppercase;margin-bottom:4px;}
  .pi-frame-meta .ttl{font-family:var(--serif);font-style:italic;font-weight:700;font-size:15px;
    line-height:1.05;color:var(--ink);margin:0;}
  .pi-frame-meta .role{font-family:var(--mono);font-size:8px;letter-spacing:.14em;color:var(--ink-soft);
    text-transform:uppercase;margin-top:4px;}
  .pi-rating{position:absolute;top:10px;left:22px;font-family:var(--mono);font-size:9px;
    letter-spacing:.14em;color:var(--ink);z-index:4;}
  .pi-rating em{color:var(--amber);font-style:normal;font-weight:700;}
  .pi-upcoming-pill{position:absolute;top:10px;right:22px;font-family:var(--mono);font-size:8px;
    letter-spacing:.12em;text-transform:uppercase;background:var(--amber);color:#1a1206;
    padding:3px 6px;z-index:4;}
  /* Quote strip */
  .pi-strip{display:grid;grid-template-columns:280px 1fr;gap:32px;
    padding:48px 0 0;border-top:1px solid var(--rule);margin-top:48px;}
  .pi-strip h3{font-family:var(--serif);font-weight:400;font-style:italic;font-size:28px;margin:0 0 8px;}
  .pi-strip h3 b{font-style:normal;font-weight:900;}
  .pi-quote{padding:6px 0 6px 32px;border-left:2px solid var(--amber);max-width:780px;}
  .pi-quote q{font-family:var(--serif);font-style:italic;font-size:22px;line-height:1.35;
    color:var(--ink);quotes:'\\201C' '\\201D';}
  .pi-quote q::before{content:open-quote;color:var(--amber);margin-right:.1em;}
  .pi-quote q::after{content:close-quote;color:var(--amber);margin-left:.05em;}
  .pi-quote .cite{font-family:var(--mono);font-size:10px;letter-spacing:.14em;text-transform:uppercase;
    color:var(--ink-faint);margin-top:14px;display:block;}
  /* Footer */
  .pi-footer{display:flex;justify-content:space-between;align-items:baseline;padding-top:36px;
    margin-top:48px;border-top:1px solid var(--rule);font-family:var(--mono);font-size:10px;
    letter-spacing:.18em;text-transform:uppercase;color:var(--ink-faint);}
  /* Responsive */
  @media(max-width:1279px){.pi-sheet{grid-template-columns:repeat(5,1fr);}.pi-file-no{display:none;}}
  @media(max-width:1023px){
    .pi-page{padding:20px 32px 60px;}
    .pi-hero{grid-template-columns:1fr;gap:32px;padding:36px 0 28px;}
    .pi-name{font-size:clamp(48px,10vw,96px);}
    .pi-bio-wrap{grid-template-columns:1fr;gap:32px;}
    .pi-sheet{grid-template-columns:repeat(4,1fr);}
    .pi-strip{grid-template-columns:1fr;}
  }
  @media(max-width:767px){
    .pi-page{padding:16px 20px 48px;}
    .pi-stats{grid-template-columns:repeat(2,1fr);}
    .pi-stat:nth-child(even){border-right:0;}
    .pi-stat:nth-child(n+3){border-top:1px solid var(--rule);}
    .pi-sheet{grid-template-columns:repeat(3,1fr);gap:12px;}
    .pi-sec h2{font-size:32px;}
  }
  @media(max-width:479px){.pi-sheet{grid-template-columns:repeat(2,1fr);}}
`;

// ── Main component ────────────────────────────────────────────────────────────
export default function PersonDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const personId = Number(id);

  const [person, setPerson] = useState<PersonData | null>(null);
  const [castCredits, setCastCredits] = useState<PersonCredit[]>([]);
  const [crewCredits, setCrewCredits] = useState<PersonCredit[]>([]);
  const [externalIds, setExternalIds] = useState<ExternalIds | null>(null);
  const [loading, setLoading] = useState(true);
  const [isFollowed, setIsFollowed] = useState(false);
  const [activeTab, setActiveTab] = useState<"all" | "acting" | "directing" | "producing">("all");
  const [sort, setSort] = useState<"popular" | "newest">("popular");

  useEffect(() => {
    if (!personId) return;
    const lib = loadLibrary();
    setIsFollowed((lib.followedPeople ?? []).some((p) => p.id === personId));
  }, [personId]);

  useEffect(() => {
    if (!personId) return;
    setPerson(null); setCastCredits([]); setCrewCredits([]); setExternalIds(null); setLoading(true);
    Promise.all([
      tmdbFetch<PersonData>(`/person/${personId}`),
      tmdbFetch<{ cast: PersonCredit[]; crew: PersonCredit[] }>(`/person/${personId}/combined_credits`),
      tmdbFetch<ExternalIds>(`/person/${personId}/external_ids`).catch(() => ({})),
    ]).then(([p, c, ext]) => {
      setPerson(p);
      setExternalIds(ext as ExternalIds);
      const dedup = (arr: PersonCredit[]) => {
        const seen = new Set<number>();
        return arr.filter((x) => !seen.has(x.id) && seen.add(x.id));
      };
      const cast = dedup(c.cast || []);
      const crew = dedup(c.crew || []);
      setCastCredits(cast);
      setCrewCredits(crew);
      if (p.known_for_department === "Directing" && crew.filter(x => x.job === "Director").length > 0) {
        setActiveTab("directing");
      }
    }).catch(() => {}).finally(() => setLoading(false));
  }, [personId]);

  const toggleFollow = () => {
    if (!person) return;
    const lib = loadLibrary();
    const existing = lib.followedPeople ?? [];
    lib.followedPeople = isFollowed
      ? existing.filter((p) => p.id !== personId)
      : [{ id: person.id, name: person.name, profilePath: person.profile_path || null, knownFor: person.known_for_department || "Actor" }, ...existing];
    saveLibrary(lib);
    setIsFollowed(!isFollowed);
    window.dispatchEvent(new Event("library-updated"));
  };

  // ── Derived data ─────────────────────────────────────────────────────────
  const allCredits = useMemo(() => {
    const seen = new Set<string>();
    return [...castCredits, ...crewCredits].filter(c => {
      const key = `${c.id}-${c.media_type}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [castCredits, crewCredits]);

  const dirCredits = useMemo(() => crewCredits.filter(c => c.job === "Director"), [crewCredits]);
  const prodCredits = useMemo(() => crewCredits.filter(c => c.job === "Producer" || c.job === "Executive Producer"), [crewCredits]);
  const castMovies = castCredits.filter(x => x.media_type === "movie").length;
  const castTV = castCredits.filter(x => x.media_type === "tv").length;
  const dirCount = dirCredits.length;
  const prodCount = prodCredits.length;
  const totalCredits = castCredits.length + crewCredits.length;

  const activeSpan = useMemo(() => {
    // Archive-footage and "thanks" credits on old films can predate the
    // person's birth (e.g. 1944 for someone born in 1970) — ignore those.
    const birthYear = Number((person?.birthday || "").slice(0, 4)) || 0;
    const years = allCredits
      .map(c => (c.release_date || c.first_air_date || "").slice(0, 4))
      .filter(Boolean).map(Number).filter(y => !isNaN(y) && y >= birthYear);
    if (!years.length) return null;
    const earliest = Math.min(...years);
    if (person?.deathday) return `${earliest}–${person.deathday.slice(0, 4)}`;
    return `${earliest}–Present`;
  }, [allCredits, person]);

  const stats = useMemo(() => {
    const topRating = allCredits.length > 0 ? Math.max(...allCredits.map(c => c.vote_average || 0)) : 0;
    const fourthN = dirCount > 0 ? dirCount : Math.round(topRating);
    const maxN = Math.max(totalCredits, castMovies, castTV, fourthN, 1);
    return [
      { label: "Credits",  num: String(totalCredits), pct: totalCredits / maxN },
      { label: "Features", num: String(castMovies),   pct: castMovies / maxN },
      { label: "Series",   num: String(castTV),        pct: castTV / maxN },
      {
        label: dirCount > 0 ? "Directed" : "Top-rated",
        num: dirCount > 0 ? String(dirCount) : topRating.toFixed(1),
        pct: fourthN / maxN,
      },
    ];
  }, [totalCredits, castMovies, castTV, dirCount, allCredits]);

  const tickerItems = useMemo(() =>
    [...allCredits]
      .filter(c => (c.vote_average || 0) > 0)
      .sort((a, b) => (b.release_date || b.first_air_date || "").localeCompare(a.release_date || a.first_air_date || ""))
      .slice(0, 3),
    [allCredits]
  );

  const sigGenre   = useMemo(() => signatureGenres(castCredits), [castCredits]);
  const mostRecent = useMemo(() => [...allCredits].sort((a, b) => (b.release_date || b.first_air_date || "").localeCompare(a.release_date || a.first_air_date || ""))[0], [allCredits]);
  const highestRated = useMemo(() => [...allCredits].sort((a, b) => (b.vote_average || 0) - (a.vote_average || 0))[0], [allCredits]);
  const nextRelease  = useMemo(() => allCredits.filter(c => isUpcoming(c)).sort((a, b) => (a.release_date || a.first_air_date || "").localeCompare(b.release_date || b.first_air_date || ""))[0], [allCredits]);
  const uniqueTotal  = useMemo(() => new Set(allCredits.map(c => c.id)).size, [allCredits]);

  const creditYears = useMemo(() => {
    const years = allCredits.map(c => (c.release_date || c.first_air_date || "").slice(0, 4)).filter(Boolean).map(Number).filter(y => !isNaN(y));
    if (!years.length) return 0;
    return NOW.getFullYear() - Math.min(...years);
  }, [allCredits]);

  const filmographyCredits = useMemo(() => {
    let src: PersonCredit[];
    if (activeTab === "acting")    src = castCredits;
    else if (activeTab === "directing")  src = dirCredits;
    else if (activeTab === "producing")  src = prodCredits;
    else                                  src = allCredits;
    return [...src].sort((a, b) =>
      sort === "newest"
        ? (b.release_date || b.first_air_date || "").localeCompare(a.release_date || a.first_air_date || "")
        : (b.vote_average || 0) - (a.vote_average || 0)
    );
  }, [activeTab, sort, castCredits, dirCredits, prodCredits, allCredits]);

  if (loading) return <Skeleton />;
  if (!person) return null;

  const bioParagraphs = (person.biography || "").split(/\n\n+/).filter(Boolean);
  const firstName = person.name.split(" ")[0];

  // Smart name split: first word on row 1, rest on row 2
  const nameParts = person.name.trim().split(/\s+/);
  const namePt1 = nameParts[0];
  const namePt2 = nameParts.slice(1).join(" ");

  // Age — plain computation (not a hook), person is guaranteed non-null here
  const age = (() => {
    if (!person.birthday) return null;
    const birth = new Date(person.birthday);
    const ref = person.deathday ? new Date(person.deathday) : NOW;
    let a = ref.getFullYear() - birth.getFullYear();
    const m = ref.getMonth() - birth.getMonth();
    if (m < 0 || (m === 0 && ref.getDate() < birth.getDate())) a--;
    return a;
  })();

  return (
    <div className="person-index">
      <style>{CSS}</style>
      <MobileInnerNav />
      <div className="pi-page">

        {/* ── Rail ── */}
        <div className="pi-rail">
          <div className="pi-rail-l">
            <span style={{ color: "var(--ink)", fontWeight: 700 }}>
              <span className="reg" />INDEX
            </span>
            <button className="pi-back" onClick={() => navigate(-1)}>← Back</button>
          </div>
          <div className="pi-rail-r">
            <span><span className="dot" />FILE No. {pad4(personId)} / PEOPLE</span>
            <span>SEARCH ⌘K</span>
          </div>
        </div>

        {/* ── Hero ── */}
        <section className="pi-hero">
          <div className="pi-file-no">
            SUBJECT&nbsp;·&nbsp;{pad4(personId)}&nbsp;·&nbsp;
            {person.deathday
              ? `${person.birthday?.slice(0, 4) || "?"} — ${person.deathday.slice(0, 4)}`
              : "LIVING ARTIST"}
          </div>

          {/* Left: name + metadata */}
          <div>
            <h1 className="pi-name">
              <span className="row up">{namePt1}</span>
              {namePt2 && <span className="row dn">{namePt2}<em>—</em></span>}
            </h1>
            <div>
              {person.known_for_department && (
                <div className="pi-meta-row">
                  <span className="k">Profession</span>
                  <span className="v">{person.known_for_department}</span>
                </div>
              )}
              {person.birthday && (
                <div className="pi-meta-row">
                  <span className="k">Born</span>
                  <span className="v">{person.birthday}{person.place_of_birth ? ` · ${person.place_of_birth}` : ""}</span>
                </div>
              )}
              {age !== null && (
                <div className="pi-meta-row">
                  <span className="k">Age</span>
                  <span className="v">
                    {age} years{person.deathday ? <span style={{ color: "var(--ink-faint)", fontSize: 12, marginLeft: 6 }}>† deceased</span> : ""}
                  </span>
                </div>
              )}
              {activeSpan && (
                <div className="pi-meta-row">
                  <span className="k">Active</span>
                  <span className="v">{activeSpan}</span>
                </div>
              )}
              {(person.also_known_as || []).length > 0 && (
                <div className="pi-meta-row">
                  <span className="k">Also known</span>
                  <span className="v">{(person.also_known_as || []).slice(0, 2).join(", ")}</span>
                </div>
              )}
            </div>
            <div className="pi-socials">
              {externalIds?.imdb_id && (
                <a href={`https://imdb.com/name/${externalIds.imdb_id}`} target="_blank" rel="noopener noreferrer" className="pi-pill">
                  <span className="sw" style={{ background: "var(--amber)" }} />IMDb
                </a>
              )}
              {externalIds?.instagram_id && (
                <a href={`https://instagram.com/${externalIds.instagram_id}`} target="_blank" rel="noopener noreferrer" className="pi-pill">
                  <span className="sw" style={{ background: "#d6406e" }} />Instagram
                </a>
              )}
              {externalIds?.twitter_id && (
                <a href={`https://twitter.com/${externalIds.twitter_id}`} target="_blank" rel="noopener noreferrer" className="pi-pill">
                  <span className="sw" style={{ background: "var(--ink)" }} />Twitter / X
                </a>
              )}
            </div>
          </div>

          {/* Right: portrait */}
          <div className="pi-portrait">
            {person.profile_path
              ? <img src={`${POSTER_BASE}${person.profile_path}`} alt={person.name} />
              : (
                <div className="ph">
                  <span className="glyph">{person.name[0]}</span>
                  <span>{person.name}</span>
                </div>
              )}
            <div className="stripes" />
            <div className="corners" />
            <div className="tag">REF · TMDB-{personId}</div>
            <div className="bot">
              <span>TMDB · {personId}</span>
              <span>{totalCredits} CREDITS</span>
            </div>
          </div>
        </section>

        {/* ── Ticker ── */}
        {tickerItems.length > 0 && (
          <div className="pi-ticker">
            <span>NOW PLAYING</span>
            <div className="pi-ticker-mid">
              <span>
                {tickerItems.map((c, i) => (
                  <React.Fragment key={`${c.id}-${c.media_type}`}>
                    {i > 0 && <span style={{ color: "var(--rule)", margin: "0 4px" }}>·</span>}
                    <b>{c.title || c.name}</b>{" · "}{getYear(c)}{" · "}<i>★ {((c.vote_average || 0) / 2).toFixed(1)}</i>
                  </React.Fragment>
                ))}
              </span>
            </div>
            <span>UPDATED · {TODAY_LABEL}</span>
          </div>
        )}

        {/* ── Stats ── */}
        <div className="pi-stats">
          {stats.map((s) => (
            <div key={s.label} className="pi-stat">
              <div className="lbl">{s.label}</div>
              <div className="num">{s.num}<em>.</em></div>
              <div className="bar"><i style={{ width: `${Math.round(s.pct * 100)}%` }} /></div>
            </div>
          ))}
        </div>

        {/* ── Bio + Actions + At-a-glance ── */}
        <div className="pi-bio-wrap">
          {/* Sidebar */}
          <div>
            <span className="pi-side-lbl">§ I — Biography</span>
            <div className="pi-actions">
              <button className="pi-act primary" onClick={toggleFollow}>
                <span>{isFollowed ? "Following ✓" : "+ Follow Subject"}</span>
                <span style={{ opacity: .6 }}>→</span>
              </button>
              {externalIds?.imdb_id && (
                <a href={`https://imdb.com/name/${externalIds.imdb_id}`} target="_blank" rel="noopener noreferrer" className="pi-act">
                  <span>IMDb Profile ↗</span>
                  <span style={{ opacity: .6 }}>→</span>
                </a>
              )}
            </div>
            <div style={{ marginTop: 20, fontFamily: "var(--mono)", fontSize: 10, letterSpacing: ".1em", textTransform: "uppercase", color: "var(--ink-faint)", lineHeight: 1.6 }}>
              Filed by GoodFilm Editorial<br />
              Revised {TODAY_LABEL} · v.{personId}
            </div>
          </div>

          {/* Biography */}
          <div className="pi-bio-text">
            {bioParagraphs.length === 0
              ? <p>No biography on file.</p>
              : bioParagraphs.map((para, i) => (
                  <p key={i} className={i === 0 ? "dropcap" : ""}>{para}</p>
                ))}
          </div>

          {/* At a glance */}
          <div>
            <div style={{ fontFamily: "var(--mono)", fontSize: 10, letterSpacing: ".14em", textTransform: "uppercase", color: "var(--ink-faint)", marginBottom: 12 }}>
              At a glance
            </div>
            {[
              { k: "Signature Genre", v: sigGenre, amber: false },
              { k: "Most Recent",     v: mostRecent ? (mostRecent.title || mostRecent.name || "—") : "—", amber: false },
              { k: "Highest Rated",   v: highestRated ? `${highestRated.title || highestRated.name} (★${((highestRated.vote_average || 0) / 2).toFixed(1)})` : "—", amber: false },
              { k: "Total Titles",    v: String(uniqueTotal), amber: false },
              { k: "Next Release",    v: nextRelease ? (nextRelease.title || nextRelease.name || "—") : "—", amber: Boolean(nextRelease) },
            ].map(row => (
              <div key={row.k} className="pi-glance-row">
                <span className="k">{row.k}</span>
                <span className={`v${row.amber ? " amber" : ""}`}>{row.v}</span>
              </div>
            ))}
            {creditYears > 0 && (
              <div className="pi-editor-note">
                A working artist with {totalCredits} credits across {creditYears} years.
              </div>
            )}
          </div>
        </div>

        {/* ── Filmography ── */}
        <div className="pi-sec">
          <h2>Selected <b>Filmography</b></h2>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div className="pi-tabs">
              <button className={`pi-tab${activeTab === "all" ? " on" : ""}`} onClick={() => setActiveTab("all")}>
                All · {allCredits.length}
              </button>
              <button className={`pi-tab${activeTab === "acting" ? " on" : ""}`} onClick={() => setActiveTab("acting")}>
                Acting · {castCredits.length}
              </button>
              {dirCount > 0 && (
                <button className={`pi-tab${activeTab === "directing" ? " on" : ""}`} onClick={() => setActiveTab("directing")}>
                  Directing · {dirCount}
                </button>
              )}
              {prodCount > 0 && (
                <button className={`pi-tab${activeTab === "producing" ? " on" : ""}`} onClick={() => setActiveTab("producing")}>
                  Producing · {prodCount}
                </button>
              )}
            </div>
            <select className="pi-sort" value={sort} onChange={e => setSort(e.target.value as "popular" | "newest")}>
              <option value="popular">Sort: Popular ▾</option>
              <option value="newest">Sort: Year ▾</option>
            </select>
          </div>
        </div>

        <div className="pi-sheet">
          {filmographyCredits.map((credit, i) => {
            const mt: MediaType = credit.media_type === "tv" ? "tv" : "movie";
            const year = getYear(credit);
            const title = credit.title || credit.name || "";
            const role = credit.character || credit.job || "";
            const rating = credit.vote_average || 0;
            const upcoming = isUpcoming(credit);
            return (
              <div
                key={`${credit.id}-${credit.media_type}-${i}`}
                className="pi-frame"
                onClick={() => navigate(`/media/${mt}/${credit.id}`)}
              >
                {credit.poster_path && (
                  <img src={`${POSTER_BASE}${credit.poster_path}`} alt={title} loading="lazy" />
                )}
                <div className="pi-perf" />
                <div className="pi-perf r" />
                {upcoming
                  ? <div className="pi-upcoming-pill">Upcoming</div>
                  : <div className="pi-frame-no">{i + 1} / {filmographyCredits.length}</div>
                }
                {rating > 0 && !upcoming && (
                  <div className="pi-rating"><em>★</em> {(rating / 2).toFixed(1)}</div>
                )}
                <div className="pi-frame-meta">
                  <div className="yr">{year}{year ? " · " : ""}{mt.toUpperCase()}</div>
                  <p className="ttl">{title}</p>
                  {role && <div className="role">{role}</div>}
                </div>
              </div>
            );
          })}
        </div>

        {/* ── Editorial note / quote strip ── */}
        {creditYears > 5 && sigGenre !== "—" && (
          <div className="pi-strip">
            <div>
              <h3>Editorial <b>Note</b></h3>
            </div>
            <div className="pi-quote">
              <q>Working primarily in {sigGenre}, {firstName}'s catalogue spans {creditYears} years and {totalCredits} credits.</q>
              <span className="cite">GoodFilm Editorial · Compiled {TODAY_LABEL}</span>
            </div>
          </div>
        )}

        {/* ── Footer ── */}
        <div className="pi-footer">
          <span>© GoodFilm · A Catalogue of Working Artists</span>
          <span>Set in Bodoni Moda &amp; JetBrains Mono</span>
          <span>File {pad4(personId)} · Updated {TODAY_LABEL}</span>
        </div>
        <div className="h-24 md:hidden" aria-hidden />

      </div>
    </div>
  );
}
