"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { api, getToken, longDate, setToken } from "@/lib/client";
import { box, line } from "@/lib/sketch";
import { PLANTS } from "./shell/plants";
import { StrengthsForm } from "./StrengthsForm";
import { ErrorNote, Loading, Problem, Tag } from "./kit";
import css from "./strengths.module.css";

type Info = { id: string; name: string; deadline: string; locked: boolean; members: string[] };

function Members({ members }: Pick<Info, "members">) {
  return members.map((name, i) => <Tag key={name} person={i % 7 + 1} size="hand">{name}</Tag>);
}

function Door() {
  const tree = PLANTS.tree;
  return <svg aria-hidden="true" viewBox="0 0 260 300" stroke="var(--line-ink)" fill="none" strokeWidth="1.5">
    <rect x="118" y="56" width="121" height="234" fill="var(--light)" />
    <rect x="22" y="76" width="60" height="80" fill="var(--light)" />
    <path d={box(110, 48, 138, 251) + box(22, 76, 60, 80)} />
    <path d={line(52, 76, 52, 156) + line(22, 115, 82, 115) + line(118, 255, 240, 255)} />
    <path d="M119 57L169 78L169 275L118 290Z" fill="var(--ink)" />
    <path d="M129 81L160 94L160 157L129 163ZM129 179L160 175L160 261L129 272Z" stroke="var(--on-ink)" />
    <circle cx="163" cy="168" r="3" fill="var(--light)" />
    <g transform="translate(56 300) scale(2.3)" strokeWidth=".7"><path d={tree.trunk} /><path d={tree.leaf} fill="var(--leaf)" stroke="none" /><path d={tree.lines} /></g>
    {[1,2,3,4].map((n,i) => <rect key={n} x={177+i%2*27} y={110+Math.floor(i/2)*25} width="27" height="25" data-person={n} fill="var(--person)" />)}
  </svg>;
}

export function Join({ token }: { token: string }) {
  return <Visitor key={token} token={token} />;
}

function Visitor({ token }: { token: string }) {
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    let active = true;
    api<Info>(`/api/join/${token}`).then(i => {
      if (active) { setJoined(!!getToken(i.id)); setInfo(i); }
    }).catch((e: Error) => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [token]);

  if (error) return <Problem title="We couldn't open this link">{error}</Problem>;
  if (!info) return <Loading />;
  if (joined) return <div className={css.visitor}>
    <h1>You’ve already joined</h1><p className="lead">{info.name}</p>
    <div className={css.door}><Door /><div><Members members={info.members} /></div></div>
    <div className="bar"><Link className="btn primary" href={`/p/${info.id}`}>Open project</Link></div>
  </div>;
  if (info.locked) return <Problem title="This plan is locked">Everyone in {info.name} has already agreed, so nobody else can join.</Problem>;

  return <div className={css.visitor}>
    <div><h1>Join your group</h1><p className="lead">{info.name}, due {longDate(info.deadline)}.</p></div>
    <div className="row"><Members members={info.members} /> {info.members.length > 1 ? "are" : "is"} already here.</div>
    <StrengthsForm joinToken={token} action="Join project" onSubmit={async (profile_text, f) => {
      try {
        const r = await api<{ id: string; token: string }>(`/api/join/${token}`, { body: { name: f.get("member_name"), profile_text } });
        setToken(r.id, r.token);
        router.push(`/p/${r.id}`);
      } catch (e) {
        if (e instanceof Error && e.message.startsWith("That name is taken")) {
          setTaken(e.message);
          input.current?.focus();
          return false as const;
        }
        throw e;
      }
    }}>
      <div className="field"><label htmlFor="member_name">Your name</label>
        <input ref={input} className="input" id="member_name" name="member_name" required maxLength={60} autoComplete="given-name" onChange={() => setTaken(null)} aria-invalid={!!taken} />
        {taken && <ErrorNote message={taken} />}
      </div>
    </StrengthsForm>
  </div>;
}
