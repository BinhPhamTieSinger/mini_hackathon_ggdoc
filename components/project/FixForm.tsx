"use client";
import { type FormEvent, useId, useState } from "react";
import { ErrorNote, useRun } from "@/components/kit";
import { LIMITS, versionOf } from "@/lib/rules";
import type { Task } from "@/lib/types";
import type { Act } from "./ctx";
import css from "./work.module.css";

export function FixForm({ act, task, owner, close, onSent }: { act: Act; task: Task; owner: string; close: () => void; onSent?: () => void }) {
  const { run, busy, error } = useRun();
  const [seen] = useState(() => versionOf(task));
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const note = new FormData(e.currentTarget).get("note");
    void run(async () => { await act({ action: "return", task_id: task.id, note, seen }); onSent?.(); close(); });
  };
  return (
    <form className={css.form} onSubmit={send}>
      <div className="field"><label htmlFor={id}>What needs fixing?</label><textarea className="input" id={id} name="note" required maxLength={LIMITS.note} autoFocus placeholder="The second chart has no labels" /></div>
      <p className="small muted">{owner} can read this. Your professor sees that the work was sent back, but not why.</p>
      <ErrorNote message={error} />
      <div className={css.end}><button className="btn primary" disabled={busy} aria-busy={busy}>Send back</button><button type="button" className={`btn quiet ${css.cancel}`} onClick={close}>Cancel</button></div>
    </form>
  );
}
