"use client";
import { type FormEvent, type KeyboardEvent, useId, useRef, useState } from "react";
import { ErrorNote, Icon, useRun } from "@/components/kit";
import { hoursText } from "@/lib/client";
import { docId } from "@/lib/doc";
import { shrinkPhoto } from "@/lib/photo";
import { LIMITS, reviewProblem, WORDS_PER_HOUR } from "@/lib/rules";
import type { MemberView, Task } from "@/lib/types";
import type { Act } from "./ctx";
import css from "./work.module.css";

const ACCEPT = "image/*,.pdf,.docx,.pptx,.xlsx,.txt,.csv";
const WAYS = [["file", "File or photo"], ["link", "Link"]] as const;
type Way = (typeof WAYS)[number][0];

export function ProofForm({ act, task, close, onSent }: { act: Act; task: Task; close: () => void; onSent?: () => void }) {
  const { run, busy, error, clear } = useRun();
  const id = useId();
  const tabs = useRef<HTMLDivElement>(null);
  const [way, setWay] = useState<Way>("file");
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const isDoc = way === "link" && !!docId(link);
  const words = Math.ceil(task.estimated_hours * WORDS_PER_HOUR.doc);
  const turn = (e: KeyboardEvent) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const next = way === "file" ? 1 : 0;
    clear();
    setWay(WAYS[next][0]);
    tabs.current?.querySelectorAll("button")[next]?.focus();
  };
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void run(async () => {
      let next: MemberView;
      if (way === "file") {
        if (!file) throw new Error("Choose a file or photo.");
        const small = await shrinkPhoto(file);
        if (small.size > LIMITS.file) throw new Error("That file is over 4 MB. Put it in Google Drive and add the link instead.");
        const form = new FormData();
        form.set("task_id", task.id);
        form.set("proof_note", note);
        form.set("file", small);
        next = await act(form);
      } else next = await act({ action: "submit_proof", task_id: task.id, proof_link: link, proof_note: note });
      const saved = next.tasks.find((t) => t.id === task.id);
      // The proof is already safe. AI reads it afterwards, and a problem there never reaches the student as an error.
      if (saved && !reviewProblem(saved)) void act({ action: "ai_review", task_id: task.id }).catch(() => {});
      onSent?.();
      close();
    });
  };
  return (
    <form className={css.form} onSubmit={send}>
      <div className={css.tabs} role="tablist" aria-label="Kind of proof" ref={tabs} onKeyDown={turn}>
        {WAYS.map(([key, name]) => <button key={key} id={`${id}${key}`} type="button" role="tab" className="tab" aria-selected={way === key} aria-controls={`${id}panel`} tabIndex={way === key ? 0 : -1} onClick={() => { clear(); setWay(key); }}>{name}</button>)}
      </div>
      <div role="tabpanel" id={`${id}panel`} aria-labelledby={`${id}${way}`} className="stack" style={{ gap: 8 }}>
        {way === "file" ? (
          <>
            <label className={`btn ${css.pick}`}>
              <input type="file" accept={ACCEPT} aria-label="File or photo of the finished work" onChange={(e) => { const f = e.target.files?.[0]; if (f) { clear(); setFile(f); } }} />
              <Icon name="file" /><span>{file ? file.name : "Choose or drop a file or photo"}{file && <small>Tap to choose another file</small>}</span>
            </label>
            <p className="small muted">{file && "Choose another file to replace it. "}Photos, PDF, Word, PowerPoint, Excel and text files can be up to 4 MB.</p>
            <p className="small muted">Photos are made smaller, and the place they were taken is removed.</p>
          </>
        ) : (
          <>
            <div className="field"><label htmlFor={`${id}l`}>Link to the finished work</label><input className="input" id={`${id}l`} type="url" required maxLength={LIMITS.proof} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} /></div>
            {isDoc && <p className="small muted">Set Google Docs access to “Anyone with the link” and choose Viewer. For {hoursText(task.estimated_hours)} of work, your document and explanation should total at least {words} words.</p>}
          </>
        )}
      </div>
      <div className="field"><label htmlFor={`${id}n`}>Explanation</label><textarea className="input" id={`${id}n`} maxLength={LIMITS.proof} placeholder="Cleaned 64 answers and removed 3 incomplete ones" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <p className="small muted">AI (Google Gemini) reads your work to check that it covers the task, and it can be wrong. Your group and professor can see any flags. Teammates check photos and private links.</p>
      <ErrorNote message={error} />
      <div className={css.end}>
        <button className="btn primary" disabled={busy} aria-busy={busy}>{busy ? "Submitting" : task.status === "todo" ? "Submit proof" : "Replace proof"}</button>
        <button type="button" className={`btn quiet ${css.cancel}`} onClick={close}>Cancel</button>
      </div>
    </form>
  );
}
