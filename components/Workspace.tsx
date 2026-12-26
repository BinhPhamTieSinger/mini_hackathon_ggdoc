"use client";
import QRCode from "qrcode";
import { type FormEvent, type ReactNode, useCallback, useEffect, useMemo, useState } from "react";
import { api, dayOf, getToken, hoursText, longDate, names, shortDate, timeLeft } from "@/lib/client";
import { BY_LEADER, balance, isOverdue } from "@/lib/rules";
import type { MemberView, Task } from "@/lib/types";
import { Graph } from "./Graph";
import { Icon } from "./icons";
import { StrengthsForm } from "./StrengthsForm";
import { CopyLink, Diff, Dots, ErrorNote, Hours, Loading, Mark, Problem, Proof, STATUS, totalHours } from "./ui";
import { usePolling } from "./usePolling";

type Act = (body: Record<string, unknown>) => Promise<void>;
type Ctx = { p: MemberView; act: Act; nameOf: (id: string | null) => string };

export function Workspace({ id }: { id: string }) {
  const load = useCallback(() => api<MemberView>(`/api/projects/${id}`, { token: getToken(id) }), [id]);
  const { data: p, failure, put } = usePolling(load);
  const act: Act = useCallback(async (body) => put(await api<MemberView>(`/api/projects/${id}`, { token: getToken(id), body })), [id, put]);

  if (!p) {
    if (failure?.status === 401) return <Problem title="You haven't joined on this browser">Open the join link your leader sent. If you joined before, use the same phone or computer and the same browser.</Problem>;
    return failure ? <Problem title="We couldn't open this project">{failure.message}</Problem> : <Loading />;
  }
  const ctx: Ctx = { p, act, nameOf: (m) => p.members.find((x) => x.id === m)?.name ?? "someone" };
  const done = p.tasks.filter((t) => t.status === "done").length;

  return (
    <>
      <div className="stack">
        <h1>{p.name}</h1>
        <p className="facts">
          <span>Due {longDate(p.deadline)}</span><span>{timeLeft(p.deadline)}</span>
          {p.locked_at && <><span>Everyone agreed on {shortDate(dayOf(p.locked_at))}</span><span>{done} of {p.tasks.length} tasks confirmed</span></>}
        </p>
        {p.is_sample && <p className="small muted">Sample project. The people and work here are made up. You&apos;re signed in as {p.me.name}.</p>}
        {failure && <p className="small" role="status">{failure.message} Showing the last version we loaded.</p>}
        <details><summary>Assignment brief</summary><p className="brief muted">{p.brief_text}</p></details>
      </div>
      {p.status === "locked" ? <Progress {...ctx} /> : <Planning {...ctx} />}
    </>
  );
}

/* Before the plan is locked */

function Planning({ p, act, nameOf }: Ctx) {
  const reviewing = p.status === "reviewing";
  const lead = p.members.find((m) => m.is_leader)!;
  return (
    <>
      <Group p={p} act={act} nameOf={nameOf} />
      {!p.me.profile_text && (
        <section className="stack-lg">
          <div className="stack" style={{ gap: 6 }}><h2>Your strengths</h2><p className="muted">The plan uses these to pick tasks that suit you.</p></div>
          <StrengthsForm action="Save my answers" onSubmit={(profile_text) => act({ action: "save_profile", profile_text })} />
        </section>
      )}
      {p.me.is_leader || p.tasks.length > 0 ? <Plan p={p} act={act} nameOf={nameOf} /> : (
        <section className="stack" style={{ gap: 6 }}><h2>Plan</h2><p className="muted prose">{lead.name} will list the tasks and divide them. The plan appears here for you to check.</p></section>
      )}
      {reviewing && <AcceptBar p={p} act={act} nameOf={nameOf} />}
    </>
  );
}

function Group({ p, act }: Ctx) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/j/${p.join_token}`), [p.join_token]);
  const reviewing = p.status === "reviewing";
  return (
    <section className="stack-lg">
      <h2>Group</h2>
      <div className="invite">
        <div className="stack">
          <ul className="list people">
            {p.members.map((m) => {
              const on = reviewing ? m.accepted : m.answered;
              return (
                <li key={m.id}>
                  <span>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}{m.is_leader && <span className="muted">, leader</span>}</span>
                  <span className={`state${on ? " on" : ""}`}>{on && <Icon name="check" />}{reviewing ? (on ? "Accepted" : "Not accepted yet") : on ? "Answered" : "No answers yet"}</span>
                </li>
              );
            })}
          </ul>
          {p.me.profile_text && <MyAnswers p={p} act={act} />}
        </div>
        <div className="stack" style={{ justifyItems: "start" }}>
          {url && <QR text={url} />}
          {url && <CopyLink url={url} label="Copy join link" />}
        </div>
      </div>
    </section>
  );
}

function QR({ text }: { text: string }) {
  const { size, d } = useMemo(() => {
    const m = QRCode.create(text, { errorCorrectionLevel: "M" }).modules;
    let d = "";
    for (let y = 0; y < m.size; y++) for (let x = 0; x < m.size; x++) if (m.get(y, x)) d += `M${x} ${y}h1v1h-1z`;
    return { size: m.size, d };
  }, [text]);
  return <svg className="qr" viewBox={`0 0 ${size} ${size}`} shapeRendering="crispEdges" role="img" aria-label="QR code to join this project"><path d={d} fill="#000" /></svg>;
}

function MyAnswers({ p, act }: Pick<Ctx, "p" | "act">) {
  const [open, setOpen] = useState(false);
  const { run, busy, error } = useRun();
  if (!open) return <div><button type="button" className="btn quiet" onClick={() => setOpen(true)}>Edit my answers</button></div>;
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const profile_text = new FormData(e.currentTarget).get("profile");
    void run(async () => { await act({ action: "save_profile", profile_text }); setOpen(false); });
  };
  return (
    <form className="stack" onSubmit={save}>
      <div className="field"><label htmlFor="profile">My answers</label><textarea className="input" id="profile" name="profile" required maxLength={2000} defaultValue={p.me.profile_text} /></div>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>Save</button><button type="button" className="btn" onClick={() => setOpen(false)}>Cancel</button></div>
    </form>
  );
}

function Plan(ctx: Ctx) {
  const { p, act } = ctx;
  const [adding, setAdding] = useState(false);
  const ai = useRun();
  const [step, setStep] = useState<"list_tasks" | "assign_tasks">("list_tasks");
  const go = (action: "list_tasks" | "assign_tasks") => { setStep(action); void ai.run(() => act({ action })); };
  const lead = p.me.is_leader;
  const has = p.tasks.length > 0;
  const owned = p.tasks.some((t) => t.owner_id);
  const missing = p.members.filter((m) => !m.answered).map((m) => m.name);
  const b = balance(p.members, p.tasks);
  const byDate = [...p.tasks].sort((x, y) => x.due_date.localeCompare(y.due_date));
  const byAI = p.tasks.some((t) => t.reason && t.reason !== BY_LEADER);
  const loose = byDate.filter((t) => !t.owner_id);

  return (
    <section className="stack-lg">
      <div className="stack" style={{ gap: 6 }}>
        <h2>Plan</h2>
        {!has && <p className="muted prose">AI reads the brief and lists the tasks. You check them before anyone gets assigned.</p>}
        {has && !owned && <p className="muted prose">{lead ? "Check the list and fix anything that's off. Then divide the work." : "The leader is checking the task list. Next, the work gets divided."}</p>}
        {owned && <p className="muted prose">{byAI && "AI suggested this plan and can be wrong. "}{lead ? "Change anything that doesn't fit. Every edit resets the acceptances." : "If something doesn't fit, ask your leader to change it before you accept."}</p>}
      </div>

      {owned && !loose.length && (b.fair
        ? <p className="note"><Icon name="check" /><span>The hours are fair. Everyone is within 20% of the average, {hoursText(b.average)}.</span></p>
        : <p className="note strong"><Icon name="alert" /><span>The hours are uneven. {names(b.off.map(ctx.nameOf))} {b.off.length > 1 ? "are" : "is"} more than 20% away from the average, {hoursText(b.average)}. {lead ? "Move a task to even it out." : "Your leader can move a task to even it out."}</span></p>)}

      {lead && missing.length > 0 && <p className="small muted">{names(missing)} {missing.length > 1 ? "haven't" : "hasn't"} answered yet. The plan works better once everyone has.</p>}
      <ErrorNote message={ai.error} onRetry={() => go(step)} />

      {lead && (
        <div className="row">
          {!has && <AIButton primary run={ai} on={step === "list_tasks"} busyText="Reading the brief" onClick={() => go("list_tasks")}>List tasks with AI</AIButton>}
          {has && <AIButton primary={!owned} run={ai} on={step === "assign_tasks"} busyText="Dividing the work" onClick={() => go("assign_tasks")}>{owned ? "Divide again with AI" : "Divide the work with AI"}</AIButton>}
          <button type="button" className="btn" onClick={() => setAdding(true)} disabled={adding}><Icon name="plus" />Add a task</button>
        </div>
      )}
      {adding && <TaskForm {...ctx} close={() => setAdding(false)} />}

      {owned && !loose.length && <Graph members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} />}
      {loose.length > 0 && <div className="owner">{owned && <div className="owner-head"><h3>No owner yet</h3></div>}<ul className="list">{loose.map((t) => <PlanTask key={t.id} {...ctx} task={t} />)}</ul></div>}
      {owned && (
        <div>
          {p.members.map((m) => {
            const mine = byDate.filter((t) => t.owner_id === m.id);
            return (
              <div className="owner" key={m.id}>
                <div className="owner-head"><h3>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}</h3><Hours tasks={mine} plan /><span className="small muted">{totalHours(mine)}</span></div>
                {mine.length ? <ul className="list">{mine.map((t) => <PlanTask key={t.id} {...ctx} task={t} />)}</ul> : <p className="muted">No tasks yet.</p>}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}

function AIButton({ run, on, primary, busyText, onClick, children }: { run: Run; on: boolean; primary: boolean; busyText: string; onClick: () => void; children: ReactNode }) {
  const busy = run.busy && on;
  return <button type="button" className={`btn${primary ? " primary" : ""}`} disabled={run.busy} aria-busy={busy} onClick={onClick}>{busy ? <><Dots />{busyText}</> : children}</button>;
}

function PlanTask({ task: t, ...ctx }: Ctx & { task: Task }) {
  const [open, setOpen] = useState(false);
  if (open) return <li><TaskForm {...ctx} task={t} close={() => setOpen(false)} /></li>;
  return (
    <li className="task">
      <Mark status="todo" />
      <div className="task-main">
        <span className="task-title">{t.title}</span>
        {t.description && <span className="small muted">{t.description}</span>}
        {t.reason && <span className={t.reason === BY_LEADER ? "small muted" : "small"}>{t.reason}</span>}
      </div>
      <div className="task-end">
        <div className="task-side"><span>Due {shortDate(t.due_date)}</span><span>{totalHours([t])}</span></div>
        {ctx.p.me.is_leader && <button type="button" className="btn small" onClick={() => setOpen(true)} aria-label={`Edit ${t.title}`}>Edit</button>}
      </div>
    </li>
  );
}

function TaskForm({ p, act, task, close }: Ctx & { task?: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const f = (name: string) => `${name}-${task?.id ?? "new"}`;
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => { await act({ action: "save_task", task_id: task?.id, ...body }); close(); });
  };
  return (
    <form className="edit" onSubmit={save} aria-label={task ? `Edit ${task.title}` : "New task"}>
      <div className="field"><label htmlFor={f("title")}>Task</label><input className="input" id={f("title")} name="title" required maxLength={140} defaultValue={task?.title} autoFocus /></div>
      <div className="field"><label htmlFor={f("desc")}>Description <span className="muted">Optional</span></label><input className="input" id={f("desc")} name="description" maxLength={1000} defaultValue={task?.description} /></div>
      <div className="pair">
        <div className="field"><label htmlFor={f("owner")}>Owner</label>
          <select className="input" id={f("owner")} name="owner_id" defaultValue={task?.owner_id ?? ""}><option value="">No owner yet</option>{p.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></div>
        <div className="field"><label htmlFor={f("hours")}>Estimated hours</label><input className="input" id={f("hours")} name="estimated_hours" type="number" inputMode="decimal" min="0.5" max="40" step="0.5" required defaultValue={task?.estimated_hours ?? 2} /></div>
        <div className="field"><label htmlFor={f("due")}>Due</label><input className="input" id={f("due")} name="due_date" type="date" required max={p.deadline} defaultValue={task?.due_date ?? p.deadline} /></div>
      </div>
      <ErrorNote message={error} />
      <div className="row">
        <button className="btn primary" disabled={busy}>Save task</button>
        <button type="button" className="btn" onClick={close}>Cancel</button>
        {task && <button type="button" className="btn quiet" style={{ margin: "0 0 0 auto" }} disabled={busy} onClick={() => run(() => act({ action: "delete_task", task_id: task.id }))}>Delete task</button>}
      </div>
    </form>
  );
}

function AcceptBar({ p, act }: Ctx) {
  const { run, busy, error } = useRun();
  const me = p.members.find((m) => m.id === p.me.id)!;
  const waiting = p.members.filter((m) => !m.accepted && m.id !== me.id).map((m) => m.name);
  const count = p.members.length - waiting.length - (me.accepted ? 0 : 1);
  const alone = p.members.length < 2;
  return (
    <div className="bar">
      <ErrorNote message={error} />
      <div className="row between">
        <span aria-live="polite">{alone ? "Invite at least one teammate to continue." : me.accepted ? `You accepted. Waiting for ${names(waiting)}.` : `${count} of ${p.members.length} accepted`}</span>
        {!me.accepted && !alone && <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => act({ action: "accept", plan_version: p.plan_version }))}>Accept plan</button>}
      </div>
    </div>
  );
}

/* After the plan is locked */

function Progress(ctx: Ctx) {
  const { p, nameOf } = ctx;
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/v/${p.view_token}`), [p.view_token]);
  const check = p.tasks.filter((t) => t.status === "submitted" && t.owner_id !== p.me.id);
  const people = [...p.members].sort((a, b) => Number(b.id === p.me.id) - Number(a.id === p.me.id));
  return (
    <>
      <section aria-label="Activity"><Graph members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} fill /></section>
      {check.length > 0 && (
        <section className="stack-lg">
          <div className="stack" style={{ gap: 6 }}><h2>Check a teammate&apos;s work</h2><p className="muted prose">Open the proof before you confirm. Your name appears next to it.</p></div>
          <ul className="list">{check.map((t) => <WorkTask key={t.id} {...ctx} task={t} owner={nameOf(t.owner_id)} />)}</ul>
        </section>
      )}
      <section className="stack-lg">
        <h2>Tasks</h2>
        <div>
          {people.map((m) => {
            const mine = p.tasks.filter((t) => t.owner_id === m.id).sort((a, b) => a.due_date.localeCompare(b.due_date));
            return (
              <div className="owner" key={m.id}>
                <div className="owner-head"><h3>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}</h3><Hours tasks={mine} /><Diff tasks={mine} /></div>
                <ul className="list">{mine.map((t) => <WorkTask key={t.id} {...ctx} task={t} />)}</ul>
              </div>
            );
          })}
        </div>
      </section>
      <section className="stack">
        <div className="stack" style={{ gap: 6 }}><h2>Professor link</h2><p className="muted prose">Anyone with this link can see tasks, owners, proof and dates. They can&apos;t change anything, and they never see your strengths answers.</p></div>
        <div className="row">{url && <CopyLink url={url} label="Copy professor link" />}<a className="btn" href={`/v/${p.view_token}`} target="_blank" rel="noopener"><Icon name="out" />Open it</a></div>
      </section>
    </>
  );
}

function WorkTask({ p, act, nameOf, task: t, owner }: Ctx & { task: Task; owner?: string }) {
  const [adding, setAdding] = useState(false);
  const { run, busy, error } = useRun();
  const mine = t.owner_id === p.me.id;
  const late = isOverdue(t);
  return (
    <li className="task">
      <Mark status={t.status} late={late} />
      <div className="task-main">
        <span className="task-title">{t.title}</span>
        {owner && <span className="small muted">{owner}</span>}
        {t.description && <span className="small muted">{t.description}</span>}
      </div>
      <div className="task-side"><span className={late ? "minus" : undefined}>{late ? "Overdue since" : "Due"} {shortDate(t.due_date)}</span><span>{totalHours([t])}</span></div>
      <div className="task-more" style={{ marginTop: t.proof_value || owner ? 8 : 0 }}>
        {t.proof_value ? (owner || t.status === "done" || mine ? <Proof task={t} nameOf={nameOf} /> : <span className="small muted">{STATUS[t.status]}</span>) : !mine && <span className="small muted">{STATUS[t.status]}</span>}
        {owner && (
          <div className="row">
            <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => act({ action: "confirm", task_id: t.id }))}><Icon name="check" />Confirm</button>
            <button type="button" className="btn" disabled={busy} onClick={() => run(() => act({ action: "return", task_id: t.id }))}>Return for fixes</button>
          </div>
        )}
        {mine && t.status === "todo" && (adding ? <ProofForm act={act} task={t} close={() => setAdding(false)} /> : <div><button type="button" className="btn" onClick={() => setAdding(true)} aria-label={`Add proof for ${t.title}`}>Add proof</button></div>)}
        <ErrorNote message={error} />
      </div>
    </li>
  );
}

function ProofForm({ act, task, close }: { act: Act; task: Task; close: () => void }) {
  const [type, setType] = useState<"link" | "text">("link");
  const { run, busy, error } = useRun();
  const id = `proof-${task.id}`;
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const proof_value = new FormData(e.currentTarget).get("proof");
    void run(async () => { await act({ action: "submit_proof", task_id: task.id, proof_type: type, proof_value }); close(); });
  };
  return (
    <form className="edit" onSubmit={send}>
      <fieldset><legend className="sr">Type of proof</legend>
        <div className="chips" style={{ marginTop: 0 }}>
          {(["link", "text"] as const).map((k) => <label className="chip" key={k}><input type="radio" name="type" checked={type === k} onChange={() => setType(k)} /><span>{k === "link" ? "Link" : "Text"}</span></label>)}
        </div>
      </fieldset>
      <div className="field">
        <label htmlFor={id}>{type === "link" ? "Link to the finished work" : "What you finished"}</label>
        {type === "link" ? <input key="link" className="input" id={id} name="proof" type="url" required maxLength={2000} placeholder="https://" /> : <textarea key="text" className="input" id={id} name="proof" required maxLength={2000} style={{ minHeight: 96 }} />}
      </div>
      <p className="small muted">A teammate has to confirm it. Your professor can see it too.</p>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>Submit proof</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  );
}

type Run = { run: (job: () => Promise<void>) => Promise<void>; busy: boolean; error: string | null };
function useRun(): Run {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (job: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try { await job(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, []);
  return { run, busy, error };
}
