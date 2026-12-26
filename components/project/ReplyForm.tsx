"use client";
import { type FormEvent, useId } from "react";
import { ErrorNote, useRun } from "@/components/kit";
import { LIMITS } from "@/lib/rules";
import type { Task } from "@/lib/types";
import type { Act } from "./ctx";
import css from "./work.module.css";

export function ReplyForm({ act, task, close }: { act: Act; task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = new FormData(e.currentTarget).get("text");
    void run(async () => { await act({ action: "reply_flag", task_id: task.id, text }); close(); });
  };
  return (
    <form className={css.form} onSubmit={send}>
      <div className="field"><label htmlFor={id}>Your reply</label><textarea className="input" id={id} name="text" required maxLength={LIMITS.note} autoFocus defaultValue={task.reply?.text} /></div>
      <p className="small muted">Your group and professor see it next to the flag. The flag stays.</p>
      <ErrorNote message={error} />
      <div className={css.end}><button className="btn primary" disabled={busy} aria-busy={busy}>Save reply</button><button type="button" className={`btn quiet ${css.cancel}`} onClick={close}>Cancel</button></div>
    </form>
  );
}
