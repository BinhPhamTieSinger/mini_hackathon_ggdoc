"use client";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { hoursText, names, shortDate } from "@/lib/client";
import { type Kind, type MapEdge, type MapNode, type Person, kindOf, mapLayout, peopleLayout } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { flagsOf, isTardy, sharesOf, team, thinness } from "@/lib/rules";
import { box, hatch, ring, seedOf, wash } from "@/lib/sketch";
import type { ProfessorTask } from "@/lib/types";
import { Icon, Quality, Roll, TaskMark, stateText } from "../kit";
import css from "./TaskMap.module.css";

/** Gives the task that was picked and the element it was picked from, so a popover can point at it. */
export type PickTask = (id: string, from: Element) => void;
export type TaskMapProps = {
  /** The project's name, in the middle of the map. */
  name: string; members: Person[]; tasks: ProfessorTask[];
  /** people: a line to each person, before there is a plan. proposal: dashed. agreed: solid. progress: shows how each task stands. */
  look: "people" | "proposal" | "agreed" | "progress";
  size?: "full" | "small";
  /** A line under a person's name, by member ID. Without it, "people" shows confirmed hours. */
  notes?: Record<string, string>;
  /** One more open place with this text, for the next person to join. Only for "people". */
  next?: string;
  selected?: string | null;
  onPick?: PickTask;
  /** People whose name gets a red circle, because their hours are out of balance. */
  circle?: string[];
};

/** The open place for the next person. */
const NEXT = "+";
const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect;
type Shape = Kind | "agreed";

/** What a task still needs, in a few words. */
export function taskLine(t: ProfessorTask, progress = true): string {
  const kind = kindOf(t), many = team(t).length;
  const h = `${hoursText(t.estimated_hours)}${many > 1 ? `, shared by ${many}` : ""}`;
  if (!progress) return `${h}, due ${shortDate(t.due_date)}`;
  const said = `${h}${t.status !== "todo" && isTardy(t) ? ", late" : ""}${flagsOf(t).some((f) => f.kind === "ai") ? ", AI check" : ""}`;
  if (kind === "new") return `${said}, ${t.owner_id ? "waiting for a yes" : "needs an owner"}`;
  if (kind === "late") return `${said}, overdue since ${shortDate(t.due_date)}`;
  const thin = !!thinness(t);
  if (kind === "submitted") return thin ? `${said}, thin proof, needs ${t.checks.length ? "one more check" : "a check"}` : `${said}, proof needs a check`;
  return kind === "done" ? (thin ? `${said}, thin proof` : said) : `${said}, due ${shortDate(t.due_date)}`;
}

/** The project in the middle, a line to each person, and a line from each person to their tasks. */
export function TaskMap({ name, members, tasks, look, size = "full", notes, next, selected, onPick, circle = [] }: TaskMapProps) {
  const root = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const measure = useCallback(() => setWidth(Math.floor(root.current?.clientWidth ?? 0)), []);
  useMeasure(() => {
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(root.current!);
    return () => watch.disconnect();
  }, [measure]);

  const small = size === "small", people = look === "people", progress = look === "progress";
  const map = useMemo(() => {
    // Printing and hidden tabs can squeeze the page to a few pixels for a moment. Then there is nothing to draw in.
    if (width < 200) return null;
    return people ? peopleLayout(next ? [...members, { id: NEXT, name: "Next to join" }] : members, width) : mapLayout(members, tasks, width, small);
  }, [members, tasks, width, small, people, next]);
  const colorOf = useMemo(() => colorIn(members), [members]);

  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.name ?? "No owner yet";
  const shapeOf = (t: ProfessorTask): Shape => (progress || t.pending ? kindOf(t) : look === "agreed" ? "agreed" : "todo");
  const hoursOf = (id: string) => {
    const mine = id ? sharesOf(tasks.filter((t) => !t.pending), id) : tasks.filter((t) => !t.owner_id);
    const sum = (list: ProfessorTask[]) => hoursText(list.reduce((a, t) => a + t.estimated_hours, 0));
    return (progress || people) && id ? `${sum(mine.filter((t) => t.status === "done")).replace(" h", "")} of ${sum(mine)}` : sum(mine);
  };
  const label = (t: ProfessorTask, who: string) => {
    const mates = team(t).filter((id) => id !== who).map(nameOf);
    return `${t.title}. ${nameOf(who)}, ${hoursText(t.estimated_hours)}${mates.length ? `, shared with ${names(mates)}` : ""}, due ${shortDate(t.due_date)}. ${progress || t.pending ? stateText(t) : look === "agreed" ? "Agreed" : "Not agreed yet"}.`;
  };

  return (
    <div ref={root} className={`${css.map}${small || (people && width < 420) ? ` ${css.small}` : ""}`} style={{ height: map?.height ?? 320 }} role="group" aria-label={people ? "Map of the group" : "Map of the project, its people and their tasks"}>
      {map && (
        <>
          <svg className={css.draw} width={width} height={map.height} fill="none" strokeLinecap="round" aria-hidden="true">
            {map.edges.map((e) => <Line key={e.key} edge={e} look={look} person={colorOf(e.who)} open={e.who === NEXT} />)}
            {map.nodes.map((n) => <Frame key={n.key} node={n} shape={n.row && shapeOf(n.row.task)} person={colorOf(n.who)} small={small} />)}
          </svg>
          <ul>
            {map.nodes.map((n) => {
              const at = { left: n.x, top: n.y, width: n.w, height: n.h };
              if (n.person) {
                const { id } = n.person, wide = n.w > 200;
                return (
                  <li key={n.key} className={`${css.person}${people ? ` ${css.loose}` : ""}${wide ? ` ${css.wide}` : ""}`} style={at}>
                    <b>{n.person.name}</b>
                    <span className="num">{people ? (id === NEXT ? next : notes ? notes[id] : <Roll>{hoursOf(id)}</Roll>) : <Roll>{hoursOf(id)}</Roll>}</span>
                    {circle.includes(id) && <svg className={css.ring} viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Outside the fair range"><path d={ring(50, 50, 47, seedOf(id))} fill="none" stroke="var(--line-red)" strokeWidth="2.2" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></svg>}
                  </li>
                );
              }
              if (!n.row) return <li key={n.key} className={css.root} style={at}><span>{name}</span></li>;
              const t = n.row.task, who = n.who ?? "", shape = shapeOf(t);
              const text = (
                <>
                  {progress && !small && <TaskMark task={t} person={colorOf(who)} />}
                  <span className={css.text} aria-hidden={onPick ? undefined : true}><b>{t.title}</b>{(!small || n.w > 200) && <small>{taskLine(t, progress || t.pending)}</small>}</span>
                  {progress && !small && t.proof_value && <span className={css.proof}><Icon name={t.proof_type === "link" ? "link" : "file"} size={16} />{t.quality && <Quality value={t.quality} />}</span>}
                </>
              );
              const own = { className: `${css.task}${shape === "late" ? ` ${css.late}` : ""}`, "data-task": t.id, "data-in": who, title: small ? t.title : undefined };
              return (
                <li key={n.key} className={css.at} style={at}>
                  {onPick
                    ? <button type="button" {...own} aria-label={label(t, who)} aria-pressed={selected === t.id} onClick={(e) => onPick(t.id, e.currentTarget)}>{text}</button>
                    : <div {...own}><span className="sr">{label(t, who)}</span>{text}</div>}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}

/** Dashes say how firm something is: dashed isn't done yet, dotted isn't agreed yet. */
const DASH: Partial<Record<Shape, string>> = { todo: "6 5", new: "1.5 5" };

function Line({ edge: { d, look: state }, look, person, open }: { edge: MapEdge; look: TaskMapProps["look"]; person: number; open: boolean }) {
  const [kind, ...more] = state.split(" ");
  if (kind === "trunk") return <path d={d} stroke="var(--line-ink)" strokeWidth="1.8" strokeDasharray={open ? DASH.todo : undefined} />;
  const shape = look === "progress" || kind === "new" ? (kind as Kind) : look === "agreed" ? "agreed" : "todo";
  return <path d={d} data-person={person} stroke={shape === "late" ? "var(--line-red)" : "var(--person-deep)"} strokeWidth={more.includes("shared") ? 1.5 : 1.8} strokeDasharray={DASH[shape]} />;
}

function Frame({ node: { x, y, w, h, key, person: owner, row }, shape, person, small }: { node: MapNode; shape?: Shape; person: number; small: boolean }) {
  const seed = seedOf(key);
  if (!owner && !row) return <rect x={x} y={y} width={w} height={h} fill="var(--ink)" />;
  if (owner) {
    const open = owner.id === NEXT || !owner.id;
    const p = wash(x + 2, y + 2, w - 4, h - 4, { seed, spill: 1.6 });
    return (
      <g data-person={person}>
        <rect x={x} y={y} width={w} height={h} fill="var(--paper)" />
        {!open && <><path d={p.base} fill="var(--person)" /><path className={css.laps} d={p.laps} fill="var(--person)" /></>}
        <path d={box(x, y, w, h, { seed, over: 3, wobble: 0.5 })} stroke="var(--line-ink)" strokeWidth="1.8" strokeDasharray={open ? DASH.todo : undefined} />
      </g>
    );
  }
  const late = shape === "late", done = shape === "done", waiting = shape === "submitted";
  const tardy = row && (done || waiting) && isTardy(row.task);
  return (
    <g data-person={person}>
      <rect x={x} y={y} width={w} height={h} fill={shape === "new" ? "var(--trace)" : done || waiting || shape === "agreed" ? "var(--person-pale)" : "var(--paper)"} />
      {/* A small box has no room for the mark, so the lines run down its edge. */}
      {small && (done || waiting) && <path d={hatch(x + 1, y + 1, 7, h - 2, { gap: done ? 4 : 9, seed, jitter: 0.4 })} stroke="var(--line-ink)" strokeWidth="1.1" />}
      <path d={box(x, y, w, h, { seed, over: 2, wobble: 0.5 })} stroke={late ? "var(--line-red)" : "var(--person-deep)"} strokeWidth={late ? 2.1 : 1.6} strokeDasharray={shape && DASH[shape]} />
      {tardy && <path d={`M ${x + w - 12} ${y + 1} H ${x + w - 1} V ${y + 12} Z`} fill="var(--line-red)" />}
    </g>
  );
}
