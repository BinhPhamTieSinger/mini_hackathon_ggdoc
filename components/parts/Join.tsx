"use client";
import { useEffect, useRef, useState } from "react";
import type { Ctx } from "@/components/project/ctx";
import { MyLink } from "@/components/project/GroupSettings";
import { LIMITS } from "@/lib/rules";
import { Word } from "@/lib/people";
import { StrengthsForm } from "../StrengthsForm";
import { CopyButton, ErrorNote, Pop, QR, Tag, useRun } from "../kit";
import { FloorPlan } from "../draw/FloorPlan";
import { useJoinUrl } from "./Create";
import css from "./start.module.css";

function Answers({ p, act, editing, setEditing }: Pick<Ctx, "p" | "act"> & { editing: boolean; setEditing: (value: boolean) => void }) {
  const { run, busy, error, clear } = useRun();
  return <section className="card stack">
    <h2>Your answers</h2>
    {editing && p.status !== "locked" ? <form className="stack" onSubmit={e => {
      e.preventDefault();
      const profile_text = new FormData(e.currentTarget).get("profile");
      void run(async () => { await act({ action: "save_profile", profile_text }); setEditing(false); });
    }}>
      <textarea className="input" name="profile" aria-label="My answers" required maxLength={LIMITS.profile} defaultValue={p.me.profile_text} rows={12} />
      <p className="small muted">This doesn’t clear anyone’s acceptance.</p>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy} aria-busy={busy}>Save my answers</button>
        <button className="btn quiet" type="button" disabled={busy} onClick={() => { clear(); setEditing(false); }}>Cancel</button></div>
    </form> : <>
      <p className="brief">{p.me.profile_text}</p>
      {p.status !== "locked" && <div><button className="btn quiet" onClick={() => setEditing(true)}>Edit my answers</button></div>}
    </>}
  </section>;
}

function People({ p, act, colorOf }: Pick<Ctx, "p" | "act" | "colorOf">) {
  const { run, busy, error, clear } = useRun();
  return <details>
    <summary>Group members</summary>
    <ul>{p.members.map(m => <li key={m.id} className="row between" style={{ minHeight: 48 }}>
      <span><Tag person={colorOf(m.id)}>{m.name}</Tag>{m.id === p.me.id && " (you)"}{m.is_leader && ", leader"}</span>
      <span className="small">{p.status === "reviewing" ? m.accepted ? "Accepted" : "Not accepted yet" : m.answered ? "Answered" : "No answers yet"}</span>
      {p.status !== "locked" && p.me.is_leader && !m.is_leader && <Pop title={`Remove ${m.name}?`} onOpenChange={clear} trigger={<button className="btn small quiet" aria-label={`Remove ${m.name}`}>Remove</button>}>
        {close => <>
          <p>Their tasks go back to the list, and everyone accepts the new plan.</p>
          <ErrorNote message={error} />
          <div className="pop-end"><button className="btn primary" disabled={busy} aria-busy={busy} onClick={() => run(async () => { await act({ action: "remove_member", member_id: m.id }); close(); })}>Remove {m.name}</button><button className="btn" disabled={busy} onClick={close}>Keep</button></div>
        </>}
      </Pop>}
    </li>)}</ul>
  </details>;
}

export default function Join({ p, act, go, view, colorOf }: Ctx) {
  const [editing, setEditing] = useState(false);
  const url = useJoinUrl(p.join_token);
  const locked = p.status === "locked";
  const count = p.members.length;
  const canJoin = !locked && count < LIMITS.members;
  const showForm = !locked && !p.me.profile_text;
  const form = useRef<HTMLElement>(null);
  useEffect(() => {
    if (view === "strengths" && showForm) form.current?.focus();
  }, [view, showForm]);
  const next = locked ? "tick" : p.status === "reviewing" ? "agree" : "divide";
  return <div className="stack enter-each">
    <div className={css.head}>
      <h1>{count === 1 ? "Just you so far" : canJoin ? `${Word(count)} of you so far` : `${Word(count)} of you in the group`}</h1>
      <p className="lead">{locked ? "Everyone has accepted the plan. Your answers are now locked." : "Everyone gets a room of the same size. What you’re good at decides which tasks go into it, not how many hours."}</p>
    </div>
    <div className={css.columns}>
      <div className="stack">
        <FloorPlan members={p.members} tasks={[]} look="rooms" size="small" notes={Object.fromEntries(p.members.map(m => [m.id, m.answered ? "Answered" : "No answers yet"]))} extraRoom={canJoin ? "A room of the same size" : undefined} />
        <People p={p} act={act} colorOf={colorOf} />
      </div>
      <div className="stack">
        {p.me.profile_text && <Answers p={p} act={act} editing={editing} setEditing={setEditing} />}
        {canJoin && !editing && url && <section className={css.invite}>
          <div><h2>Still missing someone?</h2><p className="muted">Send them the link, or let them scan the code.</p></div>
          <QR text={url} size={228} />
          <CopyButton url={url} label="Copy join link" />
        </section>}
        {!p.is_sample && <details><summary>Continue on another phone or computer</summary><div style={{ marginTop: 8 }}><MyLink p={p} /></div></details>}
      </div>
    </div>
    {showForm ? <section className={css.strengths} ref={form} tabIndex={-1}>
      <h2>Your strengths</h2>
      <StrengthsForm joinToken={p.join_token} action="Save my answers" onSubmit={async profile_text => { await act({ action: "save_profile", profile_text }); }} />
    </section> : editing && !locked ? null : <div className={`bar ${css.next}`}><button className="btn primary" onClick={() => go(next)}>{locked ? "See the work" : next === "agree" ? "Review the plan" : p.me.is_leader ? "Divide the work" : "See the plan"}</button></div>}
  </div>;
}
