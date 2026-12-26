"use client";
import type { ReactNode } from "react";
import { Icon, QUALITY, Quality, Tag, TaskMark, stateText } from "@/components/kit";
import { hoursText, names, shortDate, stamp } from "@/lib/client";
import type { Person } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { type Flag, flagsOf, namer, team } from "@/lib/rules";
import type { ProfessorTask, ProofFile, ProofType } from "@/lib/types";
import css from "./views.module.css";

type NameOf = (id: string | null) => string;
type ColorOf = (id: string | null | undefined) => number;

/** Who owns a task, its hours and dates, what it belongs to and what belongs to it. */
export function TaskDetails({ task: t, tasks, members }: { task: ProfessorTask; tasks: ProfessorTask[]; members: Person[] }) {
  const parent = tasks.find((x) => x.id === t.parent_id);
  const subs = tasks.filter((x) => x.parent_id === t.id);
  const nameOf = namer(members), colorOf = colorIn(members);
  const who = (id: string | null) => (id ? <Tag person={colorOf(id)}>{nameOf(id)}</Tag> : "No owner yet");
  return (
    <div className={css.facts}>
      <p className={css.state}>
        {t.status === "done" && t.quality
          ? <><Quality value={t.quality} /><span>Confirmed with {QUALITY[t.quality]} proof</span></>
          : <><TaskMark task={t} person={colorOf(t.owner_id)} /><span>{stateText(t)}</span></>}
      </p>
      {t.description && <p className="muted">{t.description}</p>}
      <dl className={css.dl}>
        <div><dt>Owner</dt><dd>{who(t.owner_id)}</dd></div>
        <div><dt>Time</dt><dd>{hoursText(t.estimated_hours)}</dd></div>
        <div><dt>Dates</dt><dd>{shortDate(t.start_date)} to {shortDate(t.due_date)}</dd></div>
        {parent && <div><dt>Part of</dt><dd>{parent.title}</dd></div>}
      </dl>
      <SharedBy task={t} nameOf={nameOf} />
      {subs.length > 0 && (
        <div className={css.block}>
          <h3>Subtasks</h3>
          <ul className={css.block}>
            {subs.map((s) => (
              <li key={s.id} className={css.sub}><TaskMark task={s} person={colorOf(s.owner_id)} /><span>{s.title} <span className="muted">{s.owner_id ? nameOf(s.owner_id) : "No owner yet"}</span></span></li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const sizeText = (n: number) => (n < 1_000_000 ? `${Math.max(1, Math.round(n / 1000))} KB` : `${(n / 1_000_000).toFixed(1)} MB`);

/** The work itself: a link, a photo you can see, a file you can open, or a written note. */
function Work({ type, value, file }: { type: ProofType; value: string; file: ProofFile | null }) {
  if (type === "text") return <p className={css.quote}>“{value}”</p>;
  if (type === "link" || !file) return <a className={css.url} href={value} target="_blank" rel="noopener noreferrer nofollow"><Icon name="link" size={18} /><span>{value}</span></a>;
  const url = `/api/files/${value}`;
  return (
    <a className={css.upload} href={url} target="_blank" rel="noopener">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {file.type.startsWith("image/") ? <img src={url} alt="" loading="lazy" /> : <Icon name="file" />}
      <span>{file.name} <small className="muted">{sizeText(file.size)}</small></span>
    </a>
  );
}

const AI_SAYS = { ok: "Checked by AI. It covers the task. AI can be wrong.", unsure: "AI couldn't tell, so a teammate decides.", failed: "AI didn't check this one.", flag: "", unread: "" };

/** Overdue is left out where the due date already says it. */
const storyFlags = (t: ProfessorTask): Flag[] => flagsOf(t).filter((f) => f.kind !== "overdue");

/** Whether there is anything beyond the proof itself that a list has to show under a task. */
export const hasStory = (t: ProfessorTask) =>
  storyFlags(t).length > 0 || t.checks.length > 0 || !!t.reply || t.moves.length > 0 || t.ai_check?.result === "flag" || t.ai_check?.result === "unsure";

/** Flags, AI's note, the owner's reply, checks and earlier owners. */
export function Story({ task, nameOf, colorOf }: { task: ProfessorTask; nameOf: NameOf; colorOf?: ColorOf }) {
  const flags = storyFlags(task);
  const ai = task.ai_check;
  const tag = (id: string | null): ReactNode => <Tag person={colorOf?.(id) ?? 0}>{nameOf(id)}</Tag>;
  return (
    <>
      {flags.length > 0 && (
        <ul className={css.flags}>
          {flags.map((f) => {
            const [head, ...rest] = f.text.split(": ");
            return <li key={f.kind}><b className={f.kind === "late" ? "red" : undefined}>{head}</b>{rest.length > 0 && <span className="small muted">{rest.join(": ")}</span>}</li>;
          })}
        </ul>
      )}
      {ai && (AI_SAYS[ai.result] || ai.note) && <p className="small muted">{AI_SAYS[ai.result] || `AI noticed: ${ai.note} AI can be wrong.`}</p>}
      {task.reply && (
        <blockquote className={css.entry}>
          <p className={css.by}>{tag(task.reply.by ?? task.owner_id)}<span className="small muted">replied, {stamp(task.reply.at)}</span></p>
          <p>{task.reply.text}</p>
        </blockquote>
      )}
      {task.checks.length > 0 && (
        <div className={css.checks}>
          <h3>{task.checks.length > 1 ? "Two teammates checked it" : "One teammate checked it"}</h3>
          {task.checks.map((c) => (
            <div key={c.by} className={css.entry}>
              <p className={css.by}>{tag(c.by)}<span className="small muted">{stamp(c.at)}</span></p>
              <p>{c.note}</p>
            </div>
          ))}
        </div>
      )}
      {task.moves.map((x, i) => (
        <div key={i} className={css.moved}>
          <p><b>{x.kind === "move" ? `Moved from ${nameOf(x.from)} to ${nameOf(x.to)}` : `${nameOf(x.to)} joined ${nameOf(x.from)}`}</b></p>
          <p className="small muted">Asked by {nameOf(x.by)}, {stamp(x.at)}. It was due {shortDate(x.old_due_date)}.</p>
          {x.reason && <p className="small">Reason: {x.reason}</p>}
          {x.kind === "move" && (x.old_proof ? (
            <div className={css.block}>
              <p className="small muted">What {nameOf(x.from)} had handed in, {stamp(x.old_proof.submitted_at)}{x.old_proof.confirmed ? ", already confirmed" : ""}:</p>
              <Work type={x.old_proof.type} value={x.old_proof.value} file={x.old_proof.file} />
              {x.old_proof.note && <p className="small">{x.old_proof.note}</p>}
            </div>
          ) : <p className="small muted">{nameOf(x.from)} hadn&apos;t handed in anything.</p>)}
        </div>
      ))}
    </>
  );
}

const onRecord = (t: ProfessorTask) => !!(t.proof_value || storyFlags(t).length || t.reply || t.moves.length || t.checks.length);

/** Proof, checks, AI's note, the owner's reply, flags and earlier owners. Shows nothing when there is nothing on record. */
export function ProofBlock({ task, nameOf, colorOf }: { task: ProfessorTask; nameOf: NameOf; colorOf?: ColorOf }) {
  if (!onRecord(task)) return null;
  return (
    <div className={css.proof}>
      {task.proof_value && (
        <div className={css.block}>
          <p className="small muted">Proof added{task.submitted_at ? ` ${stamp(task.submitted_at)}` : ""}{task.proof_type !== "text" && task.proof_words !== null ? `, with ${task.proof_words.toLocaleString("en-US")} words` : ""}</p>
          <Work type={task.proof_type!} value={task.proof_value} file={task.proof_file} />
          {task.proof_note && <p>{task.proof_note}</p>}
          <p className="small muted">{task.confirmed_at ? `Confirmed by ${nameOf(task.confirmed_by)}, ${stamp(task.confirmed_at)}.` : "Not confirmed yet."}</p>
        </div>
      )}
      <Story task={task} nameOf={nameOf} colorOf={colorOf} />
    </div>
  );
}

/** "Shared by Lan and Minh, 1 h each." Nothing for a task with one owner. */
export function SharedBy({ task: t, nameOf }: { task: ProfessorTask; nameOf: NameOf }) {
  const all = team(t);
  return all.length > 1 ? <span className="small muted">Shared by {names(all.map(nameOf))}, {hoursText(t.estimated_hours / all.length)} each</span> : null;
}

/** A task as anyone may see it, without buttons that change it. The title belongs to whatever opens it. */
export function TaskCard({ task, tasks, members }: { task: ProfessorTask; tasks: ProfessorTask[]; members: Person[] }) {
  return (
    <div className={css.card}>
      <TaskDetails task={task} tasks={tasks} members={members} />
      <ProofBlock task={task} nameOf={namer(members)} colorOf={colorIn(members)} />
    </div>
  );
}
