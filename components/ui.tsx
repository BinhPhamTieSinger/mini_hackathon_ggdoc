"use client";
import Link from "next/link";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { hoursText, names, stamp } from "@/lib/client";
import { type Kind, kindOf, look } from "@/lib/layout";
import { type Flag, flagsOf, isOverdue, isTardy, shortDate, team } from "@/lib/rules";
import type { ProfessorTask, ProofFile, ProofType } from "@/lib/types";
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

export const stateText = (t: ProfessorTask) => `${STATE[kindOf(t)]}${t.status !== "todo" && isTardy(t) ? ", handed in late" : ""}`;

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

/** Flags as small labels. Overdue is left out where the due date already says it. */
export const Flags = ({ flags }: { flags: Flag[] }) => (flags.length ? <ul className="row" style={{ gap: 8 }}>{flags.map((f) => <li key={f.kind} className={`flag ${f.kind}`}>{f.text}</li>)}</ul> : null);

const sizeText = (n: number) => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1)} MB`);

/** The work itself: a link, a photo you can see, a file you can open, or a written note. */
function Work({ type, value, file }: { type: ProofType; value: string; file: ProofFile | null }) {
  if (type === "text") return <div className="proof">{value}</div>;
  if (type === "link" || !file) return <div className="proof"><a href={value} target="_blank" rel="noopener noreferrer nofollow">{value}</a></div>;
  const url = `/api/files/${value}`;
  return (
    <a className="upload" href={url} target="_blank" rel="noopener">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {file.type.startsWith("image/") ? <img src={url} alt="" loading="lazy" /> : <Icon name="file" size={20} />}
      <span>{file.name}<small className="muted">{sizeText(file.size)}</small></span>
    </a>
  );
}

const AI_SAYS = { ok: "Checked by AI. It covers the task.", unsure: "AI couldn't tell, so a teammate decides.", failed: "AI didn't check this one.", flag: "", unread: "" };

/** Everything known about a piece of work: the proof, its flags, the owner's reply, who checked it and where it came from. */
export function Proof({ task, nameOf }: { task: ProfessorTask; nameOf: (id: string | null) => string }) {
  const flags = flagsOf(task).filter((f) => f.kind !== "overdue");
  const ai = task.ai_check;
  if (!task.proof_value && !flags.length && !task.reply && !task.moves.length) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {task.proof_value && <Work type={task.proof_type!} value={task.proof_value} file={task.proof_file} />}
      {task.proof_note && <p className="proof">{task.proof_note}</p>}
      <Flags flags={flags} />
      {ai && (AI_SAYS[ai.result] || ai.note) && <p className="small muted">{AI_SAYS[ai.result] || `AI noticed: ${ai.note}`}</p>}
      {task.reply && <blockquote className="reply"><span className="small muted">{nameOf(task.reply.by ?? task.owner_id)} replied, {stamp(task.reply.at)}</span>{task.reply.text}</blockquote>}
      {task.quality && <p className="row small" style={{ gap: 8 }}><Quality value={task.quality} />{QUALITY[task.quality]} proof</p>}
      {task.checks.map((c) => <p key={c.by} className="small">{nameOf(c.by)} checked: {c.note}</p>)}
      {task.submitted_at && (
        <p className="small muted">
          Proof added {stamp(task.submitted_at)}{task.proof_type !== "text" && task.proof_words !== null && `, with ${task.proof_words.toLocaleString("en-US")} words`}.{" "}
          {task.confirmed_at ? `Confirmed by ${nameOf(task.confirmed_by)}, ${stamp(task.confirmed_at)}.` : "Not confirmed yet."}
        </p>
      )}
      {task.moves.map((x, i) => (
        <div key={i} className="moved">
          <p className="small"><b>{x.kind === "move" ? `Moved from ${nameOf(x.from)} to ${nameOf(x.to)}` : `${nameOf(x.to)} joined ${nameOf(x.from)}`}</b> <span className="muted">Asked by {nameOf(x.by)}, {stamp(x.at)}. It was due {shortDate(x.old_due_date)}.</span></p>
          {x.reason && <p className="small">Reason: {x.reason}</p>}
          {x.kind === "move" && (x.old_proof
            ? <div className="small stack" style={{ gap: 4 }}><span className="muted">What {nameOf(x.from)} had handed in, {stamp(x.old_proof.submitted_at)}{x.old_proof.confirmed ? ", already confirmed" : ""}:</span><Work type={x.old_proof.type} value={x.old_proof.value} file={x.old_proof.file} />{x.old_proof.note && <span className="proof">{x.old_proof.note}</span>}</div>
            : <p className="small muted">{nameOf(x.from)} hadn&apos;t handed in anything.</p>)}
        </div>
      ))}
    </div>
  );
}

export const totalHours = (tasks: { estimated_hours: number }[]) => hoursText(tasks.reduce((a, t) => a + t.estimated_hours, 0));
