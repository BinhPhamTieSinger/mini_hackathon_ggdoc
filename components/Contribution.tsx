import { hoursText } from "@/lib/client";
import type { Person } from "@/lib/layout";
import { contribution } from "@/lib/rules";
import type { ProfessorTask } from "@/lib/types";
import { Quality } from "./ui";

/** Confirmed hours, proof quality and help given, in group order. Deliberately not sorted by who did most. */
export function Contribution({ members, tasks }: { members: Person[]; tasks: ProfessorTask[] }) {
  const rows = contribution(members, tasks);
  const most = Math.max(...rows.map((r) => r.hours), 1);
  return (
    <div className="stack">
      <h3>Contribution</h3>
      <div className="contrib" role="table" aria-label="Contribution">
        <div role="row" className="contrib-row contrib-head"><span role="columnheader">Member</span><span role="columnheader">Confirmed hours</span><span role="columnheader">Tasks</span><span role="columnheader">Proof quality</span><span role="columnheader">Checked for others</span></div>
        {rows.map((r) => (
          <div role="row" className="contrib-row" key={r.id}>
            <span role="cell" className="contrib-name">{r.name}</span>
            <span role="cell" className="contrib-bar"><i style={{ width: `${(r.hours / most) * 100}%` }} /><span>{hoursText(r.hours)} <span className="muted">{Math.round(r.share * 100)}%</span></span></span>
            <span role="cell" data-label="Tasks">{r.done} of {r.total}{r.late > 0 && <span className="small amber" style={{ whiteSpace: "nowrap" }}> {r.late} late</span>}</span>
            <span role="cell" data-label="Proof">{r.quality ? <span className="row" style={{ gap: 8 }}><Quality value={r.quality} />{r.thin > 0 && <span className="small">{r.thin} thin</span>}</span> : <span className="muted">None yet</span>}</span>
            <span role="cell" data-label="Checked">{r.checks}</span>
          </div>
        ))}
      </div>
      <p className="small muted prose">Only confirmed work counts, by a teammate or by AI. The percentage is each person&apos;s part of all confirmed hours, and a shared task is split evenly. Thin means the proof is small for the size of the task, so two teammates had to check it.</p>
    </div>
  );
}
