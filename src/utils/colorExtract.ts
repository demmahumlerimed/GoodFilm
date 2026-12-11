// Extracts a vivid accent color from an image for ambient background washes
// (the technique behind Vivarium's hero color swirl — sample the artwork
// itself instead of looking up a fixed genre palette).

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) { const v = Math.round(l * 255); return [v, v, v]; }
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [
    Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    Math.round(hue2rgb(p, q, h) * 255),
    Math.round(hue2rgb(p, q, h - 1 / 3) * 255),
  ];
}

const toHex = (n: number) => n.toString(16).padStart(2, "0");

/**
 * Samples a downscaled copy of the image and averages its pixels, then
 * boosts saturation and pins lightness to a mid band — a plain pixel
 * average reads as muddy grey, so this pushes it toward a usable accent.
 * Resolves `null` on any failure (load error, etc.) so callers can fall
 * back to a static theme color.
 *
 * `tmdbPath` is a TMDB image path (e.g. "/abc123.jpg", as stored on
 * MediaItem.backdrop_path) — this routes the request through
 * /api/image-proxy rather than fetching image.tmdb.org directly, because
 * that CDN sends no Access-Control-Allow-Origin header at all, so a
 * crossOrigin="anonymous" fetch fails outright. Proxying through our own
 * origin makes the image same-origin, so the canvas is never tainted.
 */
export async function extractAccentColor(tmdbPath: string): Promise<string | null> {
  const src = `/api/image-proxy?path=${encodeURIComponent(`/t/p/w300${tmdbPath}`)}`;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) { resolve(null); return; }
        // Sample only the bottom third of the backdrop, not the whole image.
        // The wash sits visually adjacent to that bottom edge, so it should
        // pick up whatever's actually there (often darker, muted tones) —
        // averaging the full image instead lets a bright sky or a dominant
        // subject higher up skew the color toward something that doesn't
        // match what the wash is supposed to be continuing from.
        const cropY = img.naturalHeight * (2 / 3);
        const cropH = img.naturalHeight - cropY;
        ctx.drawImage(img, 0, cropY, img.naturalWidth, cropH, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < data.length; i += 4) {
          r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
        }
        r /= n; g /= n; b /= n;
        const [h, s, l] = rgbToHsl(r, g, b);
        // Matched to pixel samples measured directly off 3 reference
        // screenshots (near-hero, mid-page, and footer gaps between rows):
        // lightness stayed ~0.06-0.09 almost everywhere (one naturally vivid
        // orange hero topped out at ~0.24) and saturation tracked the
        // source's own hue with no artificial floor — one reference's hero
        // measured literally s=0 (flat grey), which earlier floors here
        // would have forced into a fake hue. No floor on either value now;
        // only a ceiling so a very bright/saturated source doesn't run away.
        const boostedS = Math.min(0.65, s * 1.3);
        const boostedL = Math.min(0.16, Math.max(l * 0.6, 0.06));
        const [br, bg, bb] = hslToRgb(h, boostedS, boostedL);
        resolve(`#${toHex(br)}${toHex(bg)}${toHex(bb)}`);
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}
