"use client";
import { type FormEvent, type ReactNode, useState } from "react";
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

/** Every question ends up in one profile_text, which is all the AI step reads. */
function compose(f: FormData): string {
  const many = (k: string) => f.getAll(k).join(", ");
  const one = (k: string) => String(f.get(k) ?? "").trim();
  const lines: [string, string][] = [
    ["Good at", many("good")], ["Wants to learn or practice", many("learn")], ["Prefers to avoid", many("avoid")],
    ["Hours per week", one("hours")], ["Free time", one("when")], ["Also", one("more")],
  ];
  return lines.filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
}

export function StrengthsForm({ children, action, onSubmit }: { children?: ReactNode; action: string; onSubmit: (profile: string, form: FormData) => Promise<void> }) {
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
      <Choices legend="What are you good at?" name="good" />
      <Choices legend="What would you like to learn or practice?" name="learn" />
      <Choices legend="What would you rather avoid?" name="avoid" />
      <div className="pair">
        <div className="field"><label htmlFor="hours">Free hours each week</label><input className="input" id="hours" name="hours" type="number" inputMode="decimal" min="0" max="80" step="0.5" /></div>
        <div className="field"><label htmlFor="when">When are you free?</label><input className="input" id="when" name="when" maxLength={120} placeholder="Weekends, Tuesday evening" /></div>
      </div>
      <div className="field"><label htmlFor="more">Anything else we should know? <span className="muted">Optional</span></label><textarea className="input" id="more" name="more" maxLength={1200} style={{ minHeight: 88 }} /></div>
      <p className="small muted prose">
        Your answers decide which tasks you get, not how much work. They&apos;re sent to an AI service (Google Gemini, through Runware) to suggest a plan. Your professor never sees them.
        Teammates see only the short reason next to each task.
      </p>
      <ErrorNote message={error} />
      <div><button className="btn primary" disabled={busy} aria-busy={busy}>{busy ? <><Dots />Saving</> : action}</button></div>
    </form>
  );
}
