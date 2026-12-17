// Допоміжні функції «мальованого» стилю: нерівні контури, чорнильне обведення, м'які тіні.
import { COLORS } from './config/style.js';

export const INK = COLORS.ink;

// Простий детермінований генератор випадкових чисел (щоб карта завжди однакова)
export function makeRng(seed = 1) {
  let s = seed >>> 0;
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + (b - a) * next();
  next.int = (a, b) => Math.floor(a + (b - a + 1) * next());
  return next;
}

// Ділить ребра многокутника й трохи зсуває точки — контур стає «намальованим від руки»
export function wobble(points, rng, amp = 1.2, seg = 10) {
  const out = [];
  for (let i = 0; i < points.length; i++) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const n = Math.max(1, Math.round(len / seg));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const j = k === 0 ? amp * 0.4 : amp;
      out.push({ x: a.x + (b.x - a.x) * t + rng.range(-j, j), y: a.y + (b.y - a.y) * t + rng.range(-j, j) });
    }
  }
  return out;
}

export const rectPts = (x, y, w, h) => [
  { x, y },
  { x: x + w, y },
  { x: x + w, y: y + h },
  { x, y: y + h },
];

export function ellipsePts(cx, cy, rx, ry, n = 28) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push({ x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry });
  }
  return pts;
}

// Органічна пляма: радіус «дихає» від кута
export function blobPts(cx, cy, rx, ry, rng, bumps = 0.12, n = 40) {
  const p1 = rng() * 6;
  const p2 = rng() * 6;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + bumps * (0.6 * Math.sin(3 * a + p1) + 0.4 * Math.sin(5 * a + p2));
    pts.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * k });
  }
  return pts;
}

// Товщина всіх чорнильних контурів (1 — як задано, менше — тонше)
export const INK_SCALE = 0.65;

// Заливка + чорнильний контур
export function ink(g, pts, fill, { width = 2.5, outline = INK, alpha = 1, stroke = true } = {}) {
  g.fillStyle(fill, alpha).fillPoints(pts, true);
  if (stroke && width > 0) g.lineStyle(Math.max(0.8, width * INK_SCALE), outline, 1).strokePoints(pts, true, true);
}

// Нерівний прямокутник / еліпс з обведенням
export function inkRect(g, rng, x, y, w, h, fill, opts = {}) {
  ink(g, wobble(rectPts(x, y, w, h), rng, opts.amp ?? 1, opts.seg ?? 10), fill, opts);
}

export function inkEllipse(g, rng, cx, cy, rx, ry, fill, opts = {}) {
  ink(g, wobble(ellipsePts(cx, cy, rx, ry, opts.n ?? 24), rng, opts.amp ?? 0.8, 8), fill, opts);
}

// Нерівна лінія (дошки, гілки, стебла)
export function inkLine(g, rng, x1, y1, x2, y2, width, color, amp = 0.8) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const n = Math.max(2, Math.round(len / 8));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const j = i === 0 || i === n ? 0 : amp;
    pts.push({ x: x1 + (x2 - x1) * t + rng.range(-j, j), y: y1 + (y2 - y1) * t + rng.range(-j, j) });
  }
  g.lineStyle(width, color, 1).strokePoints(pts, false, false);
}

// М'яка тінь під об'єктом
export function groundShadow(g, cx, cy, rx, ry, alpha = 0.2) {
  g.fillStyle(0x2b2412, alpha * 0.6).fillEllipse(cx, cy, rx * 2 + 6, ry * 2 + 4);
  g.fillStyle(0x2b2412, alpha).fillEllipse(cx, cy, rx * 2, ry * 2);
}

// Глибина за «ногами» об'єкта: що нижче на екрані, то ближче до глядача
export const ySortDepth = (base, y) => base + y / 100;

// Плавний одновимірний шум 0..1 — для природного мерехтіння полум'я
const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export function noise1(t) {
  const i = Math.floor(t);
  const f = t - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) + (hash(i + 1) - hash(i)) * u;
}
// Кілька октав шуму: повільне «дихання» + дрібне тремтіння
export const flickerNoise = (t, seed = 0) =>
  0.55 * noise1(t * 2.1 + seed) + 0.3 * noise1(t * 5.3 + seed * 3.7) + 0.15 * noise1(t * 11.7 + seed * 7.1);

export const smooth = (k) => {
  const x = Math.max(0, Math.min(1, k));
  return x * x * (3 - 2 * x);
};
export const lerp = (a, b, k) => a + (b - a) * k;

export function lerpColor(c1, c2, k) {
  const r = Math.round(lerp((c1 >> 16) & 255, (c2 >> 16) & 255, k));
  const g = Math.round(lerp((c1 >> 8) & 255, (c2 >> 8) & 255, k));
  const b = Math.round(lerp(c1 & 255, c2 & 255, k));
  return (r << 16) | (g << 8) | b;
}

// Крапля полум'я: заокруглений низ радіусом w, вершина на висоті h, зсунута на sway
export function teardrop(cx, by, w, h, sway) {
  const pts = [];
  const cy = by - w;
  const steps = 8;
  for (let i = steps; i >= 0; i--) {
    const u = i / steps;
    pts.push({ x: cx + sway * u * u + w * Math.pow(1 - u, 1.2), y: cy - u * (h - w) });
  }
  for (let i = 1; i < 10; i++) {
    const a = (i / 10) * Math.PI;
    pts.push({ x: cx + w * Math.cos(a), y: cy + w * Math.sin(a) });
  }
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    pts.push({ x: cx + sway * u * u - w * Math.pow(1 - u, 1.2), y: cy - u * (h - w) });
  }
  return pts;
}
