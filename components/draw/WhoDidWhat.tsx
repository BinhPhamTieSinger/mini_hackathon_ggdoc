"use client";
import { useState } from "react";
import { hoursText } from "@/lib/client";
import type { Person } from "@/lib/layout";
import { type Flag, contribution, flagsOf, isOn, namer, sharesOf } from "@/lib/rules";
import type { ProfessorTask } from "@/lib/types";
import type { PickTask } from "./FloorPlan";
import { HoursBar, QUALITY, Quality, Roll, stateText, Tag, TaskMark } from "@/components/kit";
import { colorIn } from "@/lib/people";
import css from "./whoDidWhat.module.css";

const KINDS: { kind: Flag["kind"]; say: (n: number) => string }[] = [
  { kind: "overdue", say: (n) => `${n} overdue` },
  { kind: "late", say: (n) => `${n} handed in late` },
  { kind: "thin", say: (n) => `${n} thin proof` },
  { kind: "ai", say: (n) => `${n} AI check${n > 1 ? "s" : ""}` },
  { kind: "review", say: (n) => `${n} need${n > 1 ? "" : "s"} review` },
];

/** What each person agreed to, what they finished and what needs a look, in group order. Deliberately not sorted, scored or ranked. */
export function WhoDidWhat({ members, tasks, onPick }: { members: Person[]; tasks: ProfessorTask[]; onPick?: PickTask }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = contribution(members, tasks);
  const most = Math.max(...rows.map((r) => r.agreed), 1);
  const nameOf = namer(members);
  const color = colorIn(members);
  const byId = new Map(tasks.map(t => [t.id, t]));
  return <div className={css.table}>
    <div className={css.head} aria-hidden="true">
      <span>Member</span><span>Confirmed hours</span><span>Tasks</span>
    </div>
    <ul>
      {rows.map(r => {
        const mine = sharesOf(tasks, r.id).filter(t => !t.pending);
        const current = mine.reduce((sum, t) => sum + t.estimated_hours, 0);
        const person = color(r.id);
        const chips = [
          ...KINDS.map(({ kind, say }) => ({ key: kind as string, ids: r.flags.filter((f) => f.kind === kind).map((f) => f.id), say })),
          ...[...new Set(r.moved.map((x) => x.to))].map((to) => ({ key: `to-${to}`, ids: r.moved.filter((x) => x.to === to).map((x) => x.id), say: (n: number) => `${n} task${n > 1 ? "s" : ""} moved to ${nameOf(to)}` })),
          { key: "all", ids: tasks.filter((t) => isOn(t, r.id)).map((t) => t.id), say: (n: number) => `${n} task${n !== 1 ? "s" : ""}` },
        ].filter((c) => c.ids.length || c.key === "all");
        const shown = chips.find((c) => `${r.id} ${c.key}` === open);
        return <li key={r.id} className={css.member}>
          <h3 title={r.name}><Tag person={person} size="hand">{r.name}</Tag></h3>
          <div className={css.hours}>
            <div className={css.bar} data-person={person}>
              {current < r.agreed && <span className={css.moved} style={{ left: current / most * 100 + "%", width: (r.agreed-current) / most * 100 + "%" }} />}
              <HoursBar tasks={mine} person={person} max={most} />
            </div>
            <span>
              <span className="sr">Confirmed hours </span>
              <Roll>{hoursText(r.hours).slice(0, -2)}</Roll> of <Roll>{hoursText(r.agreed)}</Roll>
              {r.flagged > 0 && <small className="muted">{hoursText(r.flagged)} flagged</small>}
            </span>
          </div>
          <div className={css.chips}>
            {chips.map(c => <button type="button" key={c.key} className={`btn quiet small ${c.key === "overdue" || c.key === "late" ? "red" : ""}`}
              aria-expanded={shown === c} onClick={() => setOpen(shown === c ? null : r.id + " " + c.key)}>
              {c.say(c.ids.length)}
            </button>)}
          </div>
          {shown && <div className={css.details}>
            <ul>
              {shown.ids.map(id => {
                const t = byId.get(id)!;
                const flag = flagsOf(t).find(f => f.kind === shown.key);
                const contents = <>
                  <TaskMark task={t} person={color(t.owner_id)} />
                  <span>{t.title}<small className="small muted">{flag?.text ?? stateText(t)}</small></span>
                </>;
                return <li key={id}>{onPick
                  ? <button type="button" onClick={e => onPick(id, e.currentTarget)}>{contents}</button>
                  : <div>{contents}</div>}</li>;
              })}
            </ul>
            {shown.key === "all" && <p className="small muted">
              <Roll>{Math.round(r.share * 100)}</Roll>% of the group’s confirmed hours.{" "}
              {r.quality && <><Quality value={r.quality} /> Proof mostly {QUALITY[Math.round(r.quality)].toLowerCase()}. </>}
              Checked <Roll>{r.checks}</Roll> for others.
            </p>}
          </div>}
        </li>;
      })}
    </ul>
    <p className="small muted">Agreed hours include tasks that later moved to someone else. Flags point at things worth opening. They aren’t a grade, and AI can be wrong.</p>
  </div>;
}

