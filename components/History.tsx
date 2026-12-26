"use client";
import { useState } from "react";
import { clock, dayOf, shortDate } from "@/lib/client";
import type { Person } from "@/lib/layout";
import type { HistoryEvent, ProfessorTask } from "@/lib/types";
import type { PickTask } from "./TaskMap";
import { QUALITY, Quality } from "./ui";

const ROW = 60;
const LANE = 20;
const FIRST = 40;
const HEAD = 26;

function say(e: HistoryEvent, nameOf: (id?: string | null) => string): [string, string] {
  const who = e.by_name;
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
export function History({ members, events, tasks, pick, first = 12 }: { members: Person[]; events: HistoryEvent[]; tasks: ProfessorTask[]; pick: PickTask; first?: number }) {
  const [all, setAll] = useState(false);
  const newest = [...events].reverse();
  const shown = all || newest.length <= first + 2 ? newest : newest.slice(0, first);
  const known = new Set(tasks.map((t) => t.id));
  const nameOf = (id?: string | null) => members.find((m) => m.id === id)?.name ?? "someone";
  const lane = (id?: string | null) => { const i = members.findIndex((m) => m.id === id); return i < 0 ? 10 : FIRST + i * LANE; };
  const y = (i: number) => HEAD + i * ROW + ROW / 2;
  const end = HEAD + shown.length * ROW;
  const width = FIRST + (members.length - 1) * LANE + 16;
  const onBranch = (e: HistoryEvent) => e.type === "proof" || e.type === "replaced" || e.type === "returned" || e.type === "checked";

  const branches = shown.flatMap((e, i) => {
    if (e.type !== "proof" && e.type !== "replaced") return [];
    const x = lane(e.owner_id);
    // Newest is on top, so whatever answered this proof sits above it.
    let j = i - 1;
    while (j >= 0 && !(shown[j].task_id === e.task_id && ["confirmed", "returned", "replaced", "moved"].includes(shown[j].type))) j--;
    const out = `M10 ${y(i) + ROW / 2}C10 ${y(i) + 14} ${x} ${y(i) + 18} ${x} ${y(i)}`;
    if (j < 0) return [<path key={i} className="wait" d={`${out}V${HEAD}`} />];
    if (shown[j].type === "replaced" || shown[j].type === "moved") return [<path key={i} className="wait" d={`${out}V${y(j)}`} />];
    if (shown[j].type === "returned") return [<path key={i} className="back" d={`${out}V${y(j)}`} />];
    return [<path key={i} className={`ok${e.late ? " tardy" : ""}`} d={`${out}V${y(j) + ROW / 2}C${x} ${y(j) + 12} 10 ${y(j) + 18} 10 ${y(j)}`} />];
  });

  return (
    <div className="history">
      <div className="history-body">
        <svg width={width} height={end} aria-hidden="true">
          <path className="main" d={`M10 ${y(0)}V${shown.length < newest.length ? end : y(shown.length - 1)}`} />
          {members.map((m) => <path key={m.id} className="lane" d={`M${lane(m.id)} ${HEAD}V${end}`} />)}
          {members.map((m) => <text key={m.id} x={lane(m.id)} y={14} textAnchor="middle">{[...m.name][0].toUpperCase()}</text>)}
          {branches}
          {shown.map((e, i) => (
            <circle key={i} className={`dot ${e.type}${e.late ? " tardy" : ""}`} cx={onBranch(e) ? lane(e.owner_id) : 10} cy={y(i)} r={onBranch(e) || e.type === "confirmed" || e.type === "locked" ? 6 : 4.5} />
          ))}
        </svg>
        <ol style={{ paddingTop: HEAD }}>
          {shown.map((e, i) => {
            const [title, detail] = say(e, nameOf);
            return (
              <li key={i} style={{ height: ROW }}>
                {e.task_id && known.has(e.task_id) ? <button type="button" className="history-title" onClick={() => pick(e.task_id!)}>{title}</button> : <span className="history-title">{title}</span>}
                <span className="small muted history-meta">
                  <span className={e.type === "confirmed" ? "plus" : e.type === "returned" ? "minus" : e.type === "proof" && e.late ? "amber" : undefined}>{detail}</span>
                  <span>{shortDate(dayOf(e.at))}<span className="wide-only">, {clock(e.at)}</span></span>
                  {e.quality && <span className="row" style={{ gap: 6, flexWrap: "nowrap" }}><Quality value={e.quality} /><span className="wide-only">{QUALITY[e.quality]}</span></span>}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {shown.length < newest.length && <button type="button" className="btn" onClick={() => setAll(true)}>Show all {newest.length}</button>}
    </div>
  );
}
