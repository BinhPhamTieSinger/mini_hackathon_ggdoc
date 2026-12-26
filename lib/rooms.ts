import { cells, type Rect } from "./sketch.ts";

/** One person's room. Each group is a main task followed by its subtasks, given in hours. */
export type RoomIn = { weight: number; groups: number[][] };
export type RoomOut = { rect: Rect; cells: Rect[][] };
export type Shape = "wide" | "tall";
type Options = {
  width: number; shape: Shape; inset: number; head: number;
  /** Height divided by width to start from. The plan gets taller until every task has room. */
  base: number;
  /** Smallest cell that can hold a tap and some text. */
  min: [w: number, h: number];
  /** How many times the starting height it may grow. */
  grow?: number;
};

type Tree = number | ["v" | "h", Tree, Tree];
/** Hand-made floor plans for small groups. "v" splits side by side, "h" one above the other. */
const TREES: Record<Shape, Record<number, Tree>> = {
  wide: { 1: 0, 2: ["v", 0, 1], 3: ["v", 0, ["h", 1, 2]], 4: ["v", 0, ["h", 1, ["v", 2, 3]]], 5: ["v", ["h", 0, 1], ["h", 2, ["v", 3, 4]]] },
  tall: { 1: 0, 2: ["h", 0, 1], 3: ["h", 0, ["v", 1, 2]], 4: ["h", 0, ["v", 1, ["h", 2, 3]]] },
};

function tree(weights: number[], x: number, y: number, w: number, h: number, shape: Shape): Rect[] | null {
  const top = TREES[shape][weights.length];
  if (top === undefined) return null;
  const out: Rect[] = [];
  const sum = (t: Tree): number => (typeof t === "number" ? weights[t] : sum(t[1]) + sum(t[2]));
  const go = (t: Tree, X: number, Y: number, W: number, H: number) => {
    if (typeof t === "number") { out[t] = [X, Y, W, H]; return; }
    const f = sum(t[1]) / (sum(t[1]) + sum(t[2]));
    if (t[0] === "v") { go(t[1], X, Y, W * f, H); go(t[2], X + W * f, Y, W * (1 - f), H); }
    else { go(t[1], X, Y, W, H * f); go(t[2], X, Y + H * f, W, H * (1 - f)); }
  };
  go(top, x, y, w, h);
  return out;
}

const add = (a: number[]) => a.reduce((p, c) => p + c, 0);

/** Lifts very small numbers, so a task of half an hour next to one of 40 can still be seen and tapped. */
const lift = (list: number[], part: number) => {
  const low = (add(list) / (list.length || 1)) * part;
  return list.map((v) => Math.max(v, low));
};

/**
 * Places the rooms and the tasks in them. Area means hours. It tries several floor plans and makes the building taller
 * until the smallest task fits. If one task is tiny next to the others, small cells are drawn too big, so nothing gets lost.
 */
export function floorPlan(rooms: RoomIn[], o: Options): { height: number; rooms: RoomOut[] } {
  const { width, shape, inset, head, min } = o;
  const w = width - inset * 2;
  // Someone without tasks still has a room.
  const weights = lift(rooms.map((r) => r.weight), 0.3).map((v) => v || 1);
  const ratios = shape === "wide" ? [1.5, 2.1] : [1.2, 1.8, 3];
  const inner = shape === "wide" ? [1.6, 2.4, 1.1] : [1.8, 2.8, 1.2];
  const start = Math.max(width * o.base, inset * 2 + head + min[1]);
  let best: { short: number; height: number; rooms: RoomOut[] } | null = null;

  const inside = (r: RoomIn, [x, y, rw, rh]: Rect, part: number) => {
    let pick: { short: number; cells: Rect[][] } = { short: Infinity, cells: [] };
    if (!r.groups.length) return { short: 0, cells: [] as Rect[][] };
    for (const ratio of inner) {
      const main = cells(lift(r.groups.map(add), part), x, y + head, rw, Math.max(1, rh - head), ratio);
      const out = r.groups.map((g, i) => (g.length > 1 ? cells(lift(g, part), ...main[i], ratio * 1.3) : [main[i]]));
      const short = out.flat().reduce((a, c) => a + Math.max(0, 1 - c[2] / min[0]) + Math.max(0, 1 - c[3] / min[1]), 0);
      if (short < pick.short - 1e-6) pick = { short, cells: out };
    }
    return pick;
  };

  const top = start * (o.grow ?? 3.4), need = min[0] * min[1];
  for (const part of [0, 0.45]) {
    // The smallest task as a part of the whole building.
    const low = Math.min(1, ...rooms.flatMap((r, n) => {
      const main = lift(r.groups.map(add), part), room = weights[n] / add(weights);
      return r.groups.flatMap((g, i) => { const list = lift(g, part); return (Math.min(...list) / add(list)) * (main[i] / add(main)) * room; });
    }));
    for (let H = start; H <= top * 1.001; H = H < top * 0.999 ? Math.min(top, H * 1.15) : Infinity) {
      const height = Math.round(H), h = height - inset * 2;
      // The smallest task can't fit at this height, whatever the floor plan. Looking further would only take time.
      if (H < top * 0.999 && low * w * h < need) continue;
      const plans = [tree(weights, inset, inset, w, h, shape), ...ratios.map((r) => cells(weights, inset, inset, w, h, r))];
      for (const plan of plans) {
        if (!plan) continue;
        let short = plan.reduce((a, r) => a + Math.max(0, 1 - r[2] / Math.min(w, head * 2.6)) + Math.max(0, 1 - r[3] / (head + min[1] * 0.8)), 0);
        const done = plan.map((rect, i): RoomOut => {
          const c = inside(rooms[i], rect, part);
          short += c.short;
          return { rect, cells: c.cells };
        });
        if (short < 1e-6) return { height, rooms: done };
        const usable = done.every((r) => r.cells.flat().every((c) => c[2] >= Math.min(56, min[0]) && c[3] >= Math.min(44, min[1])));
        if (usable && (!best || short < best.short - 0.02)) best = { short, height, rooms: done };
      }
    }
  }
  return best ?? stacked(rooms, o);
}

/** For very uneven work, or a lot of it on a narrow screen: rooms on top of each other, with every task at least big enough to read and tap. */
function stacked(rooms: RoomIn[], { width, inset, head, min }: Options): { height: number; rooms: RoomOut[] } {
  const w = width - inset * 2, low = Math.min(min[0], w), tall = Math.min(min[1], 48);
  const across = Math.max(1, Math.floor(w / low));
  const unit = (w * tall * 1.2) / across / (add(rooms.map((r) => r.weight)) / (rooms.flatMap((r) => r.groups.flat()).length || 1) || 1);
  let y = inset;
  const out = rooms.map((r): RoomOut => {
    const top = y, flat = r.groups.flat(), rects: Rect[] = [];
    y += head;
    for (let i = 0; i < flat.length; i += across) {
      const row = flat.slice(i, i + across), sum = add(row), h = Math.min(tall * 4, Math.max(tall, (sum * unit) / w));
      let x = inset;
      for (const v of row) { const cw = low + (w - low * row.length) * (v / sum); rects.push([x, y, cw, h]); x += cw; }
      y += h;
    }
    if (!flat.length) y += tall / 2;
    let at = 0;
    return { rect: [inset, top, w, y - top], cells: r.groups.map((g) => rects.slice(at, (at += g.length))) };
  });
  return { height: Math.round(y + inset), rooms: out };
}

export type Wall = { dir: "h" | "v"; at: number; from: number; to: number };
/** Every wall once, with walls in one line joined. */
export function wallsOf(rects: Rect[]): Wall[] {
  const all: Wall[] = rects.flatMap(([x, y, w, h]): Wall[] => [
    { dir: "h", at: y, from: x, to: x + w }, { dir: "h", at: y + h, from: x, to: x + w },
    { dir: "v", at: x, from: y, to: y + h }, { dir: "v", at: x + w, from: y, to: y + h },
  ]);
  const out: Wall[] = [];
  for (const a of all.sort((p, q) => p.from - q.from)) {
    const same = out.find((b) => b.dir === a.dir && Math.abs(b.at - a.at) < 1 && a.from <= b.to + 1);
    if (same) same.to = Math.max(same.to, a.to);
    else out.push({ ...a });
  }
  return out;
}

/** The parts of a wall left over between openings, which are distances along it. */
export function pieces(from: number, to: number, openings: [number, number][]): [number, number][] {
  const out: [number, number][] = [];
  let s = from;
  for (const [a, b] of [...openings].sort((p, q) => p[0] - q[0])) {
    if (a > s) out.push([s, a]);
    s = Math.max(s, b);
  }
  if (s < to) out.push([s, to]);
  return out;
}

/** How many lines a text takes at this width, counting long words as several lines. An estimate on the safe side. */
export function linesFor(text: string, width: number, char: number): number {
  const room = Math.max(1, Math.floor(width / char));
  let lines = 1, used = 0;
  for (const word of text.split(/\s+/)) {
    const n = [...word].length;
    if (used && used + 1 + n > room) { lines++; used = 0; }
    if (n > room) { lines += Math.ceil(n / room) - 1; used = n % room || room; }
    else used += (used ? 1 : 0) + n;
  }
  return lines;
}

export type Fit = { title: number; meta: number; reason: number };
/** The most lines each text may take in a cell, so together they never pass its edge. 0 means the text is left out. */
export function fitText(t: { title: string; meta?: string; reason?: string | null }, w: number, h: number, o: { pad: number; top: number; big: boolean }): Fit {
  const width = w - o.pad * 2, room = h - o.top * 2;
  const line = o.big ? 22 : 18, small = 18;
  if (width < 34 || room < line) return { title: 0, meta: 0, reason: 0 };
  let meta = t.meta ? Math.min(2, linesFor(t.meta, width, 7.2)) : 0;
  while (meta && room < line + meta * small) meta--;
  const title = Math.min(linesFor(t.title, width, o.big ? 8.3 : 7.3), Math.floor((room - meta * small) / line));
  const left = Math.floor((room - title * line - meta * small) / 22);
  return { title, meta, reason: t.reason && left > 0 ? left : 0 };
}
