"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { clock, dayOf, shortDate } from "@/lib/client";
import type { Person } from "@/lib/layout";
import type { HistoryEvent, ProfessorTask } from "@/lib/types";
import type { PickTask } from "./FloorPlan";
import { QUALITY, Quality, usePhone } from "@/components/kit";
import { colorIn } from "@/lib/people";
import { line, ring, wash } from "@/lib/sketch";
import css from "./historyTree.module.css";

function say(e: HistoryEvent, nameOf: (id?: string | null) => string): [string, string] {
  const who = e.by_name === "Everyone" && e.by ? nameOf(e.by) : e.by_name;
  const task = e.title ?? "a task";
  const n = e.count ?? 1;
  switch (e.type) {
    case "created": return ["Project created", who];
    case "joined": return [`${who} joined`, ""];
    case "removed": return [`${task} was removed from the group`, who];
    case "listed": return [`${n} tasks listed with AI`, who];
    case "divided": return ["Work divided with AI", who];
    case "edited": return [n > 1 ? `Plan edited ${n} times` : "Plan edited", who];
    case "accepted": return [`${who} accepted the plan`, ""];
    case "locked": return ["Everyone agreed. Plan locked", ""];
    case "added": return [`New task: ${task}`, `${who}, for ${nameOf(e.owner_id)}`];
    case "agreed": return [`Agreed to: ${task}`, who];
    case "declined": return [`Declined: ${task}`, who];
    case "deleted": return [`Deleted: ${task}${e.count ? ` and ${e.count} subtask${e.count > 1 ? "s" : ""}` : ""}`, who];
    case "offered": return [`${e.other} was asked to ${e.kind === "join" ? "share" : "take over"}: ${task}`, who];
    case "refused": return [`Said no to ${e.kind === "join" ? "sharing" : "taking over"}: ${task}`, who];
    case "moved": return [`${who} took over: ${task}`, `From ${e.other}`];
    case "shared": return [`${who} joined: ${task}`, `With ${e.other}`];
    case "proof": return [task, `Proof added ${e.late ? "late " : ""}by ${who}`];
    case "leader": return [e.title ? `${who} replaced ${e.title} as leader` : `${who} is the new leader`, `Voted for by ${e.other}`];
    case "deadline": return [`Deadline changed to ${shortDate(task)}`, who];
    case "replaced": return [task, `Proof replaced by ${who}`];
    case "replied": return [`${who} replied about: ${task}`, ""];
    case "returned": return [task, `Sent back by ${who}`];
    case "checked": return [task, `First check by ${who}`];
    case "split": return [`Split into ${n} subtasks: ${task}`, who];
    case "confirmed": return [task, `Confirmed by ${who}`];
  }
}

/** Git-style tree. The left line is the group, and each person's work branches off and merges back once it's confirmed. */
export function HistoryTree({ members, events, tasks, onPick, first = 12 }: { members: Person[]; events: HistoryEvent[]; tasks: ProfessorTask[]; onPick?: PickTask; first?: number }) {
  const [all, setAll] = useState(false);
  const newest = [...events].reverse();
  const shown = all || newest.length <= first + 2 ? newest : newest.slice(0, first);
  const known = new Set(tasks.map((t) => t.id));
  const nameOf = (id?: string | null) => members.find((m) => m.id === id)?.name ?? "someone";
  const phone = usePhone();
  const color = colorIn(members);
  const start = phone ? 30 : 40;
  const step = Math.min(phone ? 17 : 29, (phone ? 94 : 260) / Math.max(1, members.length - 1));
  const lane = (id?: string | null) => {
    const index = members.findIndex(m => m.id === id);
    return index < 0 ? 10 : start + index * step;
  };
  const width = Math.ceil(start + Math.max(0, members.length - 1) * step + (phone ? 22 : 38));
  const list = useRef<HTMLOListElement>(null);
  const [centers, setCenters] = useState<number[]>([]);
  // Wrapping names and titles change the distance between branch points.
  useLayoutEffect(() => {
    const rows = Array.from(list.current!.children) as HTMLElement[];
    const measure = () => setCenters(rows.map(row => row.offsetTop + row.offsetHeight / 2));
    const observer = new ResizeObserver(measure);
    rows.forEach(row => observer.observe(row));
    measure();
    return () => observer.disconnect();
  }, [shown.length]);
  const y = (i: number) => centers[i] ?? 52 + i * 52;
  const end = y(shown.length - 1) + 26;
  const branch = (e: HistoryEvent) => ["proof", "replaced", "returned", "checked"].includes(e.type);
  const branches = shown.map((e, i) => {
    if (e.type !== "proof" && e.type !== "replaced") return null;
    const x = lane(e.owner_id);
    let j = i - 1;
    while (j >= 0 && !(shown[j].task_id === e.task_id && ["confirmed", "returned", "replaced", "moved"].includes(shown[j].type))) j--;
    const answer = shown[j]?.type;
    const out = `M10 ${y(i)+26} C8 ${y(i)+14} ${x} ${y(i)+18} ${x} ${y(i)}`;
    if (answer !== "confirmed") {
      const back = answer === "returned";
      return <path key={i} d={out + "V" + (j < 0 ? 26 : y(j))} stroke={back ? "var(--line-red)" : "var(--line-pencil)"} strokeDasharray={back ? undefined : "6 5"} strokeWidth="1.4" />;
    }
    const d = out + `V${y(j)+26} C${x} ${y(j)+13} 10 ${y(j)+18} 10 ${y(j)}`;
    return <g key={i} data-person={color(e.owner_id)}>
      <path d={d} stroke="var(--person)" strokeWidth="5" />
      <path d={d} stroke="var(--person-deep)" />
    </g>;
  });

  return <div>
    <div className={css.tree} style={{ paddingLeft: width }}>
      <svg aria-hidden="true" width={width} height={end} fill="none">
        {members.map((m, i) => {
          const x = lane(m.id);
          const w = Math.min(step - 1, 25);
          return <g key={m.id} data-person={color(m.id)}>
            <title>{m.name}</title>
            <path d={line(x, 26, x, end, { seed: i, over: 0, wobble: .45, bow: 0 })} stroke="var(--person-pale)" strokeWidth={Math.min(5, step / 2)} />
            <path d={wash(x-w/2, 1, w, 18, { seed: i, spill: .5 }).base} fill="var(--person)" />
            <text x={x} y="15" textAnchor="middle" fontSize={Math.min(13, step)} fill="var(--text)">{[...m.name][0]?.toUpperCase()}</text>
          </g>;
        })}
        {!!shown.length && <path d={line(10, y(0), 10, shown.length < newest.length ? end : y(shown.length-1), { over: 0, bow: 0 })} stroke="var(--line-ink)" strokeWidth="2" />}
        {branches}
        {shown.map((e, i) => {
          const x = branch(e) ? lane(e.owner_id) : 10;
          const pending = e.type === "added";
          const fill = e.type === "returned" ? "var(--line-red)" : pending ? "var(--trace)" : branch(e) ? "var(--paper)" : e.type === "confirmed" ? "var(--person)" : "var(--line-ink)";
          return <g key={i} data-person={color(e.owner_id)}>
            <path d={ring(x, y(i), Math.min(x === 10 ? 7 : step*.43, branch(e) || pending ? 6 : e.type === "confirmed" || e.type === "locked" ? 7 : 3.3), i+1)}
              fill={fill} stroke={branch(e) ? "var(--person-deep)" : "var(--line-ink)"} strokeWidth="1.4" strokeDasharray={pending ? "2 3" : undefined} />
            {e.late && <path d={`M${x} ${y(i)-6}h6v6Z`} fill="var(--line-red)" />}
          </g>;
        })}
      </svg>
      <ol ref={list}>
        {shown.map((e, i) => {
          const [title, detail] = say(e, nameOf);
          const date = shortDate(dayOf(e.at));
          const id = e.task_id;
          return <li key={i}>
            <div>
              {id && known.has(id) && onPick
                ? <button type="button" onClick={ev => onPick(id, ev.currentTarget)}>{title}</button>
                : <b>{title}</b>}
              <div className="small muted">
                <span className={e.type === "returned" || e.late ? "red" : undefined}>{detail}{e.late && e.type !== "proof" && ", handed in late"}</span>
                <span className={css.compact}>{detail && ", "}{date}</span>
              </div>
            </div>
            <span className={css.quality}>{e.quality && <><Quality value={e.quality} /><span>{QUALITY[e.quality]} proof</span></>}</span>
            <time className="small muted" dateTime={e.at}>{date}, {clock(e.at)}</time>
          </li>;
        })}
      </ol>
    </div>
    {shown.length < newest.length && <button type="button" className="btn" style={{ marginTop: 24 }} onClick={() => setAll(true)}>Show all {newest.length}</button>}
  </div>;
}
