"use client";
import { useCallback } from "react";
import { api, dayOf, longDate, shortDate, timeLeft } from "@/lib/client";
import { isOverdue } from "@/lib/rules";
import type { ProfessorView } from "@/lib/types";
import { Graph } from "./Graph";
import { Diff, Hours, Loading, Mark, Problem, Proof, STATUS, totalHours } from "./ui";
import { usePolling } from "./usePolling";

export function Professor({ token }: { token: string }) {
  const load = useCallback(() => api<ProfessorView>(`/api/view/${token}`), [token]);
  const { data: p, failure } = usePolling(load);
  if (!p) return failure ? <Problem title="We couldn't open this link">{failure.message}</Problem> : <Loading />;
  const nameOf = (id: string | null) => p.members.find((m) => m.id === id)?.name ?? "someone";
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
          <section className="stack" aria-label="Activity"><Graph members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} fill /></section>
          <section className="stack-lg">
            <div className="stack" style={{ gap: 6 }}>
              <h2>Who did what</h2>
              <p className="muted prose">Hours are estimates agreed before the work started. Each task is confirmed by a teammate, not by its owner.</p>
            </div>
            <div>
              {p.members.map((m) => {
                const mine = p.tasks.filter((t) => t.owner_id === m.id).sort((a, b) => a.due_date.localeCompare(b.due_date));
                return (
                  <div className="owner" key={m.id}>
                    <div className="owner-head"><h3>{m.name}</h3><Hours tasks={mine} /><Diff tasks={mine} /></div>
                    <ul className="list">
                      {mine.map((t) => (
                        <li key={t.id} className="task">
                          <Mark status={t.status} late={isOverdue(t)} />
                          <div className="task-main"><span className="task-title">{t.title}</span>{t.description && <span className="small muted">{t.description}</span>}</div>
                          <div className="task-side"><span className={isOverdue(t) ? "minus" : undefined}>{isOverdue(t) ? "Overdue since" : "Due"} {shortDate(t.due_date)}</span><span>{totalHours([t])}</span></div>
                          <div className="task-more" style={{ marginTop: 0 }}>{t.proof_value ? <Proof task={t} nameOf={nameOf} /> : <span className="small muted">{STATUS[t.status]}</span>}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>
        </>
      )}
    </>
  );
}
