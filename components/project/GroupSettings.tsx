"use client";
import { type FormEvent, useEffect, useId, useState } from "react";
import { CopyButton, ErrorNote, Tag, useRun } from "@/components/kit";
import { getToken, names } from "@/lib/client";
import { today, votesNeeded } from "@/lib/rules";
import type { Ctx } from "./ctx";
import css from "./work.module.css";

/** Who leads the group, the deadline, and the way back in from another device. */
export function GroupSettings(ctx: Ctx) {
  const { p } = ctx;
  return (
    <div className={css.page}>
      <Leader {...ctx} />
      <div className="stack" style={{ gap: 40 }}>
        {p.me.is_leader && <section className="stack"><h2>Change the deadline</h2><Deadline key={p.deadline} {...ctx} /></section>}
        {!p.is_sample && <section className="card stack"><h2>Your private link</h2><MyLink p={p} /></section>}
      </div>
    </div>
  );
}

/** For a leader who stopped answering. Everyone sees who voted for whom, like everything else here. */
function Leader({ p, act, nameOf, colorOf }: Ctx) {
  const { run, busy, error } = useRun();
  const lead = p.members.find((m) => m.is_leader)!;
  const mine = p.leader_votes.find((v) => v.by === p.me.id)?.for;
  const need = votesNeeded(p.members.length);
  const vote = (member_id: string | null) => run(() => act({ action: "vote_leader", member_id }));
  if (p.members.length < 2) return null;
  return (
    <section className="stack">
      <h2>Group leader</h2>
      <div className="row" style={{ gap: 8 }}><Tag person={colorOf(lead.id)} size="hand">{lead.name}</Tag><span className="muted">{lead.id === p.me.id ? "You lead this group." : "leads this group."}</span></div>
      <h3>Choose a new leader</h3>
      <p className="muted prose">{need} of {p.members.length} people have to vote for the same person. The new leader has to vote for themselves, too.</p>
      <ErrorNote message={error} />
      <ul className={css.votes}>
        {p.members.filter((m) => !m.is_leader).map((m) => {
          const from = p.leader_votes.filter((v) => v.for === m.id).map((v) => v.by);
          const me = m.id === p.me.id;
          return (
            <li key={m.id}>
              <div className={css.voter}>
                <Tag person={colorOf(m.id)} size="hand">{m.name}</Tag>
                <span className="small muted">{me && "You. "}{from.length ? `${from.length} of ${need} votes from ${names(from.map(nameOf))}.` : "No votes"}{from.length > 0 && !from.includes(m.id) && (me ? " You have to agree too." : ` ${m.name} has to agree too.`)}</span>
              </div>
              {mine === m.id
                ? <button type="button" className="btn" disabled={busy} onClick={() => vote(null)} aria-label={`Take back your vote for ${me ? "yourself" : m.name}`}>Take back</button>
                : <button type="button" className="btn" disabled={busy} onClick={() => vote(m.id)} aria-label={`Vote for ${me ? "yourself" : m.name}`}>{me && from.length ? "Agree to lead" : "Vote"}</button>}
            </li>
          );
        })}
      </ul>
      <p className="hand">Everyone in the group can see who voted for whom.</p>
    </section>
  );
}

export function Deadline({ p, act }: Pick<Ctx, "p" | "act">) {
  const { run, busy, error } = useRun();
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const deadline = new FormData(e.currentTarget).get("deadline");
    void run(() => act({ action: "set_deadline", deadline }));
  };
  return (
    <div className="stack">
      <p className="muted prose">{p.locked_at ? "You can extend the project deadline. Each task keeps its own due date." : "Everyone has to accept the plan again after this."}</p>
      <form className={css.date} onSubmit={send}>
        <div className="field"><label htmlFor={id}>New deadline</label><input className="input" id={id} name="deadline" type="date" required min={p.locked_at ? p.deadline : today()} defaultValue={p.deadline} /></div>
        <button className="btn primary" disabled={busy} aria-busy={busy}>Save</button>
      </form>
      <ErrorNote message={error} />
    </div>
  );
}

/** Access lives in one browser. This link is how someone moves to another one, or gets back in. */
export function MyLink({ p }: Pick<Ctx, "p">) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/p/${p.id}#me=${getToken(p.id)}`), [p.id]);
  return (
    <div className="stack">
      <p className="muted prose">Open it on another phone or computer to continue. Save it somewhere safe, because without it you can&apos;t get back in if you lose this browser.</p>
      <div className={css.secret}>
        <input className={`input ${css.dots}`} readOnly tabIndex={-1} aria-hidden="true" value="••••••••••••••••" />
        {url && <CopyButton url={url} label="Copy my private link" />}
      </div>
      <p className="red strong">Keep this private. Anyone with this link can act as you.</p>
    </div>
  );
}
