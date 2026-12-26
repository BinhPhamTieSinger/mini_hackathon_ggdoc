"use client";
import { type CSSProperties, type ReactNode, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hoursText, names, shortDate } from "@/lib/client";
import { type Kind, type Person, kindOf, ordered } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { fitText, floorPlan, pieces, wallsOf } from "@/lib/rooms";
import { AI_ID, isTardy, sharesOf, team } from "@/lib/rules";
import { type Point, type Rect, box, hatch, ink, line, poly, ring, rng, seedOf, wash } from "@/lib/sketch";
import type { ProfessorTask } from "@/lib/types";
import { QUALITY, Roll, Tag, stateText } from "../kit";
import css from "./FloorPlan.module.css";

/** Gives the task that was picked and the element it was picked from, so a popover can point at it. */
export type PickTask = (id: string, from: Element) => void;
export type FloorPlanProps = {
  members: Person[]; tasks: ProfessorTask[];
  /** rooms: equal rooms with a note, before there is a plan. proposal: tracing paper. agreed: pale. progress: shows how each task stands. */
  look: "rooms" | "proposal" | "agreed" | "progress";
  size?: "full" | "small";
  /** Handwritten under a task when there is room. */
  reason?: (id: string) => string | null;
  /** Handwritten in a person's room, by member ID. */
  notes?: Record<string, string>;
  /** One more open room with this text, for the next person to join. */
  extraRoom?: string;
  selected?: string | null;
  onPick?: PickTask;
  /** People whose name gets a red circle, because their hours are out of balance. */
  circle?: string[];
};

type Format = { inset: number; head: number; pad: number; top: number; min: [number, number]; door: number; edge: number; wall: number };
const BIG: Format = { inset: 28, head: 46, pad: 12, top: 8, min: [112, 62], door: 32, edge: 3, wall: 4.6 };
const TIGHT: Format = { inset: 12, head: 32, pad: 7, top: 5, min: [78, 46], door: 20, edge: 2, wall: 3 };
/** The open room for the next person. */
const EXTRA = "+";
const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect;

type Room = { id: string; name: string; person: number; hours: number; done: number; groups: ProfessorTask[][] };
const sum = (list: ProfessorTask[]) => list.reduce((a, t) => a + t.estimated_hours, 0);

/** One room per person. The floor area is the hours, and every task is a part of that floor. */
export function FloorPlan({ members, tasks, look, size = "full", reason, notes, extraRoom, selected, onPick, circle = [] }: FloorPlanProps) {
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const measure = useCallback(() => setWidth(Math.round(root.current?.clientWidth ?? 0)), []);
  useMeasure(() => {
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, [measure]);

  const small = size === "small", bare = look === "rooms";
  const big = !small && width >= 640;
  const f = big ? BIG : TIGHT;
  const pencil = look === "rooms" || look === "proposal";
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.name ?? "someone";

  const rooms = useMemo((): Room[] => {
    const colorOf = colorIn(members);
    // Work nobody agreed to yet stands outside the building.
    const inside = bare ? [] : tasks.filter((t) => !t.pending);
    const make = (id: string, name: string, mine: ProfessorTask[]): Room => {
      const groups: ProfessorTask[][] = [];
      for (const r of ordered(mine)) {
        if (r.depth && groups.length) groups.at(-1)!.push(r.task);
        else groups.push([r.task]);
      }
      return { id, name, person: colorOf(id), groups, hours: sum(mine), done: sum(mine.filter((t) => t.status === "done")) };
    };
    const loose = inside.filter((t) => !members.some((m) => m.id === t.owner_id));
    return [
      ...members.map((m) => make(m.id, m.name, sharesOf(inside, m.id))),
      ...(loose.length ? [make("", "No owner yet", loose)] : []),
      ...(extraRoom ? [make(EXTRA, "Next to join", [])] : []),
    ];
  }, [members, tasks, bare, extraRoom]);
  const slips = bare ? [] : tasks.filter((t) => t.pending);

  const tap = !!onPick;
  const plan = useMemo(() => {
    // Printing and hidden tabs can squeeze the page to a few pixels for a moment. Then there is nothing to draw in.
    if (width <= f.inset * 2 || !rooms.length) return null;
    const count = rooms.reduce((a, r) => a + r.groups.flat().length, 0);
    const wide = big || width >= (small || bare ? 340 : 500);
    return floorPlan(rooms.map((r) => ({ weight: bare ? 1 : r.hours, groups: r.groups.map((g) => g.map((t) => t.estimated_hours)) })), {
      width, shape: wide ? "wide" : "tall", inset: f.inset, head: f.head, min: small ? (tap ? [44, 44] : [30, 26]) : f.min,
      base: bare ? 0.63 : small ? (wide ? 0.7 : 1.2) : wide ? Math.min(0.63, 0.3 + count * 0.03) : Math.min(1.79, 0.75 + count * 0.09),
      grow: small && !tap ? 1.6 : 4,
    });
  }, [rooms, width, big, small, bare, tap, f]);

  const label = (t: ProfessorTask, room: Room) => {
    const mates = team(t).filter((id) => id !== room.id).map(nameOf);
    return `${t.title}. ${room.name}, ${hoursText(t.estimated_hours)}${room.id && mates.length ? `, shared with ${names(mates)}` : ""}, due ${shortDate(t.due_date)}. ${pencil ? "Not agreed yet" : stateText(t)}.`;
  };
  const pick = (t: ProfessorTask) => (onPick ? { type: "button" as const, onClick: (e: { currentTarget: Element }) => onPick(t.id, e.currentTarget), "aria-pressed": selected === t.id } : {});

  return (
    <div ref={root} className={`${css.plan}${plan ? "" : ` ${css.wait}`}${pencil ? ` ${css.pencil}` : ""}${big ? "" : ` ${css.tight}`}`} role="group" aria-label={bare ? "Rooms for the group" : "Floor plan of the work, one room per person"}>
      {plan && (
        <div className={css.sheet} style={{ height: plan.height }}>
          <Drawing rooms={rooms} plan={plan} width={width} look={look} f={f} big={big} />
          {rooms.map((r, i) => {
            const spot = plan.rooms[i], [x, y, w, h] = spot.rect;
            const door = w > f.door * 3.2 ? f.door + (big ? 18 : 10) : 0;
            const extra = r.id === EXTRA;
            const note = extra ? extraRoom : notes?.[r.id];
            const shift = extra ? (big ? 14 : 8) : 0;
            const amount = look === "progress" ? `${hoursText(r.done).replace(" h", "")} of ${hoursText(r.hours)}` : hoursText(r.hours);
            return (
              <section key={r.id} aria-label={r.name} style={{ display: "contents" }}>
                <h3 className={css.name} data-room={r.id} style={{ left: x + f.pad + shift, top: y + shift / 2, height: f.head, maxWidth: Math.max(20, w - f.pad * 2 - shift - door) }}>
                  <span className={css.who}>
                    <b>{r.name}</b>
                    {!bare && w > 86 && <span className="num"><Roll>{amount}</Roll></span>}
                    {circle.includes(r.id) && <svg className={css.ring} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Outside the fair range"><path d={ring(50, 50, 47, i + 3)} fill="none" stroke="var(--line-red)" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
                  </span>
                </h3>
                {note && <p className={css.note} style={{ left: x + f.pad + shift, top: y + f.head + 4, width: Math.max(10, w - (f.pad + shift) * 2), maxHeight: Math.max(0, Math.floor((h - f.head - 8 - shift) / 22) * 22) }}>{note}</p>}
                {r.groups.length > 0 && (
                  <ul style={{ display: "contents" }}>
                    {r.groups.flatMap((g, a) => g.map((t, b) => (
                      <li key={t.id} style={{ display: "contents" }}>
                        <Cell task={t} rect={spot.cells[a][b]} room={r} progress={look === "progress"} big={big} plain={small} f={f} label={label(t, r)}
                          reason={look === "progress" ? null : reason?.(t.id)} pick={pick(t)} active={!!onPick} />
                      </li>
                    )))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}
      {plan && slips.length > 0 && (
        <ul className={css.slips} style={{ marginInline: f.inset }}>
          {slips.map((t) => {
            const Box = onPick ? "button" : "div";
            return (
              <li key={t.id}>
                <Box className={css.slip} data-task={t.id} {...pick(t)}>
                  <strong>{t.title}</strong>
                  <span>{t.owner_id ? <Tag person={colorIn(members)(t.owner_id)}>{nameOf(t.owner_id)}</Tag> : "No owner yet"} <small>{hoursText(t.estimated_hours)}, not agreed yet</small></span>
                </Box>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

const Lines = ({ n, className, children }: { n: number; className: string; children: ReactNode }) =>
  n > 0 ? <span className={`${css.lines} ${className}`} style={{ "--n": n } as CSSProperties}>{children}</span> : null;

type CellProps = {
  task: ProfessorTask; rect: Rect; room: Room; progress: boolean; big: boolean; plain: boolean; f: Format;
  label: string; reason?: string | null; pick: object; active: boolean;
};
function Cell({ task: t, rect: [x, y, w, h], room, progress, big, plain, f, label, reason, pick, active }: CellProps) {
  const kind: Kind = progress ? kindOf(t) : "todo";
  const tardy = progress && t.status !== "todo" && isTardy(t);
  const late = kind === "late", done = kind === "done", shaded = done || kind === "submitted";
  const time = `${hoursText(t.estimated_hours).replace(" ", "\u00a0")}${team(t).length > 1 ? " each" : ""}`;
  const proof = t.confirmed_by === AI_ID ? " by AI" : t.quality ? `, ${QUALITY[t.quality].toLowerCase()} proof` : "";
  const status = `${done ? `Confirmed${proof}` : "Waiting for a check"}${tardy ? ", handed in late" : ""}`;
  const due = shortDate(t.due_date);
  const meta = shaded ? (big ? status : tardy ? "Handed in late" : "") : late ? (big ? `Overdue since ${due}` : "Overdue") : big ? `${time}, due ${due}` : "";
  // A narrow plan has one line of text, so the hours follow the title.
  const tail = !big && !progress ? `, ${time}` : "";
  const more = late ? 4 : 0;
  const fit = plain ? { title: 0, meta: 0, reason: 0 } : fitText({ title: t.title + tail, meta, reason: big ? reason : null }, w - (shaded ? 5 : 0), h, { pad: f.pad + more, top: f.top + more, big });
  const Box = active ? "button" : "div";
  return (
    <Box {...pick} className={`${css.cell}${shaded ? ` ${css.shaded}` : ""}${done ? ` ${css.done}` : ""}${late ? ` ${css.late}` : ""}`} aria-label={active ? label : undefined} title={fit.title ? undefined : t.title}
      data-task={t.id} data-in={room.id} data-person={room.person} style={{ left: x, top: y, width: w, height: h }}>
      {!active && <span className="sr">{label}</span>}
      <span className={css.text} aria-hidden="true" style={{ left: f.pad + more, right: f.pad + more, top: f.top + more }}>
        <Lines n={fit.title} className={css.title}>{t.title}{tail && <i>{tail}</i>}</Lines>
        <Lines n={fit.meta} className={css.meta}>{meta}</Lines>
        <Lines n={fit.reason} className={css.reason}>{reason}</Lines>
      </span>
    </Box>
  );
}

function Marker({ rect: [x, y, w, h], seed, fill, big }: { rect: Rect; seed: number; fill: string; big: boolean }) {
  if (w < 1 || h < 1) return null;
  const p = wash(x, y, w, h, { seed, spill: big ? 2.2 : 1.4, band: big ? 16 : 11 });
  return <><path d={p.base} fill={fill} /><path className={css.laps} d={p.laps} fill={fill} /></>;
}

type DrawingProps = { rooms: Room[]; plan: ReturnType<typeof floorPlan>; width: number; look: FloorPlanProps["look"]; f: Format; big: boolean };
/** Everything that is drawn: paper, marker, shading, walls, doors and windows. The words are HTML on top of it. */
function Drawing({ rooms, plan, width: W, look, f, big }: DrawingProps) {
  const clip = useId();
  const H = plan.height, m = f.inset, e = f.edge;
  const pencil = look === "rooms" || look === "proposal", progress = look === "progress";
  const art = useMemo(() => {
    const y0 = m, h0 = H - 2 * m;
    const rects = plan.rooms.map((r) => r.rect);

    const r = rng(77), edge: Point[] = [], j = () => (r() - 0.5) * (big ? 5 : 3);
    const side = (x1: number, y1: number, x2: number, y2: number, n: number) => {
      for (let i = 0; i < n; i++) edge.push([x1 + ((x2 - x1) * i) / n + j(), y1 + ((y2 - y1) * i) / n + j()]);
    };
    side(4, 6, W - 6, 2, 4);
    side(W - 6, 2, W - 2, H - 5, 14);
    side(W - 2, H - 5, 5, H - 2, 4);
    side(5, H - 2, 4, 6, 3);

    const walls = wallsOf(rects);
    // Faint lines the drafter measured with, running past the walls.
    const faint = (a: [number, number, number, number], seed: number) => line(...a, { seed, over: 2, wobble: 0.3 });
    const build = walls.flatMap((a, i) => (a.dir === "v"
      ? [faint([a.at, m * 0.2, a.at, m * 1.4], 900 + i), faint([a.at, H - m * 1.4, a.at, H - m * 0.2], 930 + i)]
      : [faint([m * 0.2, a.at, m * 1.2, a.at], 960 + i), faint([W - m * 1.2, a.at, W - m * 0.2, a.at], 990 + i)])).join(" ");

    const gap = big ? 14 : 8;
    const doors = rects.filter(([, , w]) => w > f.door * 3.2).map(([x, y, w]) => ({ y, a: x + w - f.door - gap, b: x + w - gap }));
    const windows = [{ x: m, a: y0 + h0 * 0.42, b: y0 + h0 * 0.62 }, { x: W - m, a: y0 + h0 * 0.55, b: y0 + h0 * 0.78 }];
    const runs = walls.flatMap((a, i) => {
      const cuts: [number, number][] = a.dir === "h"
        ? doors.filter((d) => Math.abs(d.y - a.at) < 1 && d.a > a.from && d.b < a.to).map((d) => [d.a, d.b])
        : windows.filter((w) => Math.abs(w.x - a.at) < 1).map((w) => [w.a, w.b]);
      return pieces(a.from, a.to, cuts).map(([p, q], k) => ({
        p: (a.dir === "h" ? [p, a.at, q, a.at] : [a.at, p, a.at, q]) as [number, number, number, number],
        end: p === a.from || q === a.to, seed: i * 17 + k * 3 + 5,
      }));
    });
    const over = big ? (pencil ? 9 : 4) : pencil ? 5 : 2.5;
    const strokes = (dx: number, dy: number, more: number, reach: number) =>
      runs.map(({ p: [a, b, c, d], end, seed }) => line(a + dx, b + dy, c + dx, d + dy, { seed: seed + more, over: end ? reach : 0.5 })).join(" ");
    return {
      paper: poly(edge), build,
      walls: pencil ? strokes(0, 0, 0, over) : runs.map(({ p, end, seed }) => ink(...p, { seed, over: end ? over : 0.5, weight: f.wall })).join(" "),
      again: pencil ? strokes(1.6, -1.4, 5, over * 1.5) : "",
      doors: doors.map(({ y, b }) => {
        const d = f.door;
        return `${line(b, y, b, y + d, { seed: Math.round(b), over: 1, wobble: 0.3 })} M ${b} ${y + d} C ${b - d * 0.55} ${y + d} ${b - d} ${y + d * 0.55} ${b - d} ${y + 1}`;
      }).join(" "),
      windows: windows.map(({ x, a, b }, i) => `${[-2.6, 0, 2.6].map((o, q) => line(x + o, a, x + o, b, { seed: 600 + i * 5 + q, over: 0, wobble: 0.2 })).join(" ")} M ${x - 3.4} ${a} L ${x + 3.4} ${a} M ${x - 3.4} ${b} L ${x + 3.4} ${b}`).join(" "),
    };
  }, [plan, W, H, m, f, big, pencil]);

  const stroke = pencil ? "var(--line-pencil)" : "var(--line-ink)";
  return (
    <svg className={css.draw} viewBox={`0 0 ${W} ${H}`} fill="none" strokeLinecap="round" aria-hidden="true">
      {pencil ? <path d={art.paper} fill="var(--trace)" stroke="var(--line-trace)" /> : <rect x={m} y={m} width={W - 2 * m} height={H - 2 * m} fill="var(--paper)" />}
      <path d={art.build} stroke="var(--line-build)" strokeWidth={big ? 1.1 : 0.8} opacity={pencil ? 1 : 0.7} />
      {rooms.map((r, i) => {
        const { rect: [x, y, w, h], cells } = plan.rooms[i];
        const g = big ? 14 : 9;
        return (
          <g key={r.id} data-person={r.person}>
            {r.id === EXTRA
              ? <path d={box(x + g, y + g, w - 2 * g, h - 2 * g, { seed: 71, over: 0, wobble: 0.4 })} stroke="var(--line-field)" strokeWidth="1.1" strokeDasharray="7 6" />
              : <Marker rect={[x + e, y + e, w - 2 * e, f.head - e - 1]} seed={i + 11} fill="var(--person)" big={big} />}
            {r.groups.flatMap((group, a) => group.map((t, b) => {
              const [cx, cy, cw, ch] = cells[a][b], seed = seedOf(t.id) + i, key = `${clip}${i}-${a}-${b}`;
              const kind: Kind = progress ? kindOf(t) : "todo", done = kind === "done";
              const q = big ? 7 : 4;
              return (
                <g key={t.id}>
                  {!pencil && <Marker rect={[cx + e - 1, cy + e - 1, cw - 2 * e + 2, ch - 2 * e + 2]} seed={seed} fill={done ? "var(--person)" : "var(--person-pale)"} big={big} />}
                  {(done || kind === "submitted") && cw > 8 && ch > 8 && <>
                    <clipPath id={key}><rect x={cx + 2} y={cy + 2} width={cw - 4} height={ch - 4} /></clipPath>
                    <path clipPath={`url(#${key})`} d={hatch(cx + 3, cy + 3, cw - 6, ch - 6, { gap: done ? (big ? 7 : 5) : big ? 15 : 10, seed, jitter: 1.2 })} stroke="var(--line-ink)" strokeWidth={done ? 1 : 0.9} opacity={done ? 0.5 : 0.75} />
                  </>}
                  {/* Subtasks are parted from their main task by a lighter line. */}
                  <path d={`${line(cx, cy, cx + cw, cy, { seed, over: 2, wobble: 0.35 })}${cx > x + 1 ? ` ${line(cx, cy, cx, cy + ch, { seed: seed + 1, over: 2, wobble: 0.35 })}` : ""}`}
                    stroke={stroke} strokeWidth={big ? 1.1 : 0.9} strokeDasharray={b > 0 ? "5 5" : undefined} opacity={b > 0 ? 0.6 : 0.88} />
                  {kind === "late" && cw > q * 3 && ch > q * 3 && <path d={box(cx + q, cy + q, cw - 2 * q, ch - 2 * q, { seed, over: big ? 4 : 2, wobble: 0.7 })} stroke="var(--line-red)" strokeWidth={big ? 2.2 : 1.7} />}
                  {progress && t.status !== "todo" && isTardy(t) && <path d={`M ${cx + cw - e - 13} ${cy + e} H ${cx + cw - e} V ${cy + e + 13} Z`} fill="var(--line-red)" />}
                </g>
              );
            }))}
          </g>
        );
      })}
      <path d={art.doors} stroke={stroke} strokeWidth={big ? 1.1 : 0.8} />
      <path d={art.windows} stroke={stroke} strokeWidth="0.9" />
      {pencil
        ? <><path d={art.walls} stroke={stroke} strokeWidth={big ? 2.1 : 1.6} /><path d={art.again} stroke={stroke} strokeWidth={big ? 1.1 : 0.8} opacity=".7" /></>
        : <path d={art.walls} fill={stroke} />}
    </svg>
  );
}
