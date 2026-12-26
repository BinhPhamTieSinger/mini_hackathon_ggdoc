"use client";
import { useCallback } from "react";
import { api, dayOf, longDate, shortDate, timeLeft } from "@/lib/client";
import { ordered } from "@/lib/layout";
import { isOn, isOverdue, namer, sharesOf } from "@/lib/rules";
import type { ProfessorView } from "@/lib/types";
import { Diff, Hours, Loading, Mark, Problem, Proof, SharedBy, stateText, totalHours } from "./ui";
import { usePolling } from "./usePolling";
import { Views } from "./Views";

export function Professor({ token }: { token: string }) {
  const load = useCallback(() => api<ProfessorView>(`/api/view/${token}`), [token]);
  const { data: p, failure } = usePolling(load);
  if (!p) return failure ? <Problem title="We couldn't open this link">{failure.message}</Problem> : <Loading />;
  const nameOf = namer(p.members);
  const done = p.tasks.filter((t) => t.status === "done").length;
  return (
    <>
      <div className="stack">
        <h1>{p.name}</h1>
        <p className="facts">
          <span>Due {longDate(p.deadline)}</span><span>{timeLeft(p.deadline)}</span>
          {p.locked_at && <><span>Everyone agreed on {shortDate(dayOf(p.locked_at))}</span><span>{done} of {p.tasks.length} tasks confirmed</span></>}
        </p>
        {p.is_sample && <p className="small muted">Sample project. The people and work here are made up.</p>}
      </div>
      {!p.locked_at ? <p className="note prose">The group is still agreeing on a plan. Tasks appear here once every member has accepted it.</p> : (
        <>
          <section className="stack-lg">
            <div className="stack" style={{ gap: 6 }}>
              <h2>Who did what</h2>
              <p className="muted prose">Hours are estimates agreed before the work started. A teammate or AI checks each task and rates its proof, never the person who did it.</p>
            </div>
            <Views
              name={p.name} members={p.members} tasks={p.tasks} events={p.events} created_at={p.created_at} deadline={p.deadline}
              tabs={["activity", "map", "timeline", "history", "list"]}
              list={<div>
                {p.members.map((m) => {
                  const mine = p.tasks.filter((t) => isOn(t, m.id));
                  const share = sharesOf(p.tasks, m.id);
                  return (
                    <div className="owner" key={m.id}>
                      <div className="owner-head"><h3>{m.name}</h3><Hours tasks={share} /><Diff tasks={share} /></div>
                      <ul className="list">
                        {ordered(mine).map(({ task: t, depth }) => (
                          <li key={t.id} className={`task${depth ? " sub" : ""}`}>
                            <Mark task={t} />
                            <div className="task-main"><span className="task-title">{t.title}</span>{t.description && <span className="small muted">{t.description}</span>}<SharedBy task={t} nameOf={nameOf} /></div>
                            <div className="task-side"><span className={isOverdue(t) ? "minus" : undefined}>{isOverdue(t) ? "Overdue since" : "Due"} {shortDate(t.due_date)}</span><span>{totalHours([t])}</span></div>
                            <div className="task-more">{t.proof_value ? <Proof task={t} nameOf={nameOf} /> : <span className="small muted">{stateText(t)}</span>}</div>
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })}
              </div>}
            />
          </section>
        </>
      )}
    </>
  );
}
