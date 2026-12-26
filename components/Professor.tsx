"use client";
import { useCallback, useState } from "react";
import { api, dayOf, longDate, shortDate, timeLeft } from "@/lib/client";
import type { ProfessorView } from "@/lib/types";
import { Contribution } from "./Contribution";
import { Graph } from "./Graph";
import { History } from "./History";
import { Loading, Problem, Sheet } from "./ui";
import { usePolling } from "./usePolling";
import { TaskCard } from "./Views";

/** Two answers on one page: who did what, and when it happened. Every task opens from either. */
export function Professor({ token }: { token: string }) {
  const load = useCallback(() => api<ProfessorView>(`/api/view/${token}`), [token]);
  const { data: p, failure } = usePolling(load);
  const [open, setOpen] = useState<string | null>(null);
  if (!p) return failure ? <Problem title="We couldn't open this link">{failure.message}</Problem> : <Loading />;
  const task = p.tasks.find((t) => t.id === open);
  return (
    <>
      <div className="stack">
        <h1>{p.name}</h1>
        <p className="facts">
          <span>Due {longDate(p.deadline)}</span><span>{timeLeft(p.deadline)}</span>
          {p.locked_at && <span>{p.tasks.filter((t) => t.status === "done").length} of {p.tasks.length} tasks confirmed</span>}
        </p>
        {p.is_sample && <p className="small muted">Sample project. The people and work here are made up.</p>}
      </div>
      {!p.locked_at ? <p className="note prose">The group is still agreeing on a plan. Tasks appear here once every member has accepted it.</p> : (
        <>
          <section className="stack-lg">
            <h2>Who did what</h2>
            <Contribution members={p.members} tasks={p.tasks} pick={setOpen} />
          </section>
          <section className="stack-lg">
            <div className="stack" style={{ gap: 6 }}><h2>History</h2><p className="muted">Everyone agreed to the plan on {shortDate(dayOf(p.locked_at))}.</p></div>
            <Graph members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} fill />
            <History members={p.members} events={p.events} tasks={p.tasks} pick={setOpen} first={6} />
          </section>
          {task && <Sheet label={task.title} close={() => setOpen(null)}><TaskCard task={task} tasks={p.tasks} members={p.members} /></Sheet>}
        </>
      )}
    </>
  );
}
