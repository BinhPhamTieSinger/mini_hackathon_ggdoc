"use client";
import { useState } from "react";
import { hoursText } from "@/lib/client";
import type { Person } from "@/lib/layout";
import { type Flag, contribution, isOn, namer } from "@/lib/rules";
import type { ProfessorTask } from "@/lib/types";
import type { PickTask } from "./TaskMap";
import { Mark, QUALITY, stateText } from "./ui";

const KINDS: { kind: Flag["kind"]; say: (n: number) => string }[] = [
  { kind: "overdue", say: (n) => `${n} overdue` },
  { kind: "late", say: (n) => `${n} late` },
  { kind: "thin", say: (n) => `${n} thin proof` },
  { kind: "ai", say: (n) => `${n} AI check${n > 1 ? "s" : ""}` },
  { kind: "review", say: (n) => `${n} need${n > 1 ? "" : "s"} review` },
];

/** What each person agreed to, what they finished and what needs a look, in group order. Deliberately not sorted, scored or ranked. */
export function Contribution({ members, tasks, pick }: { members: Person[]; tasks: ProfessorTask[]; pick: PickTask }) {
  const [open, setOpen] = useState<string | null>(null);
  const rows = contribution(members, tasks);
  const most = Math.max(...rows.map((r) => r.agreed), 1);
  const nameOf = namer(members);
  return (
    <div className="stack">
      <ul className="people-rows">
        {rows.map((r) => {
          const chips = [
            ...KINDS.map(({ kind, say }) => ({ key: kind as string, ids: r.flags.filter((f) => f.kind === kind).map((f) => f.id), say })),
            ...[...new Set(r.moved.map((x) => x.to))].map((to) => ({ key: `to-${to}`, ids: r.moved.filter((x) => x.to === to).map((x) => x.id), say: (n: number) => `${n} task${n > 1 ? "s" : ""} moved to ${nameOf(to)}` })),
            { key: "all", ids: tasks.filter((t) => isOn(t, r.id)).map((t) => t.id), say: (n: number) => `${n} task${n > 1 ? "s" : ""}` },
          ].filter((c) => c.ids.length);
          const shown = chips.find((c) => `${r.id} ${c.key}` === open);
          const solid = r.hours - r.flagged;
          return (
            <li key={r.id}>
              <h3>{r.name}</h3>
              <div className="stack" style={{ gap: 10 }}>
                <div className="effort" aria-hidden="true" style={{ width: `${(r.agreed / most) * 100}%` }}>
                  <i style={{ width: `${r.agreed ? (solid / r.agreed) * 100 : 0}%` }} /><i className="doubt" style={{ width: `${r.agreed ? (r.flagged / r.agreed) * 100 : 0}%` }} />
                </div>
                <p className="effort-text"><span><b>{hoursText(r.hours)}</b> confirmed of {hoursText(r.agreed)} agreed</span>{r.flagged > 0 && <span>{hoursText(r.flagged)} flagged</span>}</p>
                {chips.length > 0 && (
                  <div className="row" style={{ gap: 8 }}>
                    {chips.map((c) => <button key={c.key} type="button" className={`flag ${c.key}`} aria-expanded={c === shown} onClick={() => setOpen(c === shown ? null : `${r.id} ${c.key}`)}>{c.say(c.ids.length)}</button>)}
                  </div>
                )}
                {shown && (
                  <ul className="flagged">
                    {shown.ids.map((id) => tasks.find((t) => t.id === id)!).map((t) => (
                      <li key={t.id}><button type="button" onClick={() => pick(t.id)}><Mark task={t} /><span>{t.title}<small className="muted">{stateText(t)}</small></span></button></li>
                    ))}
                  </ul>
                )}
                {shown?.key === "all" && <p className="small muted">{Math.round(r.share * 100)}% of the group&apos;s confirmed hours. {r.quality ? `Proof mostly ${QUALITY[Math.round(r.quality)].toLowerCase()}. ` : ""}Checked {r.checks} for others.</p>}
              </div>
            </li>
          );
        })}
      </ul>
      <div className="legend" aria-hidden="true" style={{ marginTop: 0 }}><span><i className="effort-key" />confirmed</span><span><i className="effort-key doubt" />confirmed, but flagged</span><span><i className="effort-key rest" />agreed, not confirmed</span></div>
      <p className="small muted prose">Agreed hours include tasks that later moved to someone else. Flags point at things worth opening. They aren&apos;t a grade, and AI can be wrong.</p>
    </div>
  );
}
