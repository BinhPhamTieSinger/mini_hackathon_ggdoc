"use client";
import { type FormEvent, type ReactNode, useState } from "react";
import { api } from "@/lib/client";
import { type Evidence, markedLines } from "@/lib/evidence";
import { readGithub, readPdf } from "@/lib/read";
import { LIMITS } from "@/lib/rules";
import { FilePick } from "./FilePick";
import { ErrorNote, Icon, usePhone } from "./kit";
import css from "./strengths.module.css";

const SKILLS = ["Research", "Writing", "Data analysis", "Design and slides", "Presenting", "Coding", "Organizing"];
const columns = { good: "Good at", learn: "Want to learn", avoid: "Rather not" };

function Choices() {
  return <div>
    <h3>Tick what fits you. More than one is fine.</h3>
    <p className="small muted">Answer at least one question. If nothing fits, use the last box.</p>
    <table className={css.skills}>
      <thead><tr><th scope="col"><span className="sr">Skill</span></th>{Object.values(columns).map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
      <tbody>{SKILLS.map(skill => <tr key={skill}>
        <th scope="row">{skill}</th>
        {Object.entries(columns).map(([key, label]) => <td key={key}>
          <label><input type="checkbox" className="check" aria-label={`${label}: ${skill}`} name={key} value={skill} /></label>
        </td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

type Profile = { skills: string[]; evidence: Evidence[]; summary: string; source: string; document: string };

/** The student's own words with the evidence underlined, so they can see where each skill came from. */
function Found({ document, evidence, off, at }: { document: string; evidence: Evidence[]; off: string[]; at: string | null }) {
  const lines = markedLines(document, evidence.filter(e => !off.includes(e.skill)));
  if (!lines.length) return null;
  return <div className="stack" style={{ gap: 8 }}>
    <p className="label">Where we found them</p>
    <div className={css.words} tabIndex={0} role="group" aria-label="Your text with the evidence underlined">
      {lines.map((line, i) => <p key={i}>{line.map((x, n) => x.skills.length ? <mark key={n} className={`quote${at && x.skills.includes(at) ? " on" : ""}`} title={x.skills.join(", ")}>{x.text}</mark> : <span key={n}>{x.text}</span>)}</p>)}
    </div>
  </div>;
}

function Import({ joinToken, onBusy, onFound }: { joinToken: string; onBusy: (busy: boolean) => void; onFound: () => void }) {
  const [found, setFound] = useState<Profile | null>(null);
  const [busy, setBusy] = useState<"pdf" | "github" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [off, setOff] = useState<string[]>([]);
  const [at, setAt] = useState<string | null>(null);
  async function read(kind: "pdf" | "github", source: string, get: () => Promise<string>) {
    setBusy(kind);
    onBusy(true);
    setError(null);
    try {
      const document = await get();
      const profile = await api<Omit<Profile, "source" | "document">>(`/api/join/${joinToken}/profile`, { body: { document } });
      setOff([]);
      setFound({ ...profile, source, document });
      onFound();
    } catch (e) {
      const message = (e as Error).message;
      setError(message.startsWith("That PDF has no text") ? "That PDF has no text we can read. Try another file, or answer the questions below instead." :
        message.startsWith("GitHub has no user") ? message + " Check the spelling or paste a link to your profile." : message);
    } finally {
      setBusy(null);
      onBusy(false);
    }
  }
  const github = () => read("github", `From GitHub, ${name}.`, () => readGithub(name));
  return <div className={css.importBox}>
    <div className={css.pair}>
      <div>
        <h3>Start from your CV or GitHub</h3>
        <p className="small muted">AI picks out your skills, and you check them. The file stays on your device. Its text goes to the AI without email addresses or phone numbers, and we don’t save it.</p>
      </div>
      <div className={css.sources}>
        <FilePick busy={busy === "pdf"} disabled={!!busy} label="Upload a PDF" onPick={f => read("pdf", `From ${f.name}. The file stayed on your device.`, () => readPdf(f, LIMITS.document))} />
        <div className={css.github}>
          <div className="field"><label htmlFor="github">GitHub username</label>
            <input id="github" className="input" value={name} onChange={e => setName(e.target.value)} placeholder="Such as octocat" autoCapitalize="none" autoCorrect="off" spellCheck={false}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); if (name.trim() && !busy) void github(); } }} />
          </div>
          <button type="button" className="btn" disabled={!!busy || !name.trim()} aria-busy={busy === "github"} onClick={github}>{busy === "github" ? "Reading" : "Read"}</button>
        </div>
      </div>
    </div>
    {error && <ErrorNote message={error} />}
    {found && <div className={`stack enter ${css.found}`} key={found.source + found.summary + found.skills.join()} aria-live="polite">
      <div><h2>What AI found</h2><p>{found.source}</p></div>
      <div className={css.pair}>
        {!!found.skills.length && <fieldset>
          <legend className="label">Skills we found. Turn off any that aren’t right.</legend>
          <div className={css.chips}>{found.skills.map(s => <label className="btn" key={s} onMouseEnter={() => setAt(s)} onMouseLeave={() => setAt(null)}>
            <input className="check" type="checkbox" name="found" value={s} checked={!off.includes(s)} onChange={e => setOff(e.target.checked ? off.filter(x => x !== s) : [...off, s])} onFocus={() => setAt(s)} onBlur={() => setAt(null)} />{s}
          </label>)}</div>
        </fieldset>}
        <Found document={found.document} evidence={found.evidence} off={off} at={at} />
        <div className="field"><label htmlFor="about">About you <span className="small muted">Up to 600 characters.</span></label><textarea className="input" id="about" name="about" maxLength={600} defaultValue={found.summary} rows={6} /></div>
      </div>
    </div>}
  </div>;
}

function Availability() {
  const [hours, setHours] = useState("");
  function step(delta: number) {
    setHours(String(Math.max(0, Math.min(80, Number(hours) + delta))));
  }
  return <div className="stack">
    <div className={css.availability}>
      <div className="field"><label htmlFor="hours">Free hours each week</label>
        <div className={css.hours}>
          <button type="button" aria-label="Subtract half an hour" disabled={Number(hours) <= 0} onClick={() => step(-0.5)}><Icon name="minus" /></button>
          <input id="hours" name="hours" type="number" inputMode="decimal" min="0" max="80" step="0.5" value={hours} onChange={e => setHours(e.target.value)} />
          <button type="button" aria-label="Add half an hour" disabled={Number(hours) >= 80} onClick={() => step(0.5)}><Icon name="plus" /></button>
        </div>
      </div>
      <div className="field"><label htmlFor="when">When are you free?</label><input className="input" id="when" name="when" maxLength={120} /></div>
    </div>
    <div className="field"><label htmlFor="more">Anything else we should know?</label><textarea className="input" id="more" name="more" placeholder="Optional" maxLength={600} rows={1} style={{ minHeight: 44 }} /></div>
  </div>;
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

export function StrengthsForm({ children, joinToken, action, onSubmit }: { children?: ReactNode; joinToken: string; action: string; onSubmit: (profile: string, form: FormData) => Promise<void | false> }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [found, setFound] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const phone = usePhone();
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy || reading) return;
    const f = new FormData(e.currentTarget);
    const profile = compose(f);
    if (!profile) {
      setExpanded(true);
      return setError("Answer at least one question. If nothing fits, use the last box.");
    }
    setBusy(true);
    setError(null);
    try {
      if (await onSubmit(profile, f) === false) setBusy(false);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return <form className={css.form} onSubmit={submit}>
    {children}
    <Import joinToken={joinToken} onBusy={setReading} onFound={() => setFound(true)} />
    {phone && found && <button type="button" className="row between" aria-expanded={expanded} onClick={e => { if (!expanded || e.currentTarget.form?.reportValidity()) setExpanded(!expanded); }}>
      <span style={{ textAlign: "left" }}><b>Answer the other questions</b><br /><span className="small muted">Skills to learn or avoid, and your free hours.</span></span><Icon name="chevron" />
    </button>}
    <div className={css.questions}>
      <div hidden={phone && found && !expanded}><Choices /></div>
      <div className={css.right}>
        <div hidden={phone && found && !expanded} onInvalidCapture={() => setExpanded(true)}><Availability /></div>
        <p className="small muted">Your answers decide which tasks you get, not how much work. They go to Google Gemini through Runware. Your professor never sees them, and your group sees only the short reason next to each task.</p>
        {error && <ErrorNote message={error} />}
        <div className="bar"><button className="btn primary" disabled={busy || reading} aria-busy={busy}>{busy ? "Saving" : action}</button></div>
      </div>
    </div>
  </form>;
}
