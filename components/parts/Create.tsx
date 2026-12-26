"use client";
import { useSyncExternalStore } from "react";
import { LIMITS, today } from "@/lib/rules";
import { Deadline } from "@/components/project/GroupSettings";
import type { Ctx } from "@/components/project/ctx";
import { CopyButton, QR } from "../kit";
import css from "./start.module.css";

const subscribe = () => () => {};
export function useJoinUrl(token: string) {
  return useSyncExternalStore(subscribe, () => `${location.origin}/j/${token}`, () => "");
}

export default function Create({ p, go, act }: Ctx) {
  const url = useJoinUrl(p.join_token);
  const locked = p.status === "locked";
  const full = p.members.length >= LIMITS.members;
  const answered = !!p.me.profile_text;
  return <div className="stack enter-each">
    <div className={css.head}>
      <h1>{locked || full ? p.name : "Your project is ready to join"}</h1>
      <p className="lead">{locked ? "Everyone has agreed to the plan, so nobody else can join." : full ? "Your group is full. Everyone can still update their answers until the plan is locked." : "Send this link to your group, or let them scan the code. Everyone adds their name and answers a few short questions."}</p>
    </div>
    <div className={`${css.columns} ${css.ready}`}>
      <div className={`stack ${css.invitation}`}>
        {!locked && !full && url && <>
          <div className={css.code}><QR text={url} size={320} /><span className="hand">Nobody needs an account</span></div>
          <div className={css.share}>
            <input className="input small" aria-label="Join link" readOnly value={url} onFocus={e => e.target.select()} />
            <CopyButton url={url} label="Copy join link" />
            {!answered && <div className={css.mobile}><button className="btn quiet" onClick={() => go("join")}>See who has joined</button></div>}
          </div>
        </>}
        <div className="row">
          <div className="bar"><button className="btn primary" onClick={() => go("join", locked || answered ? undefined : "strengths")}>{locked || answered ? "See who has joined" : "Add your own strengths"}</button></div>
          {!locked && !answered && <div className={full ? undefined : css.desktop}><button className="btn quiet" onClick={() => go("join")}>See who has joined</button></div>}
        </div>
      </div>
      <div className="stack">
        <section className="card stack"><h2>Assignment brief</h2><p className="brief">{p.brief_text}</p></section>
        {!locked && p.me.is_leader && <details open={p.deadline < today()}><summary>Change the deadline</summary><div style={{ marginTop: 8 }}><Deadline key={p.deadline} p={p} act={act} /></div></details>}
      </div>
    </div>
  </div>;
}
