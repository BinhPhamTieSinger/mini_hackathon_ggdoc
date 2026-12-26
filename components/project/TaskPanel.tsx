"use client";
import { useState } from "react";
import { Icon } from "@/components/kit";
import { ProofBlock, TaskDetails } from "@/components/views/TaskDetails";
import { deleteProblem, splitProblem } from "@/lib/rules";
import { Because } from "./Because";
import type { Ctx } from "./ctx";
import { type Done, TaskActions } from "./TaskActions";
import { DeleteTask, SplitTask, TaskForm } from "./TaskForm";
import css from "./work.module.css";

/** Everything about one task and everything you can do with it, for a Pop. */
export function TaskPanel({ id, close, onDone, ...ctx }: Ctx & { id: string; close: () => void; onDone?: (d: Done) => void }) {
  const { p, nameOf, colorOf } = ctx;
  const [form, setForm] = useState<"edit" | "sub" | "delete" | "split" | null>(null);
  const t = p.tasks.find((x) => x.id === id);
  if (!t) return null;
  const back = () => setForm(null);
  if (form === "edit" || form === "sub") return <TaskForm {...ctx} task={form === "edit" ? t : undefined} parent={form === "sub" ? t : undefined} close={back} />;
  if (form === "split") return <SplitTask {...ctx} task={t} close={back} />;
  if (form === "delete") return <DeleteTask {...ctx} task={t} close={back} />;
  const lead = p.me.is_leader;
  const keep = deleteProblem(p, t);
  const split = !splitProblem(p, p.me, t);
  return (
    <div className={css.panel}>
      <TaskDetails task={t} tasks={p.tasks} members={p.members} />
      {!p.locked_at && t.reason && <p className={css.quote}>{t.reason}</p>}
      {!p.locked_at && <Because task={t} />}
      <ProofBlock task={t} nameOf={nameOf} colorOf={colorOf} />
      {p.locked_at && <TaskActions {...ctx} task={t} panel onDone={onDone} />}
      {(split || lead) && (
        <div className={css.end}>
          {split && <button type="button" className="btn quiet" onClick={() => setForm("split")}>Split into subtasks</button>}
          {lead && !t.parent_id && <button type="button" className="btn quiet" onClick={() => setForm("sub")}><Icon name="plus" />Add a subtask</button>}
          {lead && (!p.locked_at || t.pending) && <button type="button" className="btn quiet" onClick={() => setForm("edit")}>{t.pending && !t.owner_id ? "Choose someone" : "Edit"}</button>}
          {lead && !keep && <button type="button" className="btn quiet" onClick={() => setForm("delete")}>Delete</button>}
        </div>
      )}
      {lead && keep && t.status === "todo" && <p className="small muted">{keep}</p>}
    </div>
  );
}
