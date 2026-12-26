"use client";
import { type CSSProperties, type PointerEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon, Quality, TaskMark } from "@/components/kit";
import { hoursText, shortDate } from "@/lib/client";
import { type MapEdge, type MapNode, type Person, kindOf, mapLayout } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { flagsOf, isTardy, sharesOf, team, thinness } from "@/lib/rules";
import { box, ring, seedOf, wash } from "@/lib/sketch";
import type { ProfessorTask } from "@/lib/types";
import css from "./TaskMap.module.css";

/** Gives the task that was picked and the element it was picked from, so a popover can point at it. */
export type PickTask = (id: string, from: Element) => void;
export type TaskMapProps = {
  /** Project name, in the middle. */
  name: string;
  members: Person[]; tasks: ProfessorTask[];
  onPick?: PickTask;
  selected?: string | null;
  /** Who has said yes to the plan, while the group is still deciding. */
  accepted?: (id: string) => boolean;
  /** People whose hours are out of balance. */
  off?: string[];
  /** Shows buttons to zoom. Pinching on a trackpad works too. */
  zoom?: boolean;
  /** Buttons on the same line as the zoom. */
  tools?: ReactNode;
};

const STEPS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const clamp = (n: number) => Math.min(2, Math.max(0.5, n));

const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect;
const sum = (list: ProfessorTask[]) => list.reduce((a, t) => a + t.estimated_hours, 0);

function lineOf(t: ProfessorTask): string {
  const kind = kindOf(t);
  const h = `${hoursText(t.estimated_hours)}${team(t).length > 1 ? `, shared by ${team(t).length}` : ""}${t.status !== "todo" && isTardy(t) ? ", late" : ""}${flagsOf(t).some((f) => f.kind === "ai") ? ", AI check" : ""}`;
  if (kind === "new") return `${h}, ${t.owner_id ? "not agreed yet" : "needs an owner"}`;
  if (kind === "late") return `${h}, overdue since ${shortDate(t.due_date)}`;
  if (kind === "submitted") return `${h}, ${thinness(t) ? "thin proof, " : ""}needs a check`;
  return kind === "done" ? `${h}, ${thinness(t) ? "thin proof" : "confirmed"}` : `${h}, due ${shortDate(t.due_date)}`;
}

/** The project in the middle, a branch for each person with their hours, and their tasks at the ends. */
export function TaskMap({ name, members, tasks, onPick, selected, accepted, off = [], zoom = false, tools }: TaskMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const [outer, setOuter] = useState(0);
  const [scale, setScale] = useState(1);
  useMeasure(() => {
    const read = () => setOuter(Math.floor(root.current?.offsetWidth ?? 0));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, []);
  // Printing and hidden tabs can squeeze the page to a few pixels for a moment. The map keeps a size it can be drawn at.
  const width = Math.max(280, outer);
  const { nodes, edges, height } = useMemo(() => mapLayout(members, tasks, width), [members, tasks, width]);

  // What's in the middle stays in the middle. The narrow map grows from its top left corner.
  const before = useRef(1);
  useMeasure(() => {
    const el = root.current, k = scale / before.current;
    before.current = scale;
    if (!el || k === 1 || scale <= 1) return;
    const half = width < 820 ? 0 : 0.5;
    el.scrollLeft = (el.scrollLeft + el.clientWidth * half) * k - el.clientWidth * half;
    el.scrollTop = (el.scrollTop + el.clientHeight * half) * k - el.clientHeight * half;
  }, [scale]);
  // React listens to the wheel passively, and then a pinch would zoom the whole page.
  useEffect(() => {
    const el = root.current;
    if (!zoom || !el) return;
    const pinch = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      setScale((s) => clamp(s * Math.exp(-e.deltaY * 0.008)));
    };
    el.addEventListener("wheel", pinch, { passive: false });
    return () => el.removeEventListener("wheel", pinch);
  }, [zoom]);
  const held = useRef<{ x: number; y: number } | null>(null);
  const grab = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse" || e.button || (e.target as Element).closest("button")) return;
    held.current = { x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  }, []);
  const drag = useCallback((e: PointerEvent<HTMLDivElement>) => {
    if (!held.current) return;
    e.currentTarget.scrollBy(held.current.x - e.clientX, held.current.y - e.clientY);
    held.current = { x: e.clientX, y: e.clientY };
  }, []);
  const drop = useCallback(() => { held.current = null; }, []);
  const near = scale > 1.001;
  const smaller = [...STEPS].reverse().find((x) => x < scale - 0.01), bigger = STEPS.find((x) => x > scale + 0.01);

  const colorOf = colorIn(members);
  const agreed = tasks.filter((t) => !t.pending);
  const started = agreed.some((t) => t.status !== "todo");
  const hoursOf = (id: string) => {
    const mine = id ? sharesOf(agreed, id) : agreed.filter((t) => !t.owner_id);
    const all = hoursText(sum(mine));
    return started && id ? `${hoursText(sum(mine.filter((t) => t.status === "done"))).replace(" h", "")} of ${all}` : all;
  };
  const map = (
    <div className={css.map} style={{ width, height, transform: scale === 1 ? undefined : `scale(${scale})` }}>
        <svg width={width} height={height} aria-hidden="true">
          {edges.map((e) => <Branch key={e.key} edge={e} person={colorOf(e.person)} />)}
          {nodes.map((n) => <Outline key={n.key} node={n} person={colorOf(n.person ? n.person.id : n.row?.task.owner_id)} />)}
        </svg>
        <ul>
          {nodes.map((n) => {
            const place: CSSProperties = { left: n.x, top: n.y, width: n.w, height: n.h };
            if (n.person) return (
              <li key={n.key} className={css.person} style={place}>
                <b>{n.person.name}</b>{tasks.length > 0 && <small className="num">{hoursOf(n.person.id)}{accepted?.(n.person.id) && <><Icon name="check" size={13} /><span className="sr">, accepted</span></>}</small>}
                {off.includes(n.person.id) && <svg className={css.off} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Outside the fair range"><path d={ring(50, 50, 47, seedOf(n.key))} fill="none" stroke="var(--line-red)" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
              </li>
            );
            if (!n.row) return <li key={n.key} className={css.root} style={place}><span>{name}</span></li>;
            const t = n.row.task;
            const inside = (
              <>
                <TaskMark task={t} person={colorOf(t.owner_id)} />
                <span className={css.text}><b>{t.title}</b><small>{lineOf(t)}</small></span>
                {t.proof_value && <span className={css.proof}><Icon name={t.proof_type === "link" ? "link" : "file"} size={14} />{t.quality && <Quality value={t.quality} />}<span className="sr">Has proof</span></span>}
              </>
            );
            const look = { className: `${css.task} ${css[kindOf(t)]}`, "data-task": t.id, "data-in": n.owner ?? t.owner_id ?? "", "data-person": colorOf(t.owner_id) };
            return (
              <li key={n.key} className={css.spot} style={place}>
                {onPick ? <button type="button" {...look} aria-pressed={selected === t.id} onClick={(e) => onPick(t.id, e.currentTarget)}>{inside}</button> : <div {...look}>{inside}</div>}
              </li>
            );
          })}
        </ul>
    </div>
  );
  return (
    <div className={css.frame}>
      {(zoom || tools) && (
        <div className={css.tools}>
          {tools}
          {zoom && (
            <div className={css.zoom} role="group" aria-label="Zoom">
              <button type="button" className="btn quiet" aria-label="Zoom out" disabled={!smaller} onClick={() => setScale(smaller!)}><Icon name="minus" /></button>
              <button type="button" className="btn quiet num" aria-label={`${Math.round(scale * 100)}%. Back to normal size`} disabled={scale === 1} onClick={() => setScale(1)}>{Math.round(scale * 100)}%</button>
              <button type="button" className="btn quiet" aria-label="Zoom in" disabled={!bigger} onClick={() => setScale(bigger!)}><Icon name="plus" /></button>
            </div>
          )}
        </div>
      )}
      <div ref={root} className={near ? css.near : undefined} role="group" aria-label="Map of the work, one branch per person" tabIndex={near ? 0 : undefined}
        style={{ height: near ? undefined : height * scale }} onPointerDown={near ? grab : undefined} onPointerMove={near ? drag : undefined} onPointerUp={drop} onPointerCancel={drop}>
        {outer > 0 && (scale === 1 ? map : <div style={near ? { width: width * scale + 16, height: height * scale + 16, padding: 8 } : { width: width * scale, marginInline: "auto" }}>{map}</div>)}
      </div>
    </div>
  );
}

/** Dashed isn't done yet, dotted isn't agreed yet. The same as on the timeline. */
const DASH: Record<string, string | undefined> = { todo: "6 5", new: "1.5 5" };

/** A branch, drawn like the ones in the history: marker with a pen line on top once work is confirmed, pencil until then. */
function Branch({ edge: { d, look }, person }: { edge: MapEdge; person: number }) {
  const [kind, more] = look.split(" ");
  // On a phone everyone hangs from one line, so it belongs to nobody.
  if (more === "stem") return <path className={css.line} d={d} stroke="var(--line-ink)" strokeWidth="2" />;
  if (kind === "trunk" || kind === "done") return (
    <g className={css.line} data-person={person}>
      <path d={d} stroke="var(--person)" strokeWidth={kind === "trunk" ? 7 : 5} />
      <path d={d} stroke="var(--person-deep)" strokeWidth="1.2" />
    </g>
  );
  return <path className={css.line} data-person={person} d={d} stroke={kind === "late" ? "var(--line-red)" : kind === "submitted" ? "var(--person-deep)" : "var(--line-pencil)"} strokeWidth={kind === "late" ? 1.8 : 1.4} strokeDasharray={DASH[kind]} />;
}

/** The box behind a name or a task, drawn by hand with corners that cross. The words are HTML on top of it. */
function Outline({ node: { x, y, w, h, key, person: owner, row }, person }: { node: MapNode; person: number }) {
  const seed = seedOf(key);
  if (owner) {
    const p = wash(x + 2, y + 2, w - 4, h - 4, { seed, spill: 1.6 });
    return (
      <g data-person={person}>
        <rect x={x} y={y} width={w} height={h} fill="var(--paper)" />
        {owner.id && <><path d={p.base} fill="var(--person)" /><path className={css.laps} d={p.laps} fill="var(--person)" /></>}
        <path className={css.line} d={box(x, y, w, h, { seed, over: 3, wobble: 0.5 })} stroke="var(--line-ink)" strokeWidth="1.8" strokeDasharray={owner.id ? undefined : DASH.todo} />
      </g>
    );
  }
  if (!row) return null;
  const kind = kindOf(row.task), late = kind === "late";
  return (
    <g data-person={person}>
      <rect x={x} y={y} width={w} height={h} fill={kind === "new" ? "var(--trace)" : kind === "done" ? "var(--person-pale)" : "var(--paper)"} />
      <path className={css.line} d={box(x, y, w, h, { seed, over: 3, wobble: 0.5 })} stroke={late ? "var(--line-red)" : "var(--line-ink)"} strokeWidth={late ? 2 : 1.4} strokeDasharray={DASH[kind]} />
    </g>
  );
}
