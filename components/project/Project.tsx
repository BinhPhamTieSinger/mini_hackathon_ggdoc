"use client";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import { type ComponentType, useCallback, useEffect, useMemo, useState } from "react";
import { api, claimKey, forgetToken, getToken } from "@/lib/client";
import { nowLine } from "@/lib/now";
import { type Part, partOf, startPart, storeys } from "@/lib/parts";
import { colorIn } from "@/lib/people";
import { namer } from "@/lib/rules";
import type { MemberView } from "@/lib/types";
import { Loading, Note, Problem } from "../kit";
import { Shell } from "../shell/Shell";
import { usePolling } from "../usePolling";
import type { Act, Ctx } from "./ctx";

const loading = () => <Loading />;
const PAGES: Record<Part, ComponentType<Ctx>> = {
  create: dynamic(() => import("../parts/Create"), { loading }), join: dynamic(() => import("../parts/Join"), { loading }),
  divide: dynamic(() => import("../parts/Divide"), { loading }), agree: dynamic(() => import("../parts/Agree"), { loading }),
  work: dynamic(() => import("../parts/Work"), { loading }), professor: dynamic(() => import("../parts/ProfessorShare"), { loading }),
};

export function Project({ id }: { id: string }) {
  // In a sample project you can try being each person. The server allows it nowhere else.
  const [as, setAs] = useState<string | null>(null);
  const token = useCallback(() => (as ? `${getToken(id)}~${as}` : getToken(id)), [id, as]);
  const [taken, setTaken] = useState(false);
  const load = useCallback(() => {
    if (claimKey(id)) setTaken(true);
    return api<MemberView>(`/api/projects/${id}`, { token: token() }).catch((e) => {
      // A key that doesn't work, such as a link copied halfway, must not stand in the way of the right one.
      if (!as && e.status === 401) forgetToken(id);
      throw e;
    });
  }, [id, as, token]);
  const { data: p, failure, put } = usePolling(load);
  const act: Act = useCallback(async (body) => {
    const next = await api<MemberView>(`/api/projects/${id}${body instanceof FormData ? "/files" : ""}`, { token: token(), body });
    put(next);
    return next;
  }, [id, put, token]);

  const query = useSearchParams();
  const raw = query.get("part"), asked = partOf(raw), view = query.get("view");
  const href = useCallback((part: Part, v?: string) => `/p/${id}?part=${part}${v ? `&view=${v}` : ""}`, [id]);
  const go = useCallback((part: Part, v?: string) => {
    const same = new URLSearchParams(location.search).get("part") === part;
    history.pushState(null, "", href(part, v));
    if (!same) window.scrollTo(0, 0);
  }, [href]);
  const floors = useMemo(() => (p ? storeys(p) : []), [p]);
  const part = p && (asked && floors.find((f) => f.key === asked)?.open ? asked : startPart(p));
  // Written into the address, so the page stays put when the project moves on.
  useEffect(() => { if (part && part !== raw) history.replaceState(null, "", href(part, (part === asked && view) || undefined)); }, [part, raw, asked, view, href]);

  // Someone the leader removed no longer sees the group's work, even if it was already on screen.
  if (!p || !part || failure?.status === 401) {
    if (failure?.status === 401) return <Problem title="You haven't joined on this browser">Open the join link your leader sent. If you joined before, use the same browser, or open your private link from it.</Problem>;
    return failure ? <Problem title="We couldn't open this project">{failure.message}</Problem> : <Loading />;
  }
  const ctx: Ctx = { p, act, nameOf: namer(p.members), colorOf: colorIn(p.members), href, go, view };
  const Now = PAGES[part];
  return (
    <Shell part={part} floors={floors} href={href} go={go} facts={{ name: p.name, deadline: p.deadline, me: p.me.name, now: nowLine(p) }}
      extra={p.is_sample && (
        <div className="stack" style={{ gap: 10, marginTop: 24, maxWidth: 290 }}>
          <p className="small muted">Sample project. The people and work are made up. Switch person to see what each of them can do.</p>
          <div className="seg" role="group" aria-label="See the project as">
            {p.members.map((m) => <button key={m.id} type="button" style={{ paddingInline: 11 }} aria-pressed={m.id === p.me.id} onClick={() => setAs(m.id)}>{m.name}</button>)}
          </div>
          <a className="link small" href={`/v/${p.view_token}`} target="_blank" rel="noopener">See it as the professor</a>
        </div>
      )}>
      {failure && <p className="small" role="status">{failure.message} Showing the last version we loaded.</p>}
      {taken && <Note icon="alert">That private link belongs to someone else in this group. You&apos;re still signed in here as {p.me.name}.</Note>}
      <Now key={`${p.me.id}${part}`} {...ctx} />
    </Shell>
  );
}
