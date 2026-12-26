"use client";
import { useId, useState } from "react";
import { hoursText } from "@/lib/client";
import { isOn, isOverdue } from "@/lib/rules";
import type { Task } from "@/lib/types";
import type { Ctx } from "./ctx";
import { type Draft, giverOf, HoursSplit, OfferForm } from "./OfferForm";
import { Asked, type Done, TaskHead } from "./TaskActions";
import css from "./work.module.css";

/** Asks someone to take a task over or to share it. The drawing next to it shows whose hours change. */
export function HandOver({ onDone, ...ctx }: Ctx & { onDone: (d: Done) => void }) {
  const { p, act, nameOf, colorOf } = ctx;
  const field = useId();
  const [chosen, setChosen] = useState("");
  const [typed, setTyped] = useState<{ id: string; draft: Draft } | null>(null);
  const free = p.tasks.filter((t) => t.owner_id && !t.pending && !t.offer);
  const mine = free.filter((t) => isOn(t, p.me.id) && t.status === "todo").sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || a.due_date.localeCompare(b.due_date));
  // The leader can also move other people's work, even after proof was added.
  const others = p.me.is_leader ? free.filter((t) => !mine.includes(t)) : [];
  const all = [...mine, ...others];
  const task = all.find((t) => t.id === chosen) ?? all[0];
  // Stays on this task, even if a change elsewhere would put another one first.
  if (task && task.id !== chosen) setChosen(task.id);
  const draft = typed && typed.id === task?.id ? typed.draft : null;
  const asked = p.tasks.filter((t) => t.offer && t.offer.to !== p.me.id && (p.me.is_leader || isOn(t, p.me.id)));
  const plan: Draft | null = task ? (draft ?? { kind: "move", from: giverOf(p, task), to: "", due_date: null }) : null;
  const option = (t: Task) => <option key={t.id} value={t.id}>{t.title}, {nameOf(t.owner_id)}, {hoursText(t.estimated_hours)}</option>;
  return (
    <div className="stack" style={{ gap: 40 }}>
      {task && plan ? (
        <div className={css.page}>
          <section className="card stack" style={{ gap: 20 }} aria-label="Request">
            {all.length > 1 && (
              <div className="field"><label htmlFor={field}>Which task?</label>
                <select className="input" id={field} value={task.id} onChange={(e) => { setChosen(e.target.value); }}>
                  {others.length ? <>{mine.length > 0 && <optgroup label="Your tasks">{mine.map(option)}</optgroup>}<optgroup label="Other tasks">{others.map(option)}</optgroup></> : mine.map(option)}
                </select></div>
            )}
            <TaskHead task={task} colorOf={colorOf} nameOf={nameOf} />
            <OfferForm key={task.id} {...ctx} task={task} onDraft={(d) => setTyped({ id: task.id, draft: d })} onSent={(to) => onDone({ kind: "asked", id: task.id, to })} close={() => ctx.go("tick", "work")} />
          </section>
          <section className="stack">
            <h2>{plan.kind === "join" ? "How the hours split" : "Who takes the hours"}</h2>
            <HoursSplit p={p} nameOf={nameOf} colorOf={colorOf} task={task} draft={plan} />
          </section>
        </div>
      ) : (
        <section className="stack" style={{ gap: 6 }}><h2>Nothing to hand over</h2><p className="muted prose">You have no open tasks to pass on right now. Once a task has proof, only the leader can move it.</p></section>
      )}
      {asked.length > 0 && (
        <section className="stack">
          <h2>Waiting for an answer</h2>
          {asked.map((t) => <div key={t.id} className="card stack"><TaskHead task={t} colorOf={colorOf} nameOf={nameOf} /><Asked task={t} act={act} nameOf={nameOf} canCancel /></div>)}
        </section>
      )}
    </div>
  );
}
