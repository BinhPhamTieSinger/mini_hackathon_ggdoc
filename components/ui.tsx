"use client";
import Link from "next/link";
import { type ReactNode, useEffect, useState } from "react";
import { hoursText, stamp } from "@/lib/client";
import { isOverdue } from "@/lib/rules";
import type { ProfessorTask, TaskStatus } from "@/lib/types";
import { Icon } from "./icons";

export function Header() {
  const [theme, setTheme] = useState<string | null>(null);
  useEffect(() => setTheme(document.documentElement.dataset.theme ?? "light"), []);
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  };
  return (
    <header className="wrap top">
      <Link href="/" className="brand">
        <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <rect width="9" height="9" rx="2" /><rect x="11" width="9" height="9" rx="2" opacity=".55" />
          <rect y="11" width="9" height="9" rx="2" opacity=".3" /><rect x="11" y="11" width="9" height="9" rx="2" />
        </svg>
        Splitty
      </Link>
      <nav className="row" style={{ gap: 8 }}>
      <Link href="/how" className="btn quiet" style={{ margin: 0 }}>How it works</Link>
      <button type="button" className="btn icon" onClick={flip} aria-label={theme === "dark" ? "Switch to white theme" : "Switch to dark theme"}>
        {theme && <Icon name={theme === "dark" ? "sun" : "moon"} size={18} />}
      </button>
      </nav>
    </header>
  );
}

export const Dots = () => <span className="dots" aria-hidden="true"><i /><i /><i /><i /></span>;

export function Loading() {
  return <div className="center" role="status"><Dots /><span className="sr">Loading</span></div>;
}

export function Problem({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="center"><h1>{title}</h1><div className="muted prose">{children}</div><Link className="btn" href="/">Start a new project</Link></div>;
}

export function ErrorNote({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  return (
    <div role="alert">
      {message && (
        <div className="note strong" style={onRetry && { alignItems: "center" }}>
          <Icon name="alert" /><span>{message}</span>
          {onRetry && <button type="button" className="btn" style={{ marginLeft: "auto" }} onClick={onRetry}>Retry</button>}
        </div>
      )}
    </div>
  );
}

export function CopyLink({ url, label }: { url: string; label: string }) {
  const [state, setState] = useState<"idle" | "done" | "manual">("idle");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setState("done");
      setTimeout(() => setState("idle"), 2000);
    } catch {
      setState("manual");
    }
  };
  if (state === "manual") return <input className="input" readOnly value={url} aria-label={label} autoFocus onFocus={(e) => e.target.select()} />;
  return (
    <button type="button" className="btn" onClick={copy}>
      <Icon name={state === "done" ? "check" : "copy"} /><span aria-live="polite">{state === "done" ? "Link copied" : label}</span>
    </button>
  );
}

export function Hours({ tasks, plan = false }: { tasks: Pick<ProfessorTask, "id" | "estimated_hours" | "status" | "due_date">[]; plan?: boolean }) {
  const order = ["done", "late", "submitted", "todo"];
  const kind = (t: (typeof tasks)[number]) => (isOverdue(t) ? "late" : t.status);
  const sorted = [...tasks].sort((a, b) => order.indexOf(kind(a)) - order.indexOf(kind(b)));
  return (
    <span className="hours" aria-hidden="true">
      {sorted.flatMap((t) => Array.from({ length: Math.ceil(t.estimated_hours) }, (_, i) => (
        <i key={t.id + i} className={`${plan ? "" : kind(t)} ${i + 1 > t.estimated_hours ? "half" : ""}`} />
      )))}
    </span>
  );
}

export const STATUS: Record<TaskStatus, string> = { todo: "Not done yet", submitted: "Waiting for a check", done: "Confirmed" };

export const Mark = ({ status, late = false }: { status: TaskStatus; late?: boolean }) => (
  <span className={`mark ${late ? "late" : status}`} role="img" aria-label={late ? "Overdue" : STATUS[status]}>
    {status === "done" && <Icon name="check" size={13} />}{late && <Icon name="minus" size={13} />}
  </span>
);

/** Like the +/- on a commit: confirmed hours against overdue hours. */
export function Diff({ tasks }: { tasks: ProfessorTask[] }) {
  const sum = (list: ProfessorTask[]) => list.reduce((a, t) => a + t.estimated_hours, 0);
  const plus = sum(tasks.filter((t) => t.status === "done"));
  const minus = sum(tasks.filter((t) => isOverdue(t)));
  return (
    <span className="diff">
      <span className="plus" aria-hidden="true">+{hoursText(plus)}</span>
      {minus > 0 && <span className="minus" aria-hidden="true">−{hoursText(minus)}</span>}
      <span className="muted" aria-hidden="true">of {totalHours(tasks)}</span>
      <span className="sr">{hoursText(plus)} confirmed{minus > 0 ? `, ${hoursText(minus)} overdue` : ""}, out of {totalHours(tasks)}</span>
    </span>
  );
}

export function Proof({ task, nameOf }: { task: ProfessorTask; nameOf: (id: string | null) => string }) {
  if (!task.proof_value || !task.submitted_at) return null;
  return (
    <div className="stack" style={{ gap: 2 }}>
      <div className="proof">
        {task.proof_type === "link" ? <a href={task.proof_value} target="_blank" rel="noopener noreferrer nofollow">{task.proof_value}</a> : task.proof_value}
      </div>
      <p className="small muted">
        Proof added {stamp(task.submitted_at)}.{" "}
        {task.confirmed_at ? `Confirmed by ${nameOf(task.confirmed_by)}, ${stamp(task.confirmed_at)}.` : "Not confirmed yet."}
      </p>
    </div>
  );
}

export const totalHours = (tasks: { estimated_hours: number }[]) => hoursText(tasks.reduce((a, t) => a + t.estimated_hours, 0));
