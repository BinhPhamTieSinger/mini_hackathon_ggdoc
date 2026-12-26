"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { api, getToken, longDate, names, setToken } from "@/lib/client";
import { StrengthsForm } from "./StrengthsForm";
import { Loading, Problem } from "./ui";

type Info = { id: string; name: string; deadline: string; locked: boolean; members: string[] };

export function Join({ token }: { token: string }) {
  const router = useRouter();
  const [info, setInfo] = useState<Info | null>(null);
  const [joined, setJoined] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Info>(`/api/join/${token}`).then((i) => { setInfo(i); setJoined(!!getToken(i.id)); }, (e: Error) => setError(e.message));
  }, [token]);

  if (error) return <Problem title="We couldn't open this link">{error}</Problem>;
  if (!info) return <Loading />;
  if (joined) return <div className="center"><h1>You&apos;ve already joined</h1><Link className="btn primary" href={`/p/${info.id}`}>Open {info.name}</Link></div>;
  if (info.locked) return <Problem title="This plan is locked">Everyone in {info.name} has already agreed, so nobody else can join.</Problem>;

  return (
    <>
      <div className="stack">
        <h1>Join {info.name}</h1>
        <p className="muted">Due {longDate(info.deadline)}. {names(info.members)} {info.members.length > 1 ? "are" : "is"} already here.</p>
      </div>
      <StrengthsForm joinToken={token} action="Join project" onSubmit={async (profile_text, f) => {
        const r = await api<{ id: string; token: string }>(`/api/join/${token}`, { body: { name: f.get("member_name"), profile_text } });
        setToken(r.id, r.token);
        router.push(`/p/${r.id}`);
      }}>
        <div className="field"><label htmlFor="member_name">Your name</label><input className="input" id="member_name" name="member_name" required maxLength={60} autoComplete="given-name" /></div>
      </StrengthsForm>
    </>
  );
}
