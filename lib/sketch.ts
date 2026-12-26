/**
 * Hand-drawn lines as SVG path data. Every drawing in the app is made from these.
 * The seed fixes how a line wobbles, so the same thing looks the same on every visit and on the server.
 */
export type Point = [number, number];
export type Rect = [x: number, y: number, w: number, h: number];
type LineOptions = { seed?: number; over?: number; wobble?: number; bow?: number };

const n = (v: number) => String(Math.round(v * 10) / 10);

/** A random number source that always gives the same numbers for the same seed. */
export function rng(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A steady number for a piece of text, such as a task ID, to use as a seed. */
export const seedOf = (text: string) => [...text].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 9973, 7);

/** A smooth curve through the points. */
export function smooth(p: Point[]): string {
  let d = `M ${n(p[0][0])} ${n(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i], b = p[i], c = p[i + 1], e = p[i + 2] ?? c;
    d += ` C ${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
  }
  return d;
}

export const poly = (p: Point[]) => `M ${p.map((a) => `${n(a[0])} ${n(a[1])}`).join(" L ")} Z`;

function points(x1: number, y1: number, x2: number, y2: number, { seed = 1, over = 5, wobble = 0.5, bow = 1 }: LineOptions = {}): Point[] {
  const r = rng(seed * 7919 + 13);
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / length, uy = (y2 - y1) / length;
  const a = over * (0.5 + r() * 0.9), b = over * (0.5 + r() * 0.9);
  const fx = x1 - ux * a, fy = y1 - uy * a, total = length + a + b;
  const steps = Math.max(2, Math.round(total / 46));
  const curve = (r() - 0.5) * 2 * Math.min(1.6, total * 0.004) * bow;
  return Array.from({ length: steps + 1 }, (_, i): Point => {
    const t = i / steps;
    const off = Math.sin(Math.PI * t) * curve + (r() - 0.5) * 2 * wobble * (i > 0 && i < steps ? 1 : 0.5);
    return [fx + ux * total * t - uy * off, fy + uy * total * t + ux * off];
  });
}

/** One pencil line from corner to corner, running a little past both ends. Draw it with a stroke. */
export const line = (x1: number, y1: number, x2: number, y2: number, o?: LineOptions) => smooth(points(x1, y1, x2, y2, o));

/** An ink line that gets thinner at both ends. Draw it with a fill, not a stroke. */
export function ink(x1: number, y1: number, x2: number, y2: number, { weight = 1.8, ...o }: LineOptions & { weight?: number } = {}): string {
  const p = points(x1, y1, x2, y2, { over: 5, ...o });
  const r = rng((o.seed ?? 1) * 577 + 3);
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / length, ny = (x2 - x1) / length;
  const half = p.map((_, i) => (weight / 2) * (i === 0 || i === p.length - 1 ? 0.35 : 0.82 + r() * 0.42));
  const up = p.map((a, i): Point => [a[0] + nx * half[i], a[1] + ny * half[i]]);
  const down = p.map((a, i): Point => [a[0] - nx * half[i], a[1] - ny * half[i]]).reverse();
  return `${smooth(up)} L ${smooth(down).slice(2)} Z`;
}

const sides = (x: number, y: number, w: number, h: number): [number, number, number, number][] =>
  [[x, y, x + w, y], [x + w, y, x + w, y + h], [x + w, y + h, x, y + h], [x, y + h, x, y]];

/** Four lines that cross at the corners, the way a drafter draws a box. */
export const box = (x: number, y: number, w: number, h: number, o: LineOptions = {}) =>
  sides(x, y, w, h).map((s, i) => line(...s, { ...o, seed: (o.seed ?? 1) + i })).join(" ");

export const inkBox = (x: number, y: number, w: number, h: number, o: LineOptions & { weight?: number } = {}) =>
  sides(x, y, w, h).map((s, i) => ink(...s, { ...o, seed: (o.seed ?? 1) + i })).join(" ");

/** Slanted shading lines that fill a rectangle. A wider gap reads as unfinished, a narrow one as finished. */
export function hatch(x: number, y: number, w: number, h: number, { gap = 6, seed = 1, jitter = 1 }: { gap?: number; seed?: number; jitter?: number } = {}): string {
  const r = rng(seed * 31 + 7);
  const j = () => (r() - 0.5) * 2 * jitter;
  let d = "";
  for (let c = gap * 0.6; c < w + h; c += gap * (0.85 + r() * 0.3)) {
    d += `${d ? " " : ""}M ${n(x + Math.min(c, w) + j())} ${n(y + c - Math.min(c, w) + j())} L ${n(x + c - Math.min(c, h) + j())} ${n(y + Math.min(c, h) + j())}`;
  }
  return d;
}

/**
 * A rectangle filled with a marker: strokes beside each other that spill a little past the edge.
 * Fill `base` with the color, then `laps` again at about 30% to show where two strokes overlap.
 */
export function wash(x: number, y: number, w: number, h: number, { seed = 1, spill = 2.5, band = 15, dx = 1.5, dy = 1.2 }: { seed?: number; spill?: number; band?: number; dx?: number; dy?: number } = {}): { base: string; laps: string } {
  const r = rng(seed * 101 + 17);
  const rows = Math.max(1, Math.round(h / band)), bh = h / rows;
  const j = () => (r() - 0.45) * 2 * spill;
  const right: Point[] = [], left: Point[] = [], laps: string[] = [];
  const X = x + dx, Y = y + dy;
  let tilt = 0;
  for (let i = 0; i < rows; i++) {
    const a = X + w + j(), b = X - j();
    const t = i ? tilt : (r() - 0.5) * 2;
    const e = i === rows - 1 ? (r() - 0.5) * 2 : (tilt = (r() - 0.5) * Math.min(3, w * 0.012));
    right.push([a, Y + i * bh + t], [a + (r() - 0.5) * 1.4, Y + (i + 1) * bh + e]);
    left.push([b, Y + i * bh - t], [b + (r() - 0.5) * 1.4, Y + (i + 1) * bh - e]);
    if (i) {
      const th = 1.2 + r() * 1.8, y0 = Y + i * bh, l = X - spill * 0.4, z = X + w + spill * 0.4;
      laps.push(poly([[l, y0 - t - th / 2], [z, y0 + t - th / 2], [z, y0 + t + th / 2], [l, y0 - t + th / 2]]));
    }
  }
  return { base: poly([...right, ...left.reverse()]), laps: laps.join(" ") };
}

/** A circle drawn in one go, where the end runs past the start. */
export function ring(cx: number, cy: number, radius: number, seed = 1): string {
  const r = rng(seed * 211 + 5);
  const start = -1.9 + r() * 0.4;
  return smooth(Array.from({ length: 15 }, (_, i): Point => {
    const a = start + (i / 13) * Math.PI * 2;
    const q = radius + (r() - 0.5) * radius * 0.08;
    return [cx + Math.cos(a) * q, cy + Math.sin(a) * q];
  }));
}

/**
 * Splits a rectangle into cells whose area matches their weight, in reading order.
 * It tries rows and columns and keeps whichever gets closest to the wanted shape (width divided by height).
 */
export function cells(weights: number[], x: number, y: number, w: number, h: number, ratio = 1.5): Rect[] {
  const N = weights.length;
  if (!N) return [];
  const sum = (a: number[]) => a.reduce((p, c) => p + c, 0);
  const total = sum(weights) || 1;
  const solve = (W: number, H: number, want: number) => {
    const best = [0], from = [0];
    for (let i = 1; i <= N; i++) {
      best[i] = Infinity;
      for (let j = 0; j < i; j++) {
        const part = weights.slice(j, i), s = sum(part), rh = (H * s) / total;
        const cost = part.reduce((c, v) => Math.max(c, Math.abs(Math.log((W * v) / s / rh / want))), best[j]);
        if (cost < best[i]) { best[i] = cost; from[i] = j; }
      }
    }
    const rows: [number, number][] = [];
    for (let i = N; i > 0; i = from[i]) rows.unshift([from[i], i]);
    return { cost: best[N], rows };
  };
  const across = solve(w, h, ratio), down = solve(h, w, 1 / ratio);
  const out: Rect[] = [];
  if (across.cost <= down.cost) {
    let Y = y;
    for (const [j, i] of across.rows) {
      const s = sum(weights.slice(j, i)), rh = (h * s) / total;
      let X = x;
      for (let k = j; k < i; k++) { const cw = (w * weights[k]) / s; out[k] = [X, Y, cw, rh]; X += cw; }
      Y += rh;
    }
  } else {
    let X = x;
    for (const [j, i] of down.rows) {
      const s = sum(weights.slice(j, i)), cw = (w * s) / total;
      let Y = y;
      for (let k = j; k < i; k++) { const ch = (h * weights[k]) / s; out[k] = [X, Y, cw, ch]; Y += ch; }
      X += cw;
    }
  }
  return out;
}
