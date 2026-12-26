"use client";
import { useEffect, useState } from "react";
import { ErrorNote, useRun } from "@/components/kit";
import { reviewProblem } from "@/lib/rules";
import type { Task } from "@/lib/types";
import type { Act } from "./ctx";
import css from "./work.module.css";

const READING = 40_000;

/** AI reads new proof by itself. The button is for when that didn't happen, such as a lost connection. */
export function AICheck({ act, task }: { act: Act; task: Task }) {
  const { run, busy, error } = useRun();
  const [, wake] = useState(0);
  const left = task.ai_check ? 0 : new Date(task.submitted_at!).getTime() + READING - Date.now();
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => wake((n) => n + 1), Math.min(left, READING) + 100);
    return () => clearTimeout(timer);
  });
  if (reviewProblem(task)) return null;
  if (left > 0) return <p className={`${css.reading} small muted`} role="status">AI is reading the work</p>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <ErrorNote message={error} />
      <div><button type="button" className="btn" disabled={busy} aria-busy={busy} onClick={() => run(() => act({ action: "ai_review", task_id: task.id }))}>{busy ? "Reading the work" : "Check with AI"}</button></div>
      <p className="small muted">If the work covers the task, AI confirms it and no teammate has to. AI can be wrong. The work is sent to Google Gemini.</p>
    </div>
  );
}
