"use client";
import { type FormEvent, type ReactNode, useState } from "react";
import { api } from "@/lib/client";
import { type Evidence, markedLines } from "@/lib/evidence";
import { readGithub, readPdf } from "@/lib/read";
import { LIMITS } from "@/lib/rules";
import { FilePick } from "./FilePick";
import { Dots, ErrorNote } from "./ui";

const SKILLS = ["Research", "Writing", "Data analysis", "Design and slides", "Presenting", "Coding", "Organizing"];

function Choices({ legend, name }: { legend: string; name: string }) {
  return (
    <fieldset>
      <legend className="label">{legend}</legend>
      <div className="chips">
        {SKILLS.map((s) => <label className="chip" key={s}><input type="checkbox" name={name} value={s} /><span>{s}</span></label>)}
      </div>
    </fieldset>
  );
}

type Profile = { skills: string[]; evidence: Evidence[]; summary: string; document: string };

/** The student's own words with the evidence underlined, so they can see where each skill came from. */
function Found({ document, evidence, off, at }: { document: string; evidence: Evidence[]; off: string[]; at: string | null }) {
  const lines = markedLines(document, evidence.filter((e) => !off.includes(e.skill)));
  if (!lines.length) return null;
  return (
    <div className="stack" style={{ gap: 6 }}>
      <p className="label">Where we found them</p>
      <div className="found-text" tabIndex={0} role="group" aria-label="Your text with the evidence underlined">
        {lines.map((line, i) => <p key={i}>{line.map((x, n) => (x.skills.length ? <mark key={n} className={`found${at && x.skills.includes(at) ? " on" : ""}`} title={x.skills.join(", ")}>{x.text}</mark> : <span key={n}>{x.text}</span>))}</p>)}
      </div>
    </div>
  );
}

/** Reads a CV or GitHub profile, then shows what AI found so the student can fix it. Nothing is saved until they submit. */
function Import({ joinToken }: { joinToken: string }) {
  const [found, setFound] = useState<Profile | null>(null);
  const [busy, setBusy] = useState<"pdf" | "github" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [off, setOff] = useState<string[]>([]);
  const [at, setAt] = useState<string | null>(null);
  const read = async (kind: "pdf" | "github", get: () => Promise<string>) => {
    setBusy(kind);
    setError(null);
    try {
      const document = await get();
      const answer = await api<Omit<Profile, "document">>(`/api/join/${joinToken}/profile`, { body: { document } });
      setOff([]);
      setFound({ ...answer, document });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <div className="import">
      <div className="stack" style={{ gap: 4 }}>
        <h3>Start from your CV or GitHub</h3>
        <p className="small muted">AI picks out your skills, and you check them. The file stays on your device. Its text goes to the AI without email addresses or phone numbers, and we don&apos;t save it.</p>
      </div>
      <div className="import-ways">
        <FilePick busy={busy === "pdf"} disabled={!!busy} label="Upload a PDF" onPick={(f) => read("pdf", () => readPdf(f, LIMITS.document))} />
        <div className="join-input">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="GitHub username" placeholder="GitHub username" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (name.trim() && !busy) void read("github", () => readGithub(name)); } }} />
          <button type="button" className="btn" disabled={!!busy || !name.trim()} aria-busy={busy === "github"} onClick={() => read("github", () => readGithub(name))}>{busy === "github" ? <><Dots />Reading</> : "Read"}</button>
        </div>
      </div>
      <ErrorNote message={error} />
      {found && (
        <div className="stack-lg" key={found.summary + found.skills.join()} aria-live="polite">
          {found.skills.length > 0 && (
            <fieldset>
              <legend className="label">Skills we found. Turn off any that aren&apos;t right.</legend>
              <div className="chips">{found.skills.map((s) => (
                <label className="chip" key={s} onMouseEnter={() => setAt(s)} onMouseLeave={() => setAt(null)}>
                  <input type="checkbox" name="found" value={s} checked={!off.includes(s)} onChange={(e) => setOff(e.target.checked ? off.filter((x) => x !== s) : [...off, s])} onFocus={() => setAt(s)} onBlur={() => setAt(null)} /><span>{s}</span>
                </label>
              ))}</div>
            </fieldset>
          )}
          <Found document={found.document} evidence={found.evidence} off={off} at={at} />
          <div className="field"><label htmlFor="about">About you</label><textarea className="input" id="about" name="about" maxLength={600} defaultValue={found.summary} style={{ minHeight: 96 }} /></div>
        </div>
      )}
    </div>
  );
}

/** Every question ends up in one profile_text, which is all the AI step reads. */
function compose(f: FormData): string {
  const many = (k: string) => f.getAll(k).join(", ");
  const one = (k: string) => String(f.get(k) ?? "").trim();
  const lines: [string, string][] = [
    ["Skills", many("found")], ["Background", one("about")], ["Good at", many("good")], ["Wants to learn or practice", many("learn")], ["Prefers to avoid", many("avoid")],
    ["Hours per week", one("hours")], ["Free time", one("when")], ["Also", one("more")],
  ];
  return lines.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
}

export function StrengthsForm({ children, joinToken, action, onSubmit }: { children?: ReactNode; joinToken: string; action: string; onSubmit: (profile: string, form: FormData) => Promise<void> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const profile = compose(f);
    if (!profile) return setError("Answer at least one question. If nothing fits, use the last box.");
    setBusy(true);
    setError(null);
    try {
      await onSubmit(profile, f);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    <form className="stack-lg" style={{ gap: 32, maxWidth: 640 }} onSubmit={submit}>
      {children}
      <Import joinToken={joinToken} />
      <Choices legend="What are you good at?" name="good" />
      <Choices legend="What would you like to learn or practice?" name="learn" />
      <Choices legend="What would you rather avoid?" name="avoid" />
      <div className="pair">
        <div className="field"><label htmlFor="hours">Free hours each week</label><input className="input" id="hours" name="hours" type="number" inputMode="decimal" min="0" max="80" step="0.5" /></div>
        <div className="field"><label htmlFor="when">When are you free?</label><input className="input" id="when" name="when" maxLength={120} placeholder="Weekends, Tuesday evening" /></div>
      </div>
      <div className="field"><label htmlFor="more">Anything else we should know? <span className="muted">Optional</span></label><textarea className="input" id="more" name="more" maxLength={600} style={{ minHeight: 88 }} /></div>
      <p className="small muted prose">
        Your answers decide which tasks you get, not how much work. They&apos;re sent to an AI service (Google Gemini, through Runware) to suggest a plan. Your professor never sees them.
        Teammates see only the short reason next to each task.
      </p>
      <ErrorNote message={error} />
      <div><button className="btn primary" disabled={busy} aria-busy={busy}>{busy ? <><Dots />Saving</> : action}</button></div>
    </form>
  );
}
