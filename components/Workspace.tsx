"use client";
import QRCode from "qrcode";
import { type FormEvent, type ReactNode, useCallback, useEffect, useId, useMemo, useState } from "react";
import { api, dayOf, getToken, hoursText, longDate, names, shortDate, timeLeft } from "@/lib/client";
import { ordered } from "@/lib/layout";
import { docId } from "@/lib/doc";
import { BY_LEADER, WORDS_PER_HOUR, balance, canBeStrong, checksNeeded, countWords, isOverdue, splitProblem, thinness, today } from "@/lib/rules";
import type { MemberView, Task } from "@/lib/types";
import { Icon } from "./icons";
import { StrengthsForm } from "./StrengthsForm";
import { CopyLink, Diff, Dots, ErrorNote, Hours, Loading, Mark, Problem, Proof, QUALITY, STATE, Sheet, thinText, totalHours } from "./ui";
import { usePolling } from "./usePolling";
import { TaskFacts, Views } from "./Views";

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
          <StrengthsForm joinToken={p.join_token} action="Save my answers" onSubmit={(profile_text) => act({ action: "save_profile", profile_text })} />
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
  const [removing, setRemoving] = useState<string | null>(null);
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
              if (removing === m.id) return <li key={m.id}><RemoveMember act={act} member={m} close={() => setRemoving(null)} /></li>;
              return (
                <li key={m.id}>
                  <span>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}{m.is_leader && <span className="muted">, leader</span>}</span>
                  <span className={`state${on ? " on" : ""}`}>{on && <Icon name="check" />}{reviewing ? (on ? "Accepted" : "Not accepted yet") : on ? "Answered" : "No answers yet"}
                    {p.me.is_leader && !m.is_leader && <button type="button" className="btn quiet small" style={{ margin: "0 -10px 0 0" }} onClick={() => setRemoving(m.id)} aria-label={`Remove ${m.name}`}>Remove</button>}
                  </span>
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

/** Keeps one person who never answers from blocking everyone else. */
function RemoveMember({ act, member, close }: { act: Act; member: { id: string; name: string }; close: () => void }) {
  const { run, busy, error } = useRun();
  return (
    <div className="stack" style={{ gap: 10, paddingBlock: 6 }}>
      <p>Remove {member.name}? Their tasks go back to the list, and everyone accepts the new plan.</p>
      <ErrorNote message={error} />
      <div className="row">
        <button type="button" className="btn primary" disabled={busy} onClick={() => run(async () => { await act({ action: "remove_member", member_id: member.id }); close(); })}>Remove {member.name}</button>
        <button type="button" className="btn" onClick={close}>Keep</button>
      </div>
    </div>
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
  const rowsOf = (list: Task[]) => ordered(list).map((r) => ({ task: r.task as Task, sub: r.depth === 1 }));
  const byAI = p.tasks.some((t) => t.reason && t.reason !== BY_LEADER);
  const loose = p.tasks.filter((t) => !t.owner_id);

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
          <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add a task</button>
        </div>
      )}
      {adding && <Sheet label="New task" close={() => setAdding(false)}><TaskForm {...ctx} close={() => setAdding(false)} /></Sheet>}

      {has && (
        <Views
          name={p.name} members={p.members} tasks={p.tasks} events={p.events} created_at={p.created_at} deadline={p.deadline}
          tabs={["map", "timeline", "list", "history"]} detail={(id) => <TaskPanel {...ctx} id={id} />}
          list={<div>
            {loose.length > 0 && <div className="owner">{owned && <div className="owner-head"><h3>No owner yet</h3></div>}<ul className="list">{rowsOf(loose).map((r) => <PlanTask key={r.task.id} {...ctx} {...r} />)}</ul></div>}
            {owned && p.members.map((m) => {
              const mine = p.tasks.filter((t) => t.owner_id === m.id);
              return (
                <div className="owner" key={m.id}>
                  <div className="owner-head"><h3>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}</h3><Hours tasks={mine} plan /><span className="small muted">{totalHours(mine)}</span></div>
                  {mine.length ? <ul className="list">{rowsOf(mine).map((r) => <PlanTask key={r.task.id} {...ctx} {...r} />)}</ul> : <p className="muted">No tasks yet.</p>}
                </div>
              );
            })}
          </div>}
        />
      )}
    </section>
  );
}

function AIButton({ run, on, primary, busyText, onClick, children }: { run: Run; on: boolean; primary: boolean; busyText: string; onClick: () => void; children: ReactNode }) {
  const busy = run.busy && on;
  return <button type="button" className={`btn${primary ? " primary" : ""}`} disabled={run.busy} aria-busy={busy} onClick={onClick}>{busy ? <><Dots />{busyText}</> : children}</button>;
}

const Reason = ({ task: t }: { task: Task }) => (t.reason ? <span className={t.reason === BY_LEADER ? "small muted" : "small"}>{t.reason}</span> : null);

function PlanTask({ task: t, sub, ...ctx }: Ctx & { task: Task; sub: boolean }) {
  const [open, setOpen] = useState(false);
  if (open) return <li><TaskForm {...ctx} task={t} close={() => setOpen(false)} /></li>;
  return (
    <li className={`task${sub ? " sub" : ""}`}>
      <Mark task={t} />
      <div className="task-main">
        <span className="task-title">{t.title}</span>
        {t.description && <span className="small muted">{t.description}</span>}
        <Reason task={t} />
      </div>
      <div className="task-end">
        <div className="task-side"><span>Due {shortDate(t.due_date)}</span><span>{totalHours([t])}</span></div>
        {ctx.p.me.is_leader && <button type="button" className="btn small" onClick={() => setOpen(true)} aria-label={`Edit ${t.title}`}>Edit</button>}
      </div>
    </li>
  );
}

/** Used before the lock to change anything, and after it to add work that turned up later. */
function TaskForm({ p, act, task, parent, close }: Ctx & { task?: Task; parent?: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const locked = !!p.locked_at;
  const { hours } = balance(p.members, p.tasks);
  const subs = p.tasks.filter((t) => t.parent_id === task?.id).length;
  const mains = p.tasks.filter((t) => !t.parent_id && t.id !== task?.id);
  const save = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => { await act({ action: "save_task", task_id: task?.id, ...body }); close(); });
  };
  return (
    <form className="edit" onSubmit={save} aria-label={task ? `Edit ${task.title}` : parent ? "New subtask" : "New task"}>
      <h3>{task ? "Edit task" : parent ? `New subtask of ${parent.title}` : "New task"}</h3>
      <div className="field"><label htmlFor={`${id}t`}>Name</label><input className="input" id={`${id}t`} name="title" required maxLength={140} defaultValue={task?.title} autoFocus /></div>
      <div className="field"><label htmlFor={`${id}d`}>Description <span className="muted">Optional</span></label><textarea className="input" id={`${id}d`} name="description" maxLength={1000} defaultValue={task?.description} style={{ minHeight: 76 }} /></div>
      {parent ? <input type="hidden" name="parent_id" value={parent.id} /> : !subs && mains.length > 0 && (
        <div className="field"><label htmlFor={`${id}p`}>Part of</label>
          <select className="input" id={`${id}p`} name="parent_id" defaultValue={task?.parent_id ?? ""}><option value="">Nothing, it&apos;s a main task</option>{mains.map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</select></div>
      )}
      <div className="pair">
        <div className="field"><label htmlFor={`${id}o`}>Owner</label>
          <select className="input" id={`${id}o`} name="owner_id" required={locked} defaultValue={task?.owner_id ?? parent?.owner_id ?? ""}><option value="">{locked ? "Choose someone" : "No owner yet"}</option>{p.members.map((m) => <option key={m.id} value={m.id}>{m.name}, has {hoursText(hours.get(m.id)!)}</option>)}</select></div>
        <div className="field"><label htmlFor={`${id}h`}>Estimated hours</label><input className="input" id={`${id}h`} name="estimated_hours" type="number" inputMode="decimal" min="0.5" max="40" step="0.5" required defaultValue={task?.estimated_hours ?? (parent ? 1 : 2)} /></div>
      </div>
      <div className="pair">
        <div className="field"><label htmlFor={`${id}s`}>Start</label><input className="input" id={`${id}s`} name="start_date" type="date" required max={p.deadline} defaultValue={task?.start_date ?? (today() < p.deadline ? today() : p.deadline)} /></div>
        <div className="field"><label htmlFor={`${id}e`}>Due</label><input className="input" id={`${id}e`} name="due_date" type="date" required min={locked ? today() : undefined} max={p.deadline} defaultValue={task?.due_date ?? parent?.due_date ?? p.deadline} /></div>
      </div>
      {locked && <p className="small muted">It counts once the owner agrees to it. Tasks everyone already agreed to stay the same.</p>}
      <ErrorNote message={error} />
      <div className="row">
        <button className="btn primary" disabled={busy}>{task ? "Save task" : parent ? "Add subtask" : "Add task"}</button>
        <button type="button" className="btn" onClick={close}>Cancel</button>
        {task && <button type="button" className="btn quiet" style={{ margin: "0 0 0 auto" }} disabled={busy} onClick={() => run(async () => { await act({ action: "delete_task", task_id: task.id }); close(); })}>{subs ? `Delete with ${subs} subtask${subs > 1 ? "s" : ""}` : "Delete task"}</button>}
      </div>
    </form>
  );
}

/** What opens when someone picks a task on the map or timeline. */
function TaskPanel({ id, ...ctx }: Ctx & { id: string }) {
  const { p } = ctx;
  const [form, setForm] = useState<"edit" | "sub" | null>(null);
  const t = p.tasks.find((x) => x.id === id)!;
  if (form) return <TaskForm {...ctx} task={form === "edit" ? t : undefined} parent={form === "sub" ? t : undefined} close={() => setForm(null)} />;
  const editable = p.me.is_leader && (!p.locked_at || t.pending);
  const splittable = !splitProblem(p, p.me, t);
  return (
    <div className="stack-lg">
      <TaskFacts task={t} tasks={p.tasks} members={p.members} />
      {!p.locked_at && <Reason task={t} />}
      {p.locked_at && <TaskActions {...ctx} task={t} />}
      {splittable && <SplitTask act={ctx.act} task={t} />}
      {p.me.is_leader && (
        <div className="row">
          {!t.parent_id && <button type="button" className="btn" onClick={() => setForm("sub")}><Icon name="plus" />Add a subtask</button>}
          {editable && <button type="button" className="btn" onClick={() => setForm("edit")}>Edit</button>}
        </div>
      )}
    </div>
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

function SplitTask({ act, task }: { act: Act; task: Task }) {
  const { run, busy, error } = useRun();
  return (
    <div className="stack" style={{ gap: 8 }}>
      <ErrorNote message={error} />
      <div><button type="button" className="btn" disabled={busy} aria-busy={busy} onClick={() => run(() => act({ action: "split_task", task_id: task.id }))}>{busy ? <><Dots />Splitting</> : "Split into subtasks with AI"}</button></div>
      <p className="small muted">The {hoursText(task.estimated_hours)} stay the same, shared between 2 to 4 steps for the same person.</p>
    </div>
  );
}

function Progress(ctx: Ctx) {
  const { p, nameOf } = ctx;
  const [url, setUrl] = useState("");
  const [adding, setAdding] = useState(false);
  useEffect(() => setUrl(`${location.origin}/v/${p.view_token}`), [p.view_token]);
  const asked = p.tasks.filter((t) => t.pending && t.owner_id === p.me.id);
  const check = p.tasks.filter((t) => t.status === "submitted" && t.owner_id !== p.me.id && !t.checks.some((c) => c.by === p.me.id));
  const loose = p.tasks.filter((t) => !t.owner_id);
  const people = [...p.members].sort((a, b) => Number(b.id === p.me.id) - Number(a.id === p.me.id));
  return (
    <>
      {asked.length > 0 && (
        <section className="stack-lg">
          <div className="stack" style={{ gap: 6 }}><h2>New for you</h2><p className="muted prose">Your leader added this after everyone agreed on the plan. It only counts if you say yes.</p></div>
          <ul className="list">{asked.map((t) => <WorkTask key={t.id} {...ctx} task={t} />)}</ul>
        </section>
      )}
      <section aria-label="Project">
        <Views
          name={p.name} members={p.members} tasks={p.tasks} events={p.events} created_at={p.created_at} deadline={p.deadline}
          tabs={["map", "timeline", "activity", "history", "list"]} detail={(id) => <TaskPanel {...ctx} id={id} />}
          tools={p.me.is_leader && <button type="button" className="btn" onClick={() => setAdding(true)}><Icon name="plus" />Add a task</button>}
          list={<div>
            {loose.length > 0 && <div className="owner"><div className="owner-head"><h3>No owner yet</h3></div><ul className="list">{loose.map((t) => <WorkTask key={t.id} {...ctx} task={t} />)}</ul></div>}
            {people.map((m) => {
              const mine = p.tasks.filter((t) => t.owner_id === m.id);
              return (
                <div className="owner" key={m.id}>
                  <div className="owner-head"><h3>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}</h3><Hours tasks={mine} /><Diff tasks={mine} /></div>
                  <ul className="list">{ordered(mine).map((r) => <WorkTask key={r.task.id} {...ctx} task={r.task as Task} sub={r.depth === 1} />)}</ul>
                </div>
              );
            })}
          </div>}
        />
      </section>
      {adding && <Sheet label="New task" close={() => setAdding(false)}><TaskForm {...ctx} close={() => setAdding(false)} /></Sheet>}
      {check.length > 0 && (
        <section className="stack-lg">
          <div className="stack" style={{ gap: 6 }}><h2>Check a teammate&apos;s work</h2><p className="muted prose">Open the proof before you confirm. Your name and your rating appear next to it.</p></div>
          <ul className="list">{check.map((t) => <WorkTask key={t.id} {...ctx} task={t} owner={nameOf(t.owner_id)} />)}</ul>
        </section>
      )}
      <section className="stack">
        <div className="stack" style={{ gap: 6 }}><h2>Professor link</h2><p className="muted prose">Anyone with this link can see tasks, owners, proof, ratings and history. They can&apos;t change anything, and they never see your strengths answers.</p></div>
        <div className="row">{url && <CopyLink url={url} label="Copy professor link" />}<a className="btn" href={`/v/${p.view_token}`} target="_blank" rel="noopener"><Icon name="out" />Open it</a></div>
      </section>
    </>
  );
}

function WorkTask({ task: t, owner, sub, ...ctx }: Ctx & { task: Task; owner?: string; sub?: boolean }) {
  const late = isOverdue(t);
  return (
    <li className={`task${sub ? " sub" : ""}`}>
      <Mark task={t} />
      <div className="task-main">
        <span className="task-title">{t.title}</span>
        {owner && <span className="small muted">{owner}</span>}
        {t.description && <span className="small muted">{t.description}</span>}
      </div>
      <div className="task-side"><span className={late ? "minus" : undefined}>{late ? "Overdue since" : "Due"} {shortDate(t.due_date)}</span><span>{totalHours([t])}</span></div>
      <div className="task-more"><TaskActions {...ctx} task={t} /></div>
    </li>
  );
}

/** Everything this person can do with a task right now, after the plan is locked. */
function TaskActions({ p, act, nameOf, task: t }: Ctx & { task: Task }) {
  const [form, setForm] = useState<"proof" | "confirm" | "fix" | null>(null);
  const { run, busy, error } = useRun();
  const mine = t.owner_id === p.me.id;
  const done = () => setForm(null);

  if (t.pending) {
    if (!mine) return <p className="small muted">{t.owner_id ? `Waiting for ${nameOf(t.owner_id)} to agree.` : "Nobody has taken this yet. The leader can choose someone."}</p>;
    return (
      <div className="stack">
        <ErrorNote message={error} />
        <div className="row">
          <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => act({ action: "agree_task", task_id: t.id }))}><Icon name="check" />Agree</button>
          <button type="button" className="btn" disabled={busy} onClick={() => run(() => act({ action: "decline_task", task_id: t.id }))}>Decline</button>
        </div>
      </div>
    );
  }
  return (
    <div className="stack">
      {t.proof_value && <Proof task={t} nameOf={nameOf} />}
      {t.status === "todo" && t.review_note && <p className="note"><Icon name="alert" /><span>Sent back: {t.review_note}</span></p>}
      {t.status === "todo" && !mine && <p className="small muted">{STATE[isOverdue(t) ? "late" : "todo"]}</p>}
      {t.status === "todo" && mine && (form === "proof" ? <ProofForm act={act} task={t} close={done} /> : <div><button type="button" className="btn" onClick={() => setForm("proof")} aria-label={`Add proof for ${t.title}`}>Add proof</button></div>)}
      {t.status === "submitted" && !mine && (t.checks.some((c) => c.by === p.me.id) ? <p className="small muted">You checked this. One more teammate has to check it too.</p> : form === "confirm" ? <ConfirmForm act={act} task={t} members={p.members.length} close={done} /> : form === "fix" ? <FixForm act={act} task={t} close={done} /> : (
        <div className="row">
          <button type="button" className="btn primary" onClick={() => setForm("confirm")}><Icon name="check" />Confirm</button>
          <button type="button" className="btn" onClick={() => setForm("fix")}>Return for fixes</button>
        </div>
      ))}
    </div>
  );
}

const LEVELS = ["", "The work is done, but the proof says little.", "The proof shows the finished work.", "Anyone could check it: a link and an explanation."];

function ConfirmForm({ act, task, members, close }: { act: Act; task: Task; members: number; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const strong = canBeStrong(task);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(() => act({ action: "confirm", task_id: task.id, quality: form.get("quality"), note: form.get("note") }));
  };
  const thin = thinText(task);
  if (thin) return (
    <form className="edit" onSubmit={send}>
      <p className="note"><Icon name="alert" /><span>This proof is thin: {thin}. {checksNeeded(members) > 1 ? "Two teammates have to check it, and it" : "It"} counts as basic. Your name and what you write appear next to it.</span></p>
      <div className="field"><label htmlFor={id}>What did you open, and what did you see?</label><textarea className="input" id={id} name="note" required maxLength={300} autoFocus style={{ minHeight: 76 }} placeholder="Opened the report. The results section is finished." /></div>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>The work is done</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  );
  return (
    <form className="edit" onSubmit={send}>
      <fieldset className="levels">
        <legend className="label">How well does the proof show the work?</legend>
        {[1, 2, 3].map((n) => (
          <label key={n} className="level">
            <input type="radio" name="quality" value={n} required disabled={n === 3 && !strong} />
            <span><b>{QUALITY[n]}</b><span className="small muted">{n === 3 && !strong ? "Needs both a link and an explanation." : LEVELS[n]}</span></span>
          </label>
        ))}
      </fieldset>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>Confirm task</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  );
}

function FixForm({ act, task, close }: { act: Act; task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const note = new FormData(e.currentTarget).get("note");
    void run(() => act({ action: "return", task_id: task.id, note }));
  };
  return (
    <form className="edit" onSubmit={send}>
      <div className="field"><label htmlFor={id}>What needs fixing?</label><input className="input" id={id} name="note" required maxLength={300} autoFocus placeholder="The second chart has no labels" /></div>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>Send back</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  );
}

function ProofForm({ act, task, close }: { act: Act; task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const url = link.trim();
  const isDoc = !!docId(url);
  // Tell the owner while they can still fix it, not after a teammate sends it back.
  const thin = (url || note.trim()) && !isDoc
    ? thinness({ estimated_hours: task.estimated_hours, proof_type: url ? "link" : "text", proof_value: url || note, proof_note: url ? note : null, proof_words: null })
    : null;
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => { await act({ action: "submit_proof", task_id: task.id, ...body }); close(); });
  };
  return (
    <form className="edit" onSubmit={send}>
      <div className="field"><label htmlFor={`${id}l`}>Link to the finished work</label><input className="input" id={`${id}l`} name="proof_link" type="url" maxLength={2000} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} /></div>
      <div className="field"><label htmlFor={`${id}n`}>What did you do?</label><textarea className="input" id={`${id}n`} name="proof_note" maxLength={2000} style={{ minHeight: 96 }} placeholder="Cleaned 64 answers and removed 3 incomplete ones" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      {thin ? (
        <p className="note"><Icon name="alert" /><span>{thin.kind === "link" ? "Say what you did, so others know what to look for." : `That's ${countWords(note)} of about ${thin.need} words for ${hoursText(task.estimated_hours)} of work. Write more, or add a link to the work.`} You can submit it like this, but it will be marked as thin proof.</span></p>
      ) : isDoc ? (
        <p className="small muted">We count the words in the doc, so set it to &quot;Anyone with the link can view&quot;. For {hoursText(task.estimated_hours)} of work we expect at least {Math.ceil(task.estimated_hours * WORDS_PER_HOUR.doc)}.</p>
      ) : <p className="small muted">Fill in both for strong proof. A teammate rates it, and your professor can see it.</p>}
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
