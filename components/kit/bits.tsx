"use client";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import QRCode from "qrcode";
import { type ReactNode, useId, useMemo, useState } from "react";
import { hoursText } from "@/lib/client";
import { type Kind, kindOf } from "@/lib/layout";
import { isTardy } from "@/lib/rules";
import { hatch, inkBox, line } from "@/lib/sketch";
import type { ProfessorTask } from "@/lib/types";
import { Icon } from "../icons";
import { useStill } from "./run";
import css from "./kit.module.css";

const OUT = [0.23, 1, 0.32, 1] as const;

/** A name on a stroke of that person's marker color. `person` comes from `colorOf` in lib/people.ts. */
export function Tag({ person, size = "small", children }: { person: number; size?: "small" | "hand" | "large"; children: ReactNode }) {
  return <span className={`tag${size === "hand" ? " hand" : size === "large" ? " hand large" : ""}`} data-person={person}>{children}</span>;
}

export const STATE: Record<Kind, string> = { todo: "Not done yet", submitted: "Waiting for a check", done: "Confirmed", late: "Overdue", new: "Not agreed yet" };
export const stateText = (t: ProfessorTask) => `${STATE[kindOf(t)]}${t.status !== "todo" && isTardy(t) ? ", handed in late" : ""}`;

/** The small square that says how a task stands. Each state has its own pattern, so color is never the only sign. */
export function Mark({ kind, person = 2, tardy = false, size = 18, label }: { kind: Kind; person?: number; tardy?: boolean; size?: number; label?: string }) {
  const s = 18, a = 2.5, w = 13;
  const late = kind === "late";
  const id = useId();
  return (
    <svg width={size} height={size} viewBox={`0 0 ${s} ${s}`} data-person={person} role={label === "" ? undefined : "img"} aria-hidden={label === "" || undefined} aria-label={label === "" ? undefined : label ?? STATE[kind]} style={{ flex: "none", overflow: "visible" }}>
      <clipPath id={id}><rect x={a} y={a} width={w} height={w} /></clipPath>
      <rect x={a} y={a} width={w} height={w} fill={kind === "done" ? "var(--person)" : kind === "submitted" ? "var(--person-pale)" : kind === "new" ? "var(--trace)" : "var(--paper)"} />
      {(kind === "done" || kind === "submitted") && <path clipPath={`url(#${id})`} d={hatch(a, a, w, w, { gap: kind === "done" ? 3 : 5.4, seed: 4, jitter: 0.3 })} fill="none" stroke="var(--line-ink)" strokeWidth={kind === "done" ? 1.1 : 1} />}
      {kind === "new"
        ? <rect x={a} y={a} width={w} height={w} fill="none" stroke="var(--line-ink)" strokeWidth="1.5" strokeDasharray="1.6 2.2" />
        : <path d={inkBox(a, a, w, w, { seed: 6, over: 1.6, wobble: 0.25, weight: 1.6 })} fill={late ? "var(--line-red)" : "var(--line-ink)"} />}
      {late && <path d={line(5.6, 9, 12.4, 9, { seed: 2, over: 0, wobble: 0.2 })} fill="none" stroke="var(--line-red)" strokeWidth="1.9" strokeLinecap="round" />}
      {tardy && <path d={`M ${a + w - 5} ${a} L ${a + w} ${a} L ${a + w} ${a + 5} Z`} fill="var(--line-red)" />}
    </svg>
  );
}

/** The same mark, worked out from a task. */
export const TaskMark = ({ task, person, size }: { task: ProfessorTask; person: number; size?: number }) =>
  <Mark kind={kindOf(task)} person={person} tardy={task.status !== "todo" && isTardy(task)} size={size} label={stateText(task)} />;

export const QUALITY = ["", "Basic", "Clear", "Strong"];

/** Three rising strokes. A half step shows as a pale stroke. It describes the proof, never the person. */
export function Quality({ value }: { value: number }) {
  return (
    <svg width="20" height="18" viewBox="0 0 20 18" role="img" aria-label={`Proof quality: ${value % 1 ? `${value.toFixed(1)} of 3` : QUALITY[value]}`} style={{ flex: "none" }}>
      {[1, 2, 3].map((k) => (
        <path key={k} d={line(3.4 + (k - 1) * 6.4, 16, 3.6 + (k - 1) * 6.4, 14 - k * 3.9, { seed: k, over: 0, wobble: 0.25 })} fill="none" strokeWidth="3.6" strokeLinecap="round"
          stroke={value >= k - 0.25 ? "var(--line-ink)" : value >= k - 0.75 ? "var(--line-pale)" : "var(--line-rule)"} />
      ))}
    </svg>
  );
}

const ORDER: Kind[] = ["done", "submitted", "late", "todo", "new"];
const WORDS: Record<Kind, string> = { done: "confirmed", submitted: "waiting for a check", late: "overdue", todo: "not done yet", new: "not agreed yet" };

/** Hours of one person by state, for example "7 h confirmed, 3 h overdue, 1 h not agreed yet". */
export function hoursLine(tasks: ProfessorTask[]): string {
  return ORDER.map((k) => ({ k, h: tasks.filter((t) => kindOf(t) === k).reduce((a, t) => a + t.estimated_hours, 0) })).filter((x) => x.h > 0).map((x) => `${hoursText(x.h)} ${WORDS[x.k]}`).join(", ") || "No hours yet";
}

/** One person's hours as a strip with a tick for every hour. Pass tasks from `sharesOf`, so shared work counts once. */
export function HoursBar({ tasks, person, max }: { tasks: ProfessorTask[]; person: number; max?: number }) {
  const parts = ORDER.map((k) => ({ k, h: tasks.filter((t) => kindOf(t) === k).reduce((a, t) => a + t.estimated_hours, 0) })).filter((x) => x.h > 0);
  const total = parts.reduce((a, x) => a + x.h, 0);
  const id = useId();
  const W = 358, H = 14, unit = W / Math.max(max ?? total, total, 1);
  let x = 0;
  return (
    <svg className={css.hours} viewBox={`-2 -2 ${W + 4} ${H + 4}`} preserveAspectRatio="none" data-person={person} aria-hidden="true">
      {parts.map(({ k, h }, i) => {
        const w = h * unit, at = x;
        x += w;
        return (
          <g key={k}>
            <clipPath id={`${id}${i}`}><rect x={at} y="0" width={w} height={H} /></clipPath>
            <rect x={at} y="0" width={w} height={H} fill={k === "done" ? "var(--person)" : k === "new" ? "var(--trace)" : "var(--person-pale)"} />
            {(k === "done" || k === "submitted") && <path clipPath={`url(#${id}${i})`} d={hatch(at, 0, w, H, { gap: k === "done" ? 4 : 9, seed: 5 + i, jitter: 0.5 })} fill="none" stroke="var(--line-ink)" strokeWidth=".9" opacity=".75" />}
            {k === "new"
              ? <rect x={at} y="0" width={w} height={H} fill="none" stroke="var(--line-ink)" strokeWidth="1.5" strokeDasharray="1.6 2.6" vectorEffect="non-scaling-stroke" />
              : <path d={inkBox(at, 0, w, H, { seed: 9 + i, over: 1.5, wobble: 0.3, weight: 1.4 })} fill={k === "late" ? "var(--line-red)" : "var(--line-ink)"} />}
            {Array.from({ length: Math.ceil(h) - 1 }, (_, n) => <path key={n} d={`M ${at + (n + 1) * unit} ${H} L ${at + (n + 1) * unit} ${H - 6}`} stroke={k === "late" ? "var(--line-red)" : "var(--line-ink)"} strokeWidth="1.1" vectorEffect="non-scaling-stroke" />)}
          </g>
        );
      })}
    </svg>
  );
}

/** Swaps one short label for another. The new one takes its place right away while the old one fades. */
export function Swap({ id, children }: { id: string; children: ReactNode }) {
  const still = useStill();
  return (
    <span className={css.swap}>
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={id} initial={{ opacity: 0, scale: 0.95, filter: "blur(2px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} exit={{ opacity: 0, filter: "blur(2px)" }} transition={{ duration: still ? 0 : 0.18, ease: OUT }}>{children}</motion.span>
      </AnimatePresence>
    </span>
  );
}

/** Copies a link. If the browser refuses, the link shows up selected so it can be copied by hand. */
export function CopyButton({ url, label, primary = false, wide = false }: { url: string; label: string; primary?: boolean; wide?: boolean }) {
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
    <button type="button" className={`btn${primary ? " primary" : ""}${wide ? " wide" : ""}`} onClick={copy}>
      <span aria-live="polite"><Swap id={state}>{state === "done" ? <><Icon name="check" />Link copied</> : <><Icon name="copy" />{label}</>}</Swap></span>
    </button>
  );
}

/** A link you can see, with a button that copies it. */
export function CopyField({ url, title, label, primary }: { url: string; title: string; label: string; primary?: boolean }) {
  const id = useId();
  return (
    <div className={css.copy}>
      <div className="field"><label htmlFor={id}>{title}</label><input className="input" id={id} readOnly value={url} onFocus={(e) => e.target.select()} /></div>
      <CopyButton url={url} label={label} primary={primary} />
    </div>
  );
}

export function QR({ text, size = 198 }: { text: string; size?: number }) {
  const { cells, d } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
    let d = "";
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { cells: m.size, d };
  }, [text]);
  return <svg className={css.qr} width={size} height={size} viewBox={`0 0 ${cells} ${cells}`} shapeRendering="crispEdges" role="img" aria-label="QR code to join this project"><path d={d} fill="#1a2050" /></svg>;
}

/** A line with an icon in front. Red is only for something that needs fixing. */
export function Note({ red = false, icon, children }: { red?: boolean; icon?: "check" | "alert" | "clock"; children: ReactNode }) {
  return <div className={`${css.note}${red ? ` ${css.red} red` : ""}`}><Icon name={icon ?? (red ? "alert" : "check")} /><div style={{ minWidth: 0, flex: 1 }}>{children}</div></div>;
}

/** Room for an error message. Screen readers hear it as soon as it appears. */
export function ErrorNote({ message, onRetry }: { message: string | null; onRetry?: () => void }) {
  return (
    <div role="alert">
      {message && <div className={`${css.note} ${css.red} enter`}><Icon name="alert" /><div className="red" style={{ minWidth: 0, flex: 1 }}>{message}</div>{onRetry && <button type="button" className="btn small" onClick={onRetry}>Retry</button>}</div>}
    </div>
  );
}

export const Loading = () => <div className={css.center} role="status"><span className={css.pen} aria-hidden="true" /><span className="sr">Loading</span></div>;

export function Problem({ title, children }: { title: string; children?: ReactNode }) {
  return <div className={css.center}><h1>{title}</h1><div className="lead">{children}</div><Link className="btn" href="/">Start a new project</Link></div>;
}
