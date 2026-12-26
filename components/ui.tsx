"use client";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { hoursText, names, stamp } from "@/lib/client";
import { type Kind, kindOf, look } from "@/lib/layout";
import { isOverdue, isTardy, team, thinness } from "@/lib/rules";
import type { ProfessorTask } from "@/lib/types";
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

export function Hours({ tasks, plan = false }: { tasks: ProfessorTask[]; plan?: boolean }) {
  const order: Kind[] = ["done", "late", "submitted", "todo", "new"];
  const sorted = [...tasks].sort((a, b) => order.indexOf(kindOf(a)) - order.indexOf(kindOf(b)));
  return (
    <span className="hours" aria-hidden="true">
      {sorted.flatMap((t) => Array.from({ length: Math.ceil(t.estimated_hours) }, (_, i) => (
        <i key={t.id + i} className={`${plan ? "" : look(t)} ${i + 1 > t.estimated_hours ? "half" : ""}`} />
      )))}
    </span>
  );
}

export const STATE: Record<Kind, string> = { todo: "Not done yet", submitted: "Waiting for a check", done: "Confirmed", late: "Overdue", new: "Not agreed yet" };

export const stateText = (t: ProfessorTask) => `${STATE[kindOf(t)]}${isTardy(t) ? ", handed in late" : ""}`;

/** Who shares a task, and what each of them gets for it. */
export function SharedBy({ task: t, nameOf }: { task: ProfessorTask; nameOf: (id: string | null) => string }) {
  const all = team(t);
  return all.length > 1 ? <span className="small muted">Shared by {names(all.map(nameOf))}, {hoursText(t.estimated_hours / all.length)} each</span> : null;
}

export function Mark({ task }: { task: ProfessorTask }) {
  const kind = kindOf(task);
  return (
    <span className={`mark ${look(task)}`} role="img" aria-label={stateText(task)}>
      {kind === "done" && <Icon name="check" size={13} />}{kind === "late" && <Icon name="minus" size={13} />}
    </span>
  );
}

export const QUALITY = ["", "Basic", "Clear", "Strong"];

/** Three bars, like signal strength. */
export const Quality = ({ value }: { value: number }) => (
  <span className="quality" role="img" aria-label={`Proof quality: ${value % 1 ? `${value.toFixed(1)} of 3` : QUALITY[value]}`}>
    {[1, 2, 3].map((n) => <i key={n} className={value >= n - 0.25 ? "on" : value >= n - 0.75 ? "half" : undefined} />)}
  </span>
);

/** Slides in from the side on a computer and up from the bottom on a phone. */
export function Sheet({ label, close, children }: { label: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={label} onClose={close} onClick={(e) => { if (e.target === e.currentTarget) e.currentTarget.close(); }}>
      <div className="sheet-body">
        <div className="sheet-top"><button type="button" className="btn icon" aria-label="Close" onClick={() => ref.current?.close()}><Icon name="close" /></button></div>
        {children}
      </div>
    </dialog>
  );
}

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

/** Plain counting, no AI. It says the proof is small for the task, not that the work is bad. */
export function thinText(task: Parameters<typeof thinness>[0]): string | null {
  const t = thinness(task);
  if (!t) return null;
  if (t.kind === "link") return "a link with no explanation";
  return `${t.have} ${t.have === 1 ? "word" : "words"}${t.kind === "doc" ? " in the doc" : ""} for ${hoursText(task.estimated_hours)} of work`;
}

export function Proof({ task, nameOf }: { task: ProfessorTask; nameOf: (id: string | null) => string }) {
  if (!task.proof_value || !task.submitted_at) return null;
  const thin = thinText(task);
  return (
    <div className="stack" style={{ gap: 2 }}>
      <div className="proof">
        {task.proof_type === "link" ? <a href={task.proof_value} target="_blank" rel="noopener noreferrer nofollow">{task.proof_value}</a> : task.proof_value}
      </div>
      {task.proof_note && <p className="proof">{task.proof_note}</p>}
      {thin ? <p className="small"><b className="tag">Thin proof</b> {thin}</p> : task.proof_words !== null && <p className="small muted">The doc had {task.proof_words.toLocaleString("en-US")} words when it was added.</p>}
      {task.quality && <p className="row small" style={{ gap: 8 }}><Quality value={task.quality} />{QUALITY[task.quality]} proof</p>}
      {task.ai_check && <p className="small"><b className="tag">{task.ai_check.verdict === "pass" ? "Checked by AI" : "AI wasn't sure"}</b> {task.ai_check.summary}</p>}
      {task.checks.map((c) => <p key={c.by} className="small">{nameOf(c.by)} checked: {c.note}</p>)}
      <p className="small muted">
        Proof added {stamp(task.submitted_at)}{isTardy(task) && <span className="amber">, after the due date</span>}.{" "}
        {task.confirmed_at ? `Confirmed by ${nameOf(task.confirmed_by)}, ${stamp(task.confirmed_at)}.` : "Not confirmed yet."}
      </p>
    </div>
  );
}

export const totalHours = (tasks: { estimated_hours: number }[]) => hoursText(tasks.reduce((a, t) => a + t.estimated_hours, 0));
