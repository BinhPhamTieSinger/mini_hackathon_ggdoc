"use client";
import { useRef, useState } from "react";
import { addDays, hoursText } from "@/lib/client";
import { readPdf } from "@/lib/read";
import { LIMITS, professorView, today } from "@/lib/rules";
import { SAMPLE_BRIEF, SAMPLE_NAME, sampleProject } from "@/lib/sample";
import { FilePick } from "../FilePick";
import { TaskMap } from "../draw/TaskMap";
import { ErrorNote } from "../kit";
import { SampleButton, useOpen } from "../useOpen";
import css from "./start.module.css";

export default function New() {
  const [sample] = useState(() => professorView(sampleProject({ id: "sample", join: "", view: "", token_hash: "" })));
  const [reading, setReading] = useState(false);
  const { open, busy, error, setError } = useOpen();
  const [date, setDate] = useState("");
  const late = !!date && date < today();
  const brief = useRef<HTMLTextAreaElement>(null);
  const project = useRef<HTMLInputElement>(null);
  const leader = useRef<HTMLInputElement>(null);
  function fillBrief() {
    project.current!.value = SAMPLE_NAME;
    brief.current!.value = SAMPLE_BRIEF;
    setDate(addDays(today(), 21));
    setError(null);
    leader.current?.focus();
  }
  async function fromPdf(file: File) {
    setReading(true);
    setError(null);
    try {
      const text = await readPdf(file, LIMITS.brief);
      if (brief.current) brief.current.value = text;
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setReading(false);
    }
  }
  const fill = <button type="button" className="btn quiet" disabled={reading || busy} onClick={fillBrief}>Use a sample brief</button>;
  return <div className="stack enter-each">
    <div className={css.head}>
      <h1>Different work, about the same hours</h1>
      <p className="lead">Paste your assignment and say what each of you is good at. You get a plan with roughly equal hours, and it only counts once the whole group has accepted it.</p>
    </div>
    <div className={css.newProject}>
      <form className="stack" onSubmit={e => {
        e.preventDefault();
        if (!late && !reading && !busy) void open("/api/projects", Object.fromEntries(new FormData(e.currentTarget)));
      }}>
        <div className="field"><label htmlFor="name">Project name</label><input ref={project} className="input" id="name" name="name" required maxLength={LIMITS.project} autoComplete="off" /></div>
        <div className="field"><label htmlFor="leader_name">Your name<span className="small muted">You’ll be the group’s leader.</span></label><input ref={leader} className="input" id="leader_name" name="leader_name" required maxLength={LIMITS.name} autoComplete="given-name" /></div>
        <div className="field">
          <label htmlFor="deadline">Deadline</label>
          <input className="input" id="deadline" name="deadline" type="date" required value={date} onChange={e => setDate(e.target.value)} min={today()} suppressHydrationWarning aria-invalid={late} aria-describedby="date-error" />
          {late && <div id="date-error"><ErrorNote message="The deadline has already passed." /></div>}
        </div>
        <div className={css.assignment}>
          <label className="label" htmlFor="brief_text">Assignment brief<span className="small muted">Paste the text your professor gave you.</span></label>
          <FilePick label="Fill from a PDF" busy={reading} disabled={reading || busy} onPick={fromPdf} />
          <textarea ref={brief} className="input" id="brief_text" name="brief_text" required maxLength={LIMITS.brief} readOnly={reading} />
          <div className={css.mobile}>{fill}</div>
        </div>
        <p className="small muted">The brief and everyone’s answers go to Google Gemini through Runware. AI can be wrong, so your group checks the plan before it counts.</p>
        {error && <ErrorNote message={error} />}
        <div className={css.compact}><SampleButton quiet /></div>
        <div className="row"><div className="bar"><button className="btn primary" disabled={busy || reading} aria-busy={busy}>{busy ? "Creating" : "Create project"}</button></div><div className={css.desktop}>{fill}</div></div>
      </form>
      <aside className={css.preview}>
        <h3>Sample project with four people and {hoursText(sample.tasks.filter((t) => !t.pending).reduce((sum, t) => sum + t.estimated_hours, 0))} of work</h3>
        <TaskMap name={sample.name} members={sample.members} tasks={sample.tasks.filter((t) => !t.pending)} look="proposal" size="small" />
        <div className={`hand ${css.notes}`}>
          <span>One line to each of you</span><span>Then to your tasks, with about the same hours each</span><span>It stays dashed until everyone accepts</span>
        </div>
        <div><SampleButton quiet /></div>
      </aside>
    </div>
  </div>;
}
