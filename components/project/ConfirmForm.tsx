"use client";
import { type FormEvent, useId, useState } from "react";
import { ErrorNote, Quality, QUALITY, useRun } from "@/components/kit";
import { canBeStrong, LIMITS, thinness, versionOf } from "@/lib/rules";
import type { Task } from "@/lib/types";
import type { Act } from "./ctx";
import css from "./work.module.css";

const LEVELS = ["", "The work is done, but the proof says little.", "The proof shows the finished work.", "Anyone could check it: the work itself and an explanation."];
export const RATE = "How well does the proof show the work?";

/** What still has to happen before thin proof counts. `needed` comes from `checksNeeded`. */
export const thinLine = (task: Task, needed: number) =>
  needed < 2 ? "Your check will confirm this as Basic." : task.checks.length ? "One more check will confirm this as Basic." : "Two teammates must check this thin proof before it counts as Basic.";

/** Rates the proof. Thin proof can't be rated: each checker says what they saw instead. `ask` repeats the question when the title above says something else. */
export function ConfirmForm({ act, task, needed, ask = false, close, onSent }: { act: Act; task: Task; needed: number; ask?: boolean; close: () => void; onSent?: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  // What was on screen when they started. If the proof changes meanwhile, the server asks them to look again.
  const [seen] = useState(() => versionOf(task));
  const strong = canBeStrong(task);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(async () => { await act({ action: "confirm", task_id: task.id, quality: form.get("quality"), note: form.get("note"), seen }); onSent?.(); close(); });
  };
  if (thinness(task)) return (
    <form className={css.form} onSubmit={send}>
      <p className="small">{thinLine(task, needed)}</p>
      <div className="field">
        <label htmlFor={id}>What did you open, and what did you see?</label>
        <p className="small muted" id={`${id}h`}>Write at least three words. Your name and what you write appear next to it.</p>
        <textarea className="input" id={id} name="note" aria-describedby={`${id}h`} required maxLength={LIMITS.note} autoFocus placeholder="Opened the report. The results section is finished." />
      </div>
      <ErrorNote message={error} />
      <div className={css.end}><button className="btn primary" disabled={busy} aria-busy={busy}>The work is done</button><button type="button" className={`btn quiet ${css.cancel}`} onClick={close}>Cancel</button></div>
    </form>
  );
  return (
    <form className={css.form} onSubmit={send}>
      <fieldset className={css.levels}>
        <legend className={ask ? "label" : "sr"} style={ask ? { marginBottom: 8 } : undefined}>{RATE}</legend>
        {[1, 2, 3].map((n) => {
          const off = n === 3 && !strong;
          return (
            <label key={n} className={css.level}>
              <input className="choice" type="radio" name="quality" value={n} required disabled={off} />
              <span><b>{QUALITY[n]}</b><span className="small muted">{off ? "Needs both the work and an explanation." : LEVELS[n]}</span></span>
              <Quality value={n} />
            </label>
          );
        })}
      </fieldset>
      <p className="small muted">Your name and your rating appear next to the proof.</p>
      <ErrorNote message={error} />
      <div className={css.end}><button className="btn primary" disabled={busy} aria-busy={busy}>Confirm task</button><button type="button" className={`btn quiet ${css.cancel}`} onClick={close}>Cancel</button></div>
    </form>
  );
}
