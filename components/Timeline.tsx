"use client";
import type { CSSProperties } from "react";
import { addDays, daysBetween, hoursText, shortDate } from "@/lib/client";
import { type Person, groups, look } from "@/lib/layout";
import { today } from "@/lib/rules";
import type { ProfessorTask } from "@/lib/types";
import type { PickTask } from "./TaskMap";
import { stateText } from "./ui";

/** A Gantt chart: when each task starts and ends, with today marked. */
export function Timeline({ members, tasks, from, to, pick }: { members: Person[]; tasks: ProfessorTask[]; from: string; to: string; pick: PickTask }) {
  const first = tasks.reduce((d, t) => (t.start_date < d ? t.start_date : d), from);
  const last = tasks.reduce((d, t) => (t.due_date > d ? t.due_date : d), to);
  const count = Math.max(7, daysBetween(first, last) + 1);
  const now = today();
  const nowAt = daysBetween(first, now);
  const pct = (n: number) => `${(n / count) * 100}%`;
  const mondays = Array.from({ length: count }, (_, i) => i).filter((i) => new Date(`${addDays(first, i)}T00:00:00Z`).getUTCDay() === 1 && i < count - 2);
  return (
    <div className="gantt" style={{ "--now": pct(nowAt + 0.5) } as CSSProperties}>
      <div className="gantt-row gantt-head" aria-hidden="true">
        <span />
        <div className="gantt-track">
          {mondays.filter((i) => Math.abs(i - nowAt) > count / 12).map((i) => <span key={i} style={{ left: pct(i) }}>{shortDate(addDays(first, i))}</span>)}
          {nowAt >= 0 && nowAt < count && <b style={{ left: pct(nowAt + 0.5) }}>Today</b>}
        </div>
      </div>
      {groups(members, tasks, true).map(({ person, rows }) => (
        <section key={person.id} aria-label={person.name}>
          <h3>{person.name}</h3>
          {rows.map(({ task: t, depth }) => {
            const start = daysBetween(first, t.start_date);
            const days = daysBetween(t.start_date, t.due_date) + 1;
            return (
              <button type="button" key={t.id} className={`gantt-row${depth ? " sub" : ""}`} onClick={() => pick(t.id)}
                aria-label={`${t.title}. ${stateText(t)}. ${shortDate(t.start_date)} to ${shortDate(t.due_date)}, ${hoursText(t.estimated_hours)}`}>
                <span className="gantt-name">{t.title}{t.partner_ids.length > 0 && <span className="muted"> (shared)</span>}</span>
                <span className="gantt-track">
                  {mondays.map((i) => <i key={i} className="tick" style={{ left: pct(i) }} />)}
                  {nowAt >= 0 && nowAt < count && <i className="today" />}
                  <i className={`span ${look(t)}`} style={{ left: pct(start), width: pct(days) }} />
                </span>
              </button>
            );
          })}
          {!rows.length && <p className="small muted">No tasks yet.</p>}
        </section>
      ))}
    </div>
  );
}
