"use client";
import { type CSSProperties, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon, Quality, TaskMark } from "@/components/kit";
import { hoursText, shortDate } from "@/lib/client";
import { type Person, kindOf, look, mapLayout } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { flagsOf, isTardy, sharesOf, team, thinness } from "@/lib/rules";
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
          {edges.map((e) => <path key={e.key} data-person={colorOf(e.person)} className={`${css.edge} ${e.look.split(" ").map((x) => css[x] ?? "").join(" ")}`} d={e.d} />)}
        </svg>
        <ul>
          {nodes.map((n) => {
            const box: CSSProperties = { left: n.x, top: n.y, width: n.w, height: n.h };
            if (n.person) return (
              <li key={n.key} className={`${css.person}${off.includes(n.person.id) ? ` ${css.off}` : ""}`} style={box} data-person={n.person.id ? colorOf(n.person.id) : 0}>
                <b>{n.person.name}</b>{tasks.length > 0 && <small className="num">{hoursOf(n.person.id)}</small>}
              </li>
            );
            if (!n.row) return <li key={n.key} className={css.root} style={box}><span>{name}</span></li>;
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
              <li key={n.key} className={css.spot} style={box}>
                {onPick ? <button type="button" {...look} aria-pressed={selected === t.id} onClick={(e) => onPick(t.id, e.currentTarget)}>{inside}</button> : <div {...look}>{inside}</div>}
              </li>
            );
          })}
        </ul>
      </>}
    </div>
  );
}
