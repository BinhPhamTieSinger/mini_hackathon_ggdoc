"use client";
import { type FormEvent, useId, useState } from "react";
import { ErrorNote, Note, useRun } from "@/components/kit";
import { addDays, hoursText, shortDate } from "@/lib/client";
import { isOn, LIMITS, maxPartners, offerHours, team, today } from "@/lib/rules";
import { line } from "@/lib/sketch";
import type { Task } from "@/lib/types";
import type { Ctx } from "./ctx";
import css from "./work.module.css";

type Kind = "move" | "join";
export type Draft = { kind: Kind; from: string; to: string; due_date: string | null };

/** Someone who only shares the task hands over their own part, and the due date stays. */
export const giverOf = (p: Ctx["p"], t: Task) => (p.me.is_leader || t.owner_id === p.me.id ? t.owner_id! : p.me.id);

/** Hands a task to someone who can do it, or shares it. They have to say yes first. */
export function OfferForm({ p, act, task: t, close, onSent, onDraft }: Ctx & { task: Task; close: () => void; onSent?: (to: string) => void; onDraft?: (d: Draft) => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const from = giverOf(p, t);
  const whole = from === t.owner_id;
  const room = t.partner_ids.length < maxPartners(p.members.length);
  // Once there's proof, only a full move is left.
  const only = t.status !== "todo";
  const late = t.due_date < today();
  const soon = addDays(today(), 2);
  const [kind, setKind] = useState<Kind>("move");
  const [to, setTo] = useState("");
  const [due, setDue] = useState(late ? (soon < p.deadline ? soon : p.deadline) : t.due_date);
  const free = (k: Kind) => p.members.filter((m) => (k === "join" || !whole || t.partner_ids.length > 1 ? !isOn(t, m.id) : m.id !== t.owner_id));
  const name = p.members.find((m) => m.id === to)?.name;
  const self = to === p.me.id;
  const tell = (k: Kind, who: string, when: string) => onDraft?.({ kind: k, from, to: who, due_date: k === "move" && whole ? when : null });
  const choose = (k: Kind) => {
    const who = free(k).some((m) => m.id === to) ? to : "";
    setKind(k);
    setTo(who);
    tell(k, who, due);
  };
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => { await act({ action: "offer_task", task_id: t.id, ...body }); onSent?.(to); close(); });
  };
  return (
    <form className={css.form} onSubmit={send}>
      {only ? (
        <>
          <Note icon="alert">{t.status === "done" ? "This task is already confirmed. " : ""}Moving it starts the task again for the new owner. What was handed in stays on record.</Note>
          <input type="hidden" name="kind" value="move" />
        </>
      ) : (
        <fieldset className={css.ways}>
          <legend className="label" style={{ marginBottom: 8 }}>What do you need?</legend>
          <label className={css.level}><input className="choice" type="radio" name="kind" value="move" checked={kind === "move"} onChange={() => choose("move")} /><span><b>Someone else does it</b><span className="small muted">They take over {!whole ? "your part" : t.partner_ids.length ? "the owner's part" : "the task"}, worth {hoursText(offerHours(t, "", "move", from))}.</span></span></label>
          <label className={css.level}><input className="choice" type="radio" name="kind" value="join" disabled={!room} checked={kind === "join"} onChange={() => choose("join")} /><span><b>Do it together</b><span className="small muted">{room ? `Each person gets ${hoursText(offerHours(t, "", "join"))}.` : "Someone has to stay off this task to check it."}</span></span></label>
        </fieldset>
      )}
      <div className={css.pair}>
        <div className="field"><label htmlFor={`${id}w`}>Who?</label>
          <select className="input" id={`${id}w`} name="to" required value={to} onChange={(e) => { setTo(e.target.value); tell(kind, e.target.value, due); }}>
            <option value="" disabled>Choose someone</option>
            {free(kind).map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === p.me.id ? " (you)" : ""}</option>)}
          </select></div>
        {kind === "move" && whole && <div className="field"><label htmlFor={`${id}d`}>Due</label><input className="input" id={`${id}d`} name="due_date" type="date" required min={late ? today() : undefined} max={p.deadline} value={due} onChange={(e) => { setDue(e.target.value); tell(kind, to, e.target.value); }} /></div>}
      </div>
      {kind === "move" && <div className="field"><label htmlFor={`${id}r`}>Why is it moving?</label><textarea className="input" id={`${id}r`} name="reason" required maxLength={LIMITS.note} placeholder="Minh did this part instead" /></div>}
      <p className="small muted">{self ? "You take it over right away." : `Nothing changes until ${name ? `${name} says` : "they say"} yes.`}{kind === "move" && " Your professor can see the move and the reason."}</p>
      <ErrorNote message={error} />
      <div className={css.end}><button className="btn primary" disabled={busy} aria-busy={busy}>{self ? "Take it over" : "Ask"}</button><button type="button" className={`btn quiet ${css.cancel}`} onClick={close}>Cancel</button></div>
    </form>
  );
}

/** Whose hours they are now, and whose they would be after a yes. */
export function HoursSplit({ p, nameOf, colorOf, task: t, draft }: Pick<Ctx, "p" | "nameOf" | "colorOf"> & { task: Task; draft: Draft }) {
  const { kind, from, to, due_date } = draft;
  const now = team(t);
  const next = to ? [...now.filter((id) => id !== to && (kind === "join" || id !== from)), to] : [];
  const mine = to === p.me.id;
  const bar = (people: string[]) => (
    <div className={css.hours}>{people.map((id) => <div key={id} className={css.part} data-person={colorOf(id)}><span>{nameOf(id)}</span><span>{hoursText(t.estimated_hours / people.length)}</span></div>)}</div>
  );
  return (
    <div className={css.split}>
      {bar(now)}
      {to ? (
        <div className={`${css.split} enter`} key={`${kind}${to}`}>
          <p className="hand">If {mine ? "you agree" : `${nameOf(to)} agrees`}</p>
          {bar(next)}
          <div className={css.total}>
            <svg width="12" height="26" viewBox="0 0 12 26" aria-hidden="true"><circle cx="5" cy="3" r="2.4" fill="var(--line-pencil)" /><path d={line(5, 4, 8, 24, { seed: 3, over: 0, bow: 3 })} fill="none" stroke="var(--line-pencil)" strokeWidth="1.4" strokeLinecap="round" /></svg>
            <span className="hand">Still {hoursText(t.estimated_hours)} in total</span>
          </div>
          <p className="muted">{kind === "join" ? "The due date stays the same. Another teammate will check the proof."
            : `${mine ? "You" : nameOf(to)} ${next.length === 1 ? (mine ? "take all" : "takes all") : mine ? "get" : "gets"} ${hoursText(offerHours(t, to, kind, from))}. ${due_date && due_date !== t.due_date ? `The new due date is ${shortDate(due_date)}.` : "The due date stays the same."}`}</p>
        </div>
      ) : <p className="muted">Choose someone to see how the hours change.</p>}
    </div>
  );
}
