import { isOverdue, isTardy } from "./rules.ts";
import type { ProfessorTask } from "./types.ts";

export type Kind = "done" | "late" | "submitted" | "todo" | "new";
/** One word decides how a task looks everywhere: green, red, solid with a dot, dotted, or faint dotted. */
export const kindOf = (t: ProfessorTask): Kind => (t.pending ? "new" : isOverdue(t) ? "late" : t.status);

/** The classes that colour a task. Late work keeps its shape and turns yellow. */
export const look = (t: ProfessorTask) => `${kindOf(t)}${t.status !== "todo" && isTardy(t) ? " tardy" : ""}`;

export type Row = { task: ProfessorTask; depth: 0 | 1 };

/** Earliest first, with each subtask under its main task. If someone else owns the main task, the subtask stands alone here. */
export function ordered(tasks: ProfessorTask[]): Row[] {
  const byDate = [...tasks].sort((a, b) => a.due_date.localeCompare(b.due_date) || a.start_date.localeCompare(b.start_date));
  const here = new Set(tasks.map((t) => t.id));
  const isTop = (t: ProfessorTask) => !t.parent_id || !here.has(t.parent_id);
  return byDate.filter(isTop).flatMap((task) => [
    { task, depth: 0 as const },
    ...byDate.filter((t) => t.parent_id === task.id).map((t) => ({ task: t, depth: 1 as const })),
  ]);
}

export type Person = { id: string; name: string };
export const NOBODY: Person = { id: "", name: "No owner yet" };

/** Everyone, plus a group for tasks nobody owns. */
export function groups(members: Person[], tasks: ProfessorTask[]): { person: Person; rows: Row[] }[] {
  const list = members.map((person) => ({ person, rows: ordered(tasks.filter((t) => t.owner_id === person.id)) }));
  const loose = tasks.filter((t) => !members.some((m) => m.id === t.owner_id));
  return loose.length ? [...list, { person: NOBODY, rows: ordered(loose) }] : list;
}

type Box = { x: number; y: number; w: number; h: number };
export type MapNode = Box & { key: string; person?: Person; row?: Row; side: -1 | 1 };
export type MapEdge = { key: string; d: string; look: string };

const PITCH = 64;
const TASK = 56;

/** Two-sided mind map when there's room, one indented tree when there isn't. */
export function mapLayout(members: Person[], tasks: ProfessorTask[], width: number): { nodes: MapNode[]; edges: MapEdge[]; height: number } {
  const all = groups(members, tasks);
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  const elbow = (x: number, y1: number, x2: number, y2: number) => `M${x} ${y1}V${y2 - 8}Q${x} ${y2} ${x + 8} ${y2}H${x2}`;

  if (width < 900) {
    nodes.push({ key: "root", x: 0, y: 0, w: width, h: 48, side: 1 });
    let y = 64;
    for (const { person, rows } of all) {
      nodes.push({ key: `m-${person.id}`, person, x: 20, y, w: width - 20, h: 36, side: 1 });
      edges.push({ key: `m-${person.id}`, d: elbow(8, 48, 20, y + 18), look: "trunk" });
      const top = y + 36;
      y += 44;
      let parentBottom = 0;
      for (const row of rows) {
        const x = row.depth ? 68 : 44;
        nodes.push({ key: row.task.id, row, x, y, w: width - x, h: TASK, side: 1 });
        edges.push({ key: row.task.id, d: elbow(row.depth ? 56 : 32, row.depth ? parentBottom : top, x, y + TASK / 2), look: look(row.task) });
        if (!row.depth) parentBottom = y + TASK;
        y += PITCH - 2;
      }
      y += 12;
    }
    return { nodes, edges, height: y };
  }

  const rootW = 144;
  const personW = 92;
  const gap = 32;
  const taskW = Math.floor((width - rootW) / 2 - personW - gap * 2);
  const rowsOf = (g: (typeof all)[number]) => Math.max(1, g.rows.length);
  const sides: (typeof all)[] = [[], []];
  const load = [0, 0];
  for (const g of all) {
    const i = load[0] <= load[1] ? 0 : 1;
    sides[i].push(g);
    load[i] += rowsOf(g) + 0.4;
  }
  const height = Math.max(...load) * PITCH + 24;
  const midX = width / 2;
  const midY = height / 2;
  nodes.push({ key: "root", x: midX - rootW / 2, y: midY - 42, w: rootW, h: 84, side: 1 });

  sides.forEach((list, i) => {
    const side = i ? 1 : -1;
    const at = (offset: number, w: number) => (side > 0 ? midX + offset : midX - offset - w);
    const edge = (offset: number) => midX + side * offset;
    const curve = (a: number, y1: number, b: number, y2: number) => `M${edge(a)} ${y1}C${edge((a + b) / 2)} ${y1} ${edge((a + b) / 2)} ${y2} ${edge(b)} ${y2}`;
    let y = midY - ((load[i] - 0.4) * PITCH) / 2;
    for (const g of list) {
      const h = rowsOf(g) * PITCH;
      const cy = y + h / 2;
      const p0 = rootW / 2 + gap;
      const t0 = p0 + personW + gap;
      nodes.push({ key: `m-${g.person.id}`, person: g.person, x: at(p0, personW), y: cy - 20, w: personW, h: 40, side });
      edges.push({ key: `m-${g.person.id}`, d: curve(rootW / 2, midY, p0, cy), look: "trunk" });
      let parentY = cy;
      g.rows.forEach((row, n) => {
        const ty = y + n * PITCH + PITCH / 2;
        const inset = row.depth ? 24 : 0;
        nodes.push({ key: row.task.id, row, x: at(t0 + inset, taskW - inset), y: ty - TASK / 2, w: taskW - inset, h: TASK, side });
        const stem = edge(t0 + 10);
        edges.push({
          key: row.task.id, look: look(row.task),
          d: row.depth ? `M${stem} ${parentY + TASK / 2}V${ty - 8}Q${stem} ${ty} ${stem + side * 8} ${ty}H${edge(t0 + inset)}` : curve(p0 + personW, cy, t0, ty),
        });
        if (!row.depth) parentY = ty;
      });
      y += h + 0.4 * PITCH;
    }
  });
  return { nodes, edges, height };
}

export type Tower = { task: ProfessorTask; kind: Kind; x: number; y: number; size: number; tall: number };

/** The same tree laid flat: one street per person, one tower per task, height for hours. */
export function cityLayout(members: Person[], tasks: ProfessorTask[]) {
  const streets = groups(members, tasks).map(({ person, rows }, i) => {
    let x = 0.4;
    const towers = rows.map((row): Tower => {
      const size = row.depth ? 0.72 : 1;
      x += row.depth ? -0.12 : 0.28;
      const t = { task: row.task, kind: kindOf(row.task), x, y: i * 2 + (1 - size) / 2, size, tall: 0.25 + Math.min(row.task.estimated_hours, 8) * 0.55 };
      x += size;
      return t;
    });
    return { person, y: i * 2 + 0.5, end: x, towers };
  });
  return { streets, long: Math.max(4, ...streets.map((s) => s.end)) + 0.4, wide: streets.length * 2 - 1 };
}

/** Turns ground coordinates into screen ones. `turn` is the angle the scene is rotated by. */
export function camera(turn: number, tilt = 0.6) {
  const [c, s, st, ct] = [Math.cos(turn), Math.sin(turn), Math.sin(tilt), Math.cos(tilt)];
  return {
    depth: (x: number, y: number) => x * s + y * c,
    see: (x: number, y: number, z = 0): [number, number] => [x * c - y * s, (x * s + y * c) * st - z * ct],
    /** Which upright faces point at the viewer: +x, -x, +y, -y. */
    faces: { east: s > 1e-6, west: s < -1e-6, south: c > 1e-6, north: c < -1e-6 },
  };
}
