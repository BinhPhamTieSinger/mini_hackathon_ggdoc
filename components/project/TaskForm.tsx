"use client";
import { type FormEvent, useId, useState } from "react";
import { hoursText } from "@/lib/client";
import { plural } from "@/lib/people";
import { balance, deleteProblem, maxPartners, team, today } from "@/lib/rules";
import type { Task } from "@/lib/types";
import { ErrorNote, Icon, Tag, useRun } from "../kit";
import type { Ctx } from "./ctx";
import css from "./TaskForm.module.css";

/** "Saving clears both acceptances." Nothing when nobody has accepted, or after the lock. */
export function clears(p: Ctx["p"], verb: string): string | null {
  const n = p.locked_at ? 0 : p.members.filter((m) => m.accepted).length;
  return n ? `${verb} clears ${n === 1 ? "the one acceptance" : n === 2 ? "both acceptances" : `all ${n} acceptances`}. Everyone reviews the plan again.` : null;
}

/** Used before the lock to change anything, and after it to add work that turned up later. Put it inside a Pop. */
export function TaskForm(ctx: Ctx & { task?: Task; parent?: Task; close: () => void }) {
  const { p, act, task, parent, close, colorOf } = ctx;
  const { run, busy, error } = useRun();
  const id = useId();
  const locked = !!p.locked_at;
  const { hours: has } = balance(p.members, p.tasks);
  const subs = p.tasks.filter((t) => t.parent_id === task?.id).length;
  const mains = p.tasks.filter((t) => !t.parent_id && t.id !== task?.id);
  const [owner, setOwner] = useState(task?.owner_id ?? parent?.owner_id ?? "");
  const [hours, setHours] = useState(String(task?.estimated_hours ?? (parent ? 1 : 2)));
  const [removing, setRemoving] = useState(false);
  const step = (by: number) => setHours(String(Math.min(40, Math.max(0.5, Math.round(((Number(hours) || 0) + by) * 2) / 2))));
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const body = { ...Object.fromEntries(data), partner_ids: data.getAll("partner") };
    void run(async () => { await act({ action: "save_task", task_id: task?.id, ...body }); close(); });
  };
  if (removing && task) return <DeleteTask {...ctx} task={task} close={() => setRemoving(false)} done={close} />;
  const warn = clears(p, "Saving a change");
  return (
    <form className={css.form} onSubmit={save} aria-label={task ? `Edit ${task.title}` : parent ? "New subtask" : "New task"}>
      {parent && <p className="muted">Subtask of {parent.title}</p>}
      <div className="field"><label htmlFor={`${id}t`}>Task name</label><input className="input" id={`${id}t`} name="title" required maxLength={140} defaultValue={task?.title} autoFocus={!task} /></div>
      <div className="field"><label htmlFor={`${id}d`}>Description <span className="muted">(optional)</span></label><textarea className="input" id={`${id}d`} name="description" maxLength={1000} defaultValue={task?.description} /></div>
      <div className={css.pair}>
        {parent ? <input type="hidden" name="parent_id" value={parent.id} /> : !subs && mains.length > 0 && (
          <div className="field"><label htmlFor={`${id}p`}>Part of</label>
            <select className="input" id={`${id}p`} name="parent_id" defaultValue={task?.parent_id ?? ""}>
              <option value="">Nothing, it&apos;s a main task</option>
              {mains.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}
            </select>
          </div>
        )}
        <div className="field"><label htmlFor={`${id}o`}>Owner</label>
          <select className="input" id={`${id}o`} name="owner_id" required={locked} value={owner} onChange={(e) => setOwner(e.target.value)}>
            <option value="">{locked ? "Choose someone" : "No owner yet"}</option>
            {p.members.map((m) => <option key={m.id} value={m.id}>{m.name}, has {hoursText(has.get(m.id)!)}</option>)}
          </select>
        </div>
      </div>
      {!locked && owner && maxPartners(p.members.length) > 0 && (
        <fieldset>
          <legend className="label">Shared with <span className="muted">(optional)</span></legend>
          <div className={css.people}>
            {p.members.filter((m) => m.id !== owner).map((m) => (
              <label key={m.id}><input className="check" type="checkbox" name="partner" value={m.id} defaultChecked={task?.partner_ids.includes(m.id)} /><Tag person={colorOf(m.id)}>{m.name}</Tag></label>
            ))}
          </div>
          <p className="small muted">The hours are split evenly. Someone has to stay off the task to check it.</p>
        </fieldset>
      )}
      <div className={css.three}>
        <div className="field"><label htmlFor={`${id}h`}>Estimated hours</label>
          <div className={css.step}>
            <button type="button" aria-label="Half an hour less" disabled={Number(hours) <= 0.5} onClick={() => step(-0.5)}><Icon name="minus" /></button>
            <div className={css.value}><input id={`${id}h`} name="estimated_hours" type="number" inputMode="decimal" min="0.5" max="40" step="0.5" required value={hours} onChange={(e) => setHours(e.target.value)} /><span className="muted">h</span></div>
            <button type="button" aria-label="Half an hour more" disabled={Number(hours) >= 40} onClick={() => step(0.5)}><Icon name="plus" /></button>
          </div>
        </div>
        <div className="field"><label htmlFor={`${id}s`}>Start</label><input className="input" id={`${id}s`} name="start_date" type="date" required max={p.deadline} defaultValue={task?.start_date ?? (today() < p.deadline ? today() : p.deadline)} /></div>
        <div className="field"><label htmlFor={`${id}e`}>Due</label><input className="input" id={`${id}e`} name="due_date" type="date" required min={locked ? today() : undefined} max={p.deadline} defaultValue={task?.due_date ?? parent?.due_date ?? p.deadline} /></div>
      </div>
      {locked && <p className="small muted">It counts once the owner agrees to it. To share it, ask someone once it&apos;s agreed.</p>}
      {warn && <p className="small muted">{warn}</p>}
      <ErrorNote message={error} />
      <div className="pop-end">
        <button className="btn primary" disabled={busy} aria-busy={busy}>{task ? "Save task" : parent ? "Add subtask" : "Add task"}</button>
        <button type="button" className="btn quiet" onClick={close}>Cancel</button>
        {task && !deleteProblem(p, task) && <button type="button" className={`btn quiet ${css.last}`} disabled={busy} onClick={() => setRemoving(true)}>{subs ? `Delete with ${plural(subs, "subtask")}` : "Delete task"}</button>}
      </div>
    </form>
  );
}

export function DeleteTask({ p, act, task: t, close, done = close }: Ctx & { task: Task; close: () => void; /** Runs after deleting. Left out, it closes the same way as Keep. */ done?: () => void }) {
  const { run, busy, error } = useRun();
  const subs = p.tasks.filter((x) => x.parent_id === t.id).length;
  const warn = clears(p, "Deleting it");
  return (
    <div className="stack">
      <p>Delete “{t.title}”{subs > 0 && ` and its ${plural(subs, "subtask")}`}? This can&apos;t be undone{p.locked_at ? ", and it stays in the history" : ""}.</p>
      {warn && <p className="small muted">{warn}</p>}
      <ErrorNote message={error} />
      <div className="pop-end">
        <button type="button" className="btn primary" disabled={busy} aria-busy={busy} onClick={() => run(async () => { await act({ action: "delete_task", task_id: t.id }); done(); })}>Delete</button>
        <button type="button" className="btn" onClick={close}>Keep</button>
      </div>
    </div>
  );
}

/** Asks AI to break one task into steps. */
export function SplitTask({ p, act, task: t, close }: Ctx & { task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const out = /AI attempts/.test(error ?? "");
  const warn = clears(p, "Splitting it");
  return (
    <div className="stack">
      <p className="muted">The {hoursText(t.estimated_hours)} stay the same, shared between 2 to 4 steps for {team(t).length > 1 ? "the same people" : "the same person"}. AI can be wrong, so check the steps.</p>
      {warn && <p className="small muted">{warn}</p>}
      <ErrorNote message={error} />
      <div className="pop-end">
        {!out && <button type="button" className="btn primary" disabled={busy} aria-busy={busy} onClick={() => run(async () => { await act({ action: "split_task", task_id: t.id }); close(); })}>{busy ? "Splitting the task" : error ? "Try again" : t.parent_id ? "Split into smaller subtasks with AI" : "Split into subtasks with AI"}</button>}
        <button type="button" className="btn" onClick={close}>{error ? "Keep it as one task" : "Cancel"}</button>
      </div>
    </div>
  );
}

/** Keeps one person who never answers from blocking everyone else. */
export function RemoveMember({ act, member, close }: Ctx & { member: { id: string; name: string }; close: () => void }) {
  const { run, busy, error } = useRun();
  return (
    <div className="stack">
      <p>Tasks that only {member.name} has go back to the list without an owner, and everyone accepts the new plan again.</p>
      <ErrorNote message={error} />
      <div className="pop-end">
        <button type="button" className="btn primary" disabled={busy} aria-busy={busy} onClick={() => run(async () => { await act({ action: "remove_member", member_id: member.id }); close(); })}>Remove</button>
        <button type="button" className="btn" onClick={close}>Keep</button>
      </div>
    </div>
  );
}
