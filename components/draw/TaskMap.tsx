"use client";
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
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
  /** A second text under each task, such as why it went to that person. Makes the boxes taller. */
  reason?: (id: string) => string | null;
  /** People whose hours are out of balance. */
  off?: string[];
};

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
export function TaskMap({ name, members, tasks, onPick, selected, reason, off = [] }: TaskMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useMeasure(() => {
    const read = () => setWidth(Math.floor(root.current?.clientWidth ?? 0));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, []);
  const tall = !!reason && tasks.some((t) => reason(t.id));
  // Printing and hidden tabs can squeeze the page to a few pixels for a moment. The map keeps a size it can be drawn at.
  const { nodes, edges, height } = useMemo(() => mapLayout(members, tasks, Math.max(280, width), tall ? 92 : 56), [members, tasks, width, tall]);
  const colorOf = colorIn(members);
  const agreed = tasks.filter((t) => !t.pending);
  const started = agreed.some((t) => t.status !== "todo");
  const hoursOf = (id: string) => {
    const mine = id ? sharesOf(agreed, id) : agreed.filter((t) => !t.owner_id);
    const all = hoursText(sum(mine));
    return started && id ? `${hoursText(sum(mine.filter((t) => t.status === "done"))).replace(" h", "")} of ${all}` : all;
  };
  return (
    <div className={css.map} ref={root} style={{ height }} role="group" aria-label="Map of the work, one branch per person">
      {width > 0 && <>
        <svg width={Math.max(280, width)} height={height} aria-hidden="true">
          {edges.map((e) => <Branch key={e.key} edge={e} person={colorOf(e.person)} />)}
          {nodes.map((n) => <Outline key={n.key} node={n} person={colorOf(n.person ? n.person.id : n.row?.task.owner_id)} />)}
        </svg>
        <ul>
          {nodes.map((n) => {
            const place: CSSProperties = { left: n.x, top: n.y, width: n.w, height: n.h };
            if (n.person) return (
              <li key={n.key} className={css.person} style={place}>
                <b>{n.person.name}</b>{tasks.length > 0 && <small className="num">{hoursOf(n.person.id)}</small>}
                {off.includes(n.person.id) && <svg className={css.off} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Outside the fair range"><path d={ring(50, 50, 47, seedOf(n.key))} fill="none" stroke="var(--line-red)" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
              </li>
            );
            if (!n.row) return <li key={n.key} className={css.root} style={place}><span>{name}</span></li>;
            const t = n.row.task, why = tall && reason?.(t.id);
            const inside = (
              <>
                <TaskMark task={t} person={colorOf(t.owner_id)} />
                <span className={css.text}><b>{t.title}</b><small>{lineOf(t)}</small>{why && <small className={css.why}>{why}</small>}</span>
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
      </>}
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
