import { isOn, isOverdue, isTardy } from "./rules.ts";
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

/** Everyone, plus a group for tasks nobody owns. With `shared`, a task is listed under each person on it. */
export function groups(members: Person[], tasks: ProfessorTask[], shared = false): { person: Person; rows: Row[] }[] {
  const list = members.map((person) => ({ person, rows: ordered(tasks.filter((t) => (shared ? isOn(t, person.id) : t.owner_id === person.id))) }));
  const loose = tasks.filter((t) => !members.some((m) => m.id === t.owner_id));
  return loose.length ? [...list, { person: NOBODY, rows: ordered(loose) }] : list;
}

type Box = { x: number; y: number; w: number; h: number };
/** `who` is the person a box or line belongs to. */
export type MapNode = Box & { key: string; person?: Person; row?: Row; side: -1 | 1; who?: string };
export type MapEdge = { key: string; d: string; look: string; who?: string };

/** `two` is the width from which people stand on both sides of the project. */
const FULL = { two: 900, pitch: 64, task: 56, root: [144, 84], person: [104, 52], gap: 32, inset: 24 };
const SMALL: typeof FULL = { two: 440, pitch: 50, task: 44, root: [88, 72], person: [84, 44], gap: 12, inset: 14 };

/** Two-sided mind map when there's room, one indented tree when there isn't. */
export function mapLayout(members: Person[], tasks: ProfessorTask[], width: number, small = false): { nodes: MapNode[]; edges: MapEdge[]; height: number } {
  const { two, pitch: PITCH, task: TASK, root: [rootW, rootH], person: [personW, personH], gap, inset: step } = small ? SMALL : FULL;
  const narrow = width < two;
  // With one column there's no room for lines between people, so a shared task appears under each of them instead.
  const all = groups(members, tasks, narrow);
  const nodes: MapNode[] = [];
  const edges: MapEdge[] = [];
  const elbow = (x: number, y1: number, x2: number, y2: number) => `M${x} ${y1}V${y2 - 8}Q${x} ${y2} ${x + 8} ${y2}H${x2}`;

  if (narrow) {
    nodes.push({ key: "root", x: 0, y: 0, w: width, h: 48, side: 1 });
    let y = 64;
    for (const { person, rows } of all) {
      nodes.push({ key: `m-${person.id}`, person, who: person.id, x: 20, y, w: width - 20, h: 36, side: 1 });
      edges.push({ key: `m-${person.id}`, who: person.id, d: elbow(8, 48, 20, y + 18), look: "trunk" });
      const top = y + 36;
      y += 44;
      let parentBottom = 0;
      for (const row of rows) {
        const x = row.depth ? 68 : 44;
        const key = `${person.id}-${row.task.id}`;
        nodes.push({ key, row, who: person.id, x, y, w: width - x, h: TASK, side: 1 });
        edges.push({ key, who: person.id, d: elbow(row.depth ? 56 : 32, row.depth ? parentBottom : top, x, y + TASK / 2), look: look(row.task) });
        if (!row.depth) parentBottom = y + TASK;
        y += PITCH - 2;
      }
      y += 12;
    }
    return { nodes, edges, height: y };
  }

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
  nodes.push({ key: "root", x: midX - rootW / 2, y: midY - rootH / 2, w: rootW, h: rootH, side: 1 });

  const people = new Map<string, { side: number; y: number }>();
  const spots = new Map<string, { side: number; x: number; y: number }>();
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
      nodes.push({ key: `m-${g.person.id}`, person: g.person, who: g.person.id, x: at(p0, personW), y: cy - personH / 2, w: personW, h: personH, side });
      edges.push({ key: `m-${g.person.id}`, who: g.person.id, d: curve(rootW / 2, midY, p0, cy), look: "trunk" });
      people.set(g.person.id, { side, y: cy });
      let parentY = cy;
      g.rows.forEach((row, n) => {
        const ty = y + n * PITCH + PITCH / 2;
        const inset = row.depth ? step : 0;
        nodes.push({ key: row.task.id, row, who: g.person.id, x: at(t0 + inset, taskW - inset), y: ty - TASK / 2, w: taskW - inset, h: TASK, side });
        spots.set(row.task.id, { side, x: edge(t0 + inset), y: ty });
        const stem = edge(t0 + step * 0.4);
        edges.push({
          key: row.task.id, who: g.person.id, look: look(row.task),
          d: row.depth ? `M${stem} ${parentY + TASK / 2}V${ty - 8}Q${stem} ${ty} ${stem + side * 8} ${ty}H${edge(t0 + inset)}` : curve(p0 + personW, cy, t0, ty),
        });
        if (!row.depth) parentY = ty;
      });
      y += h + 0.4 * PITCH;
    }
  });
  // Everyone who shares a task gets a line to it. It goes around the boxes in between, so it's clear which task it belongs to.
  const around = (y: number, boxes: number[], half: number) => {
    const hit = boxes.find((b) => Math.abs(b - y) < half);
    return hit === undefined ? y : hit + (y > hit ? half : -half);
  };
  const wave = (x1: number, y1: number, x2: number, y2: number) => `C${(x1 + x2) / 2} ${y1} ${(x1 + x2) / 2} ${y2} ${x2} ${y2}`;
  for (const t of tasks) for (const id of t.partner_ids) {
    const [from, to] = [people.get(id), spots.get(t.id)];
    if (!from || !to) continue;
    const near = from.side * (rootW / 2 + gap);
    const far = from.side * (rootW / 2 + gap + personW);
    let d: string;
    if (from.side === to.side) d = `M${midX + far} ${from.y}${wave(midX + far, from.y, to.x, to.y + (from.y > to.y ? 12 : -12))}`;
    else {
      // Leans toward where it comes from when the task sits level with someone's box.
      const pass = around(to.y + Math.sign(from.y - to.y), [...people.values()].filter((x) => x.side === to.side).map((x) => x.y), personH / 2 + 8);
      const [top, bottom] = [midY - rootH / 2 - 16, midY + rootH / 2 + 16];
      const clear = Math.max(from.y, pass) < top || Math.min(from.y, pass) > bottom;
      const mid = (from.y + pass) / 2 > midY ? bottom : top;
      const corner = (from.side * rootW) / 2;
      const cross = clear ? wave(midX + near, from.y, midX - near, pass)
        : `${wave(midX + near, from.y, midX + corner, mid)}L${midX - corner} ${mid}${wave(midX - corner, mid, midX - near, pass)}`;
      d = `M${midX + near} ${from.y}${cross}L${midX - far} ${pass}${wave(midX - far, pass, to.x, to.y + (pass > to.y ? 12 : -12))}`;
    }
    edges.unshift({ key: `${t.id}+${id}`, who: id, look: `${look(t)} shared`, d });
  }
  return { nodes, edges, height };
}

/** The project in the middle and a line to each person, before there are tasks. */
export function peopleLayout(people: Person[], width: number): { nodes: MapNode[]; edges: MapEdge[]; height: number } {
  const [rootW, rootH, h, pitch] = [Math.min(144, width * 0.25), 84, 60, 76];
  const gap = Math.min(56, width * 0.05);
  const w = Math.min(190, (width - rootW) / 2 - gap);
  const left = Math.ceil(people.length / 2), rows = Math.max(left, people.length - left);
  const height = Math.max(rows * pitch, rootH) + 16, midX = width / 2, midY = height / 2;
  const nodes: MapNode[] = [{ key: "root", x: midX - rootW / 2, y: midY - rootH / 2, w: rootW, h: rootH, side: 1 }];
  const edges: MapEdge[] = [];
  people.forEach((person, i) => {
    const side = i % 2 ? 1 : -1;
    const y = midY + (Math.floor(i / 2) - ((side < 0 ? left : people.length - left) - 1) / 2) * pitch;
    const a = midX + (side * rootW) / 2, b = a + side * gap;
    nodes.push({ key: `m-${person.id}`, person, who: person.id, x: side > 0 ? b : b - w, y: y - h / 2, w, h, side });
    edges.push({ key: `m-${person.id}`, who: person.id, d: `M${a} ${midY}C${(a + b) / 2} ${midY} ${(a + b) / 2} ${y} ${b} ${y}`, look: "trunk" });
  });
  return { nodes, edges, height };
}
