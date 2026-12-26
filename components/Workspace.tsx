"use client";
import QRCode from "qrcode";
import { type FormEvent, Fragment, type ReactNode, useCallback, useEffect, useId, useMemo, useState } from "react";
import { addDays, api, claimKey, dayOf, forgetToken, getToken, hoursText, longDate, names, shortDate, timeLeft } from "@/lib/client";
import { ordered } from "@/lib/layout";
import { docId } from "@/lib/doc";
import { AI_ID, BY_LEADER, WORDS_PER_HOUR, balance, LIMITS, canBeStrong, canReplace, checksNeeded, deleteProblem, flagsOf, isOn, isOverdue, maxPartners, namer, offerHours, reviewProblem, sharesOf, splitProblem, team, today, versionOf, votesNeeded } from "@/lib/rules";
import { shrinkPhoto } from "@/lib/photo";
import type { MemberView, Task } from "@/lib/types";
import { Icon } from "./icons";
import { StrengthsForm } from "./StrengthsForm";
import { CopyLink, Diff, Dots, ErrorNote, Hours, Loading, Mark, Problem, Proof, QUALITY, STATE, SharedBy, Sheet, totalHours } from "./ui";
import { usePolling } from "./usePolling";
import { TaskFacts, Views } from "./Views";

type Act = (body: Record<string, unknown> | FormData) => Promise<MemberView>;
type Ctx = { p: MemberView; act: Act; nameOf: (id: string | null) => string };

export function Workspace({ id }: { id: string }) {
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

  if (!p) {
    if (failure?.status === 401) return <Problem title="You haven't joined on this browser">Open the join link your leader sent. If you joined before, use the same browser, or open your private link from it.</Problem>;
    return failure ? <Problem title="We couldn't open this project">{failure.message}</Problem> : <Loading />;
  }
  const ctx: Ctx = { p, act, nameOf: namer(p.members) };
  const done = p.tasks.filter((t) => t.status === "done").length;

  return (
    <>
      <div className="stack">
        <h1>{p.name}</h1>
        <p className="facts">
          <span>Due {longDate(p.deadline)}</span><span>{timeLeft(p.deadline)}</span>
          {p.locked_at && <><span>Everyone agreed on {shortDate(dayOf(p.locked_at))}</span><span>{done} of {p.tasks.length} tasks confirmed</span></>}
        </p>
        {p.is_sample && (
          <div className="stack" style={{ gap: 8 }}>
            <p className="small muted">Sample project. The people and work are made up. Switch person to see what each of them can do.</p>
            <div className="row">
              <div className="seg" role="group" aria-label="See the project as">
                {p.members.map((m) => <button key={m.id} type="button" aria-pressed={m.id === p.me.id} onClick={() => setAs(m.id)}>{m.name}</button>)}
              </div>
              <a className="btn" href={`/v/${p.view_token}`} target="_blank" rel="noopener"><Icon name="out" />Professor</a>
            </div>
          </div>
        )}
        {failure && <p className="small" role="status">{failure.message} Showing the last version we loaded.</p>}
        {taken && <p className="note"><Icon name="alert" /><span>That private link belongs to someone else in this group. You&apos;re still signed in here as {p.me.name}.</span></p>}
        {p.me.is_leader && <Deadline key={p.deadline} p={p} act={act} />}
        <details><summary>Assignment brief</summary><p className="brief muted">{p.brief_text}</p></details>
      </div>
      <Fragment key={p.me.id}>{p.status === "locked" ? <Progress {...ctx} /> : <Planning {...ctx} />}</Fragment>
    </>
  );
}

function Deadline({ p, act }: { p: MemberView; act: Act }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const deadline = new FormData(e.currentTarget).get("deadline");
    void run(() => act({ action: "set_deadline", deadline }));
  };
  return (
    <details>
      <summary>Change the deadline</summary>
      <form className="stack" style={{ gap: 12, marginTop: 12 }} onSubmit={send}>
        <label className="small muted" htmlFor={id}>{p.locked_at ? "Got an extension? The deadline can move later. Tasks keep their own due dates." : "Everyone has to accept the plan again after this."}</label>
        <div className="row"><input className="input" style={{ width: "auto" }} id={id} name="deadline" type="date" required min={p.locked_at ? p.deadline : today()} defaultValue={p.deadline} /><button className="btn" disabled={busy}>Save</button></div>
        <ErrorNote message={error} />
      </form>
    </details>
  );
}

/** For a leader who stopped answering. Everyone sees who voted for whom, like everything else here. */
function Leader({ p, act, nameOf }: Ctx) {
  const { run, busy, error } = useRun();
  const lead = p.members.find((m) => m.is_leader)!;
  const mine = p.leader_votes.find((v) => v.by === p.me.id)?.for;
  const need = votesNeeded(p.members.length);
  const vote = (member_id: string | null) => run(() => act({ action: "vote_leader", member_id }));
  if (p.members.length < 2) return null;
  return (
    <section className="stack" id="leader">
      <div className="stack" style={{ gap: 6 }}>
        <h2>Group leader</h2>
        <p className="muted prose">{lead.id === p.me.id ? "You lead this group. You" : `${lead.name} leads this group. They`} can add tasks, move work and change the deadline.</p>
      </div>
      <details open={p.leader_votes.length > 0 || undefined}>
        <summary>Choose a new leader</summary>
        <div className="stack" style={{ gap: 12, marginTop: 12 }}>
          <p className="small muted">{need} of {p.members.length} people have to vote for the same person, and that person has to be one of them.</p>
          <ErrorNote message={error} />
          <ul className="votes">
            {p.members.filter((m) => !m.is_leader).map((m) => {
              const from = p.leader_votes.filter((v) => v.for === m.id).map((v) => v.by);
              const me = m.id === p.me.id;
              return (
                <li key={m.id}>
                  <div className="stack" style={{ gap: 2 }}>
                    <span>{m.name}{me && <span className="muted"> (you)</span>}</span>
                    <span className="small muted">{from.length ? `${from.length} of ${need} votes: ${names(from.map(nameOf))}` : "No votes"}{from.length > 0 && !from.includes(m.id) && (me ? ". You have to agree too." : `. ${m.name} has to agree too.`)}</span>
                  </div>
                  {mine === m.id
                    ? <button type="button" className="btn small" disabled={busy} onClick={() => vote(null)} aria-label={`Take back your vote for ${me ? "yourself" : m.name}`}>Take back</button>
                    : <button type="button" className="btn small" disabled={busy} onClick={() => vote(m.id)} aria-label={`Vote for ${me ? "yourself" : m.name}`}>{me && from.length ? "Agree to lead" : "Vote"}</button>}
                </li>
              );
            })}
          </ul>
        </div>
      </details>
    </section>
  );
}

/** Access lives in one browser. This link is how someone moves to another one, or gets back in. */
function MyLink({ p }: { p: MemberView }) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/p/${p.id}#me=${getToken(p.id)}`), [p.id]);
  if (p.is_sample) return null;
  return (
    <section className="stack">
      <div className="stack" style={{ gap: 6 }}><h2>Your private link</h2><p className="muted prose">Open it to continue on another phone or computer. Save it somewhere safe, because without it you can&apos;t get back in if you lose this browser. Don&apos;t share it: whoever has it can act as you.</p></div>
      <div className="row">{url && <CopyLink url={url} label="Copy my private link" />}</div>
    </section>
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
          <StrengthsForm joinToken={p.join_token} action="Save my answers" onSubmit={async (profile_text) => void (await act({ action: "save_profile", profile_text }))} />
        </section>
      )}
      {p.me.is_leader || p.tasks.length > 0 ? <Plan p={p} act={act} nameOf={nameOf} /> : (
        <section className="stack" style={{ gap: 6 }}><h2>Plan</h2><p className="muted prose">{lead.name} will list the tasks and divide them. The plan appears here for you to check.</p></section>
      )}
      <MyLink p={p} />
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
              const mine = p.tasks.filter((t) => isOn(t, m.id));
              const share = sharesOf(p.tasks, m.id);
              return (
                <div className="owner" key={m.id}>
                  <div className="owner-head"><h3>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}</h3><Hours tasks={share} plan /><span className="small muted">{totalHours(share)}</span></div>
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

const Reason = ({ task: t }: { task: Task }) => (t.reason ? (
  <>
    <span className={t.reason === BY_LEADER ? "small muted" : "small"}>{t.reason}</span>
    {t.because && t.reason !== BY_LEADER && <span className="small muted">You wrote: <mark className="found">{t.because.quote}</mark></span>}
  </>
) : null);

function PlanTask({ task: t, sub, ...ctx }: Ctx & { task: Task; sub: boolean }) {
  const [open, setOpen] = useState(false);
  if (open) return <li><TaskForm {...ctx} task={t} close={() => setOpen(false)} /></li>;
  return (
    <li className={`task${sub ? " sub" : ""}`}>
      <Mark task={t} />
      <div className="task-main">
        <span className="task-title">{t.title}</span>
        {t.description && <span className="small muted">{t.description}</span>}
        <SharedBy task={t} nameOf={ctx.nameOf} />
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
    const data = new FormData(e.currentTarget);
    const body = { ...Object.fromEntries(data), partner_ids: data.getAll("partner") };
    void run(async () => { await act({ action: "save_task", task_id: task?.id, ...body }); close(); });
  };
  const [owner, setOwner] = useState(task?.owner_id ?? parent?.owner_id ?? "");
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
          <select className="input" id={`${id}o`} name="owner_id" required={locked} value={owner} onChange={(e) => setOwner(e.target.value)}><option value="">{locked ? "Choose someone" : "No owner yet"}</option>{p.members.map((m) => <option key={m.id} value={m.id}>{m.name}, has {hoursText(hours.get(m.id)!)}</option>)}</select></div>
        <div className="field"><label htmlFor={`${id}h`}>Estimated hours</label><input className="input" id={`${id}h`} name="estimated_hours" type="number" inputMode="decimal" min="0.5" max="40" step="0.5" required defaultValue={task?.estimated_hours ?? (parent ? 1 : 2)} /></div>
      </div>
      {!locked && owner && maxPartners(p.members.length) > 0 && (
        <fieldset>
          <legend className="label">Shared with <span className="muted">Optional</span></legend>
          <div className="chips">{p.members.filter((m) => m.id !== owner).map((m) => <label className="chip" key={m.id}><input type="checkbox" name="partner" value={m.id} defaultChecked={task?.partner_ids.includes(m.id)} /><span>{m.name}</span></label>)}</div>
          <p className="small muted" style={{ marginTop: 6 }}>The hours are split evenly. Someone has to stay off the task to check it.</p>
        </fieldset>
      )}
      <div className="pair">
        <div className="field"><label htmlFor={`${id}s`}>Start</label><input className="input" id={`${id}s`} name="start_date" type="date" required max={p.deadline} defaultValue={task?.start_date ?? (today() < p.deadline ? today() : p.deadline)} /></div>
        <div className="field"><label htmlFor={`${id}e`}>Due</label><input className="input" id={`${id}e`} name="due_date" type="date" required min={locked ? today() : undefined} max={p.deadline} defaultValue={task?.due_date ?? parent?.due_date ?? p.deadline} /></div>
      </div>
      {locked && <p className="small muted">It counts once the owner agrees to it. To share it, ask someone once it's agreed.</p>}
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
  const [form, setForm] = useState<"edit" | "sub" | "delete" | null>(null);
  const t = p.tasks.find((x) => x.id === id)!;
  if (form === "edit" || form === "sub") return <TaskForm {...ctx} task={form === "edit" ? t : undefined} parent={form === "sub" ? t : undefined} close={() => setForm(null)} />;
  const editable = p.me.is_leader && (!p.locked_at || t.pending);
  const splittable = !splitProblem(p, p.me, t);
  const keep = deleteProblem(p, t);
  return (
    <div className="stack-lg">
      <TaskFacts task={t} tasks={p.tasks} members={p.members} />
      {!p.locked_at && <Reason task={t} />}
      {p.locked_at && <TaskActions {...ctx} task={t} panel />}
      {splittable && <SplitTask act={ctx.act} task={t} />}
      {p.me.is_leader && (
        <div className="row">
          {!t.parent_id && <button type="button" className="btn" onClick={() => setForm("sub")}><Icon name="plus" />Add a subtask</button>}
          {editable && <button type="button" className="btn" onClick={() => setForm("edit")}>Edit</button>}
          {!keep && <button type="button" className="btn" onClick={() => setForm("delete")}>Delete</button>}
        </div>
      )}
      {p.me.is_leader && keep && t.status === "todo" && <p className="small muted">{keep}</p>}
      {form === "delete" && <DeleteTask {...ctx} task={t} close={() => setForm(null)} />}
    </div>
  );
}

function DeleteTask({ p, act, task: t, close }: Ctx & { task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const subs = p.tasks.filter((x) => x.parent_id === t.id).length;
  return (
    <div className="edit">
      <p>Delete {t.title}{subs > 0 && ` and its ${subs} subtask${subs > 1 ? "s" : ""}`}? This can&apos;t be undone{p.locked_at ? ", and it stays in the history" : ""}.</p>
      <ErrorNote message={error} />
      <div className="row">
        <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => act({ action: "delete_task", task_id: t.id }))}>Delete</button>
        <button type="button" className="btn" onClick={close}>Keep</button>
      </div>
    </div>
  );
}

/** Hands a task to someone who can do it, or shares it. They have to say yes first. */
function OfferForm({ p, act, task: t, close }: Ctx & { task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  // Someone who only shares the task hands over their own part, and the due date stays.
  const from = p.me.is_leader || t.owner_id === p.me.id ? t.owner_id : p.me.id;
  const whole = from === t.owner_id;
  const room = t.partner_ids.length < maxPartners(p.members.length);
  // Once there's proof, only a full move is left.
  const only = t.status !== "todo";
  const [kind, setKind] = useState<"move" | "join">("move");
  const people = p.members.filter((m) => (kind === "join" || !whole || t.partner_ids.length > 1 ? !isOn(t, m.id) : m.id !== t.owner_id));
  const late = t.due_date < today();
  const soon = addDays(today(), 2);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => { await act({ action: "offer_task", task_id: t.id, ...body }); close(); });
  };
  return (
    <form className="edit" onSubmit={send}>
      {only && <p className="note"><Icon name="alert" /><span>{t.status === "done" ? "This task is already confirmed. " : ""}Moving it starts the task again for the new owner. What was handed in stays on record.</span></p>}
      {!only && <fieldset className="levels">
        <legend className="label">What do you need?</legend>
        <label className="level"><input type="radio" name="kind" value="move" checked={kind === "move"} onChange={() => setKind("move")} /><span><b>Someone else does it</b><span className="small muted">They take over {!whole ? "your part" : t.partner_ids.length ? "the owner's part" : "the task"}, worth {hoursText(offerHours(t, "", "move", from))}.</span></span></label>
        <label className="level"><input type="radio" name="kind" value="join" disabled={!room} checked={kind === "join"} onChange={() => setKind("join")} /><span><b>Do it together</b><span className="small muted">{room ? `Each person gets ${hoursText(offerHours(t, "", "join"))}.` : "Someone has to stay off this task to check it."}</span></span></label>
      </fieldset>}
      {only && <input type="hidden" name="kind" value="move" />}
      <div className="field"><label htmlFor={`${id}w`}>Who?</label><select className="input" id={`${id}w`} name="to" required defaultValue=""><option value="" disabled>Choose someone</option>{people.map((m) => <option key={m.id} value={m.id}>{m.name}{m.id === p.me.id ? " (you)" : ""}</option>)}</select></div>
      {kind === "move" && whole && <div className="field"><label htmlFor={`${id}d`}>Due</label><input className="input" id={`${id}d`} name="due_date" type="date" required min={late ? today() : undefined} max={p.deadline} defaultValue={late ? (soon < p.deadline ? soon : p.deadline) : t.due_date} /></div>}
      {kind === "move" && <div className="field"><label htmlFor={`${id}r`}>Why is it moving?</label><input className="input" id={`${id}r`} name="reason" required maxLength={LIMITS.note} placeholder="Minh did this part instead" /></div>}
      <p className="small muted">{kind === "move" ? "Nothing changes until they say yes. Your professor can see the move and the reason." : "Nothing changes until they say yes."}</p>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>Ask</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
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

function SplitTask({ act, task }: { act: Act; task: Task }) {
  const { run, busy, error } = useRun();
  return (
    <div className="stack" style={{ gap: 8 }}>
      <ErrorNote message={error} />
      <div><button type="button" className="btn" disabled={busy} aria-busy={busy} onClick={() => run(() => act({ action: "split_task", task_id: task.id }))}>{busy ? <><Dots />Splitting</> : task.parent_id ? "Split into smaller subtasks with AI" : "Split into subtasks with AI"}</button></div>
      <p className="small muted">The {hoursText(task.estimated_hours)} stay the same, shared between 2 to 4 steps for {team(task).length > 1 ? "the same people" : "the same person"}.</p>
    </div>
  );
}

function Progress(ctx: Ctx) {
  const { p, nameOf } = ctx;
  const [url, setUrl] = useState("");
  const [adding, setAdding] = useState(false);
  useEffect(() => setUrl(`${location.origin}/v/${p.view_token}`), [p.view_token]);
  const asked = p.tasks.filter((t) => (t.pending && t.owner_id === p.me.id) || t.offer?.to === p.me.id);
  const check = p.tasks.filter((t) => t.status === "submitted" && !isOn(t, p.me.id) && !t.checks.some((c) => c.by === p.me.id));
  const loose = p.tasks.filter((t) => !t.owner_id);
  const people = [...p.members].sort((a, b) => Number(b.id === p.me.id) - Number(a.id === p.me.id));
  const voting = p.leader_votes.length > 0 && !p.leader_votes.some((v) => v.by === p.me.id);
  return (
    <>
      {voting && <p className="note strong"><Icon name="alert" /><span>Your group is voting for a new leader. <a href="#leader">See the vote</a></span></p>}
      {asked.length > 0 && (
        <section className="stack-lg">
          <div className="stack" style={{ gap: 6 }}><h2>New for you</h2><p className="muted prose">Someone asked you to do this after everyone agreed on the plan. It only counts if you say yes.</p></div>
          <ul className="list">{asked.map((t) => <WorkTask key={t.id} {...ctx} task={t} owner={t.offer ? nameOf(t.owner_id) : undefined} />)}</ul>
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
              const mine = p.tasks.filter((t) => isOn(t, m.id));
              const share = sharesOf(p.tasks, m.id);
              return (
                <div className="owner" key={m.id}>
                  <div className="owner-head"><h3>{m.name}{m.id === p.me.id && <span className="muted"> (you)</span>}</h3><Hours tasks={share} /><Diff tasks={share} /></div>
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
          <div className="stack" style={{ gap: 6 }}><h2>Check a teammate&apos;s work</h2><p className="muted prose">Open the proof before you confirm. Your name and your rating appear next to it. AI confirms work it can read and is sure about. You check the rest.</p></div>
          <ul className="list">{check.map((t) => <WorkTask key={t.id} {...ctx} task={t} owner={nameOf(t.owner_id)} />)}</ul>
        </section>
      )}
      <section className="stack">
        <div className="stack" style={{ gap: 6 }}><h2>Professor link</h2><p className="muted prose">Anyone with this link can see tasks, owners, proof, ratings and history. They can&apos;t change anything, and they never see your strengths answers.</p></div>
        <div className="row">{url && <CopyLink url={url} label="Copy professor link" />}<a className="btn" href={`/v/${p.view_token}`} target="_blank" rel="noopener"><Icon name="out" />Open it</a></div>
      </section>
      <Leader {...ctx} />
      <MyLink p={p} />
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
        <SharedBy task={t} nameOf={ctx.nameOf} />
      </div>
      <div className="task-side"><span className={late ? "minus" : undefined}>{late ? "Overdue since" : "Due"} {shortDate(t.due_date)}</span><span>{totalHours([t])}</span></div>
      <div className="task-more"><TaskActions {...ctx} task={t} /></div>
    </li>
  );
}

/** Everything this person can do with a task right now, after the plan is locked. */
function TaskActions({ panel, ...ctx }: Ctx & { task: Task; panel?: boolean }) {
  const { p, act, nameOf, task: t } = ctx;
  const [form, setForm] = useState<"proof" | "confirm" | "fix" | "offer" | "reply" | null>(null);
  const { run, busy, error } = useRun();
  const mine = isOn(t, p.me.id);
  const canAsk = mine || (panel && p.me.is_leader);
  const again = mine && canReplace(t);
  const moveable = panel && p.me.is_leader && !t.offer;
  const reply = mine && flagsOf(t).length > 0 && <button type="button" className="btn" onClick={() => setForm("reply")}>{t.reply ? "Edit reply" : "Reply to the flag"}</button>;
  const done = () => setForm(null);

  if (t.pending) {
    if (t.owner_id !== p.me.id) return <p className="small muted">{t.owner_id ? `Waiting for ${nameOf(t.owner_id)} to agree.` : "Nobody has taken this yet. The leader can choose someone."}</p>;
    return (
      <div className="stack">
        <ErrorNote message={error} />
        <div className="row">
          <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => act({ action: "agree_task", task_id: t.id, seen: versionOf(t) }))}><Icon name="check" />Agree</button>
          <button type="button" className="btn" disabled={busy} onClick={() => run(() => act({ action: "decline_task", task_id: t.id }))}>Decline</button>
        </div>
      </div>
    );
  }
  return (
    <div className="stack">
      <Proof task={t} nameOf={nameOf} />
      {t.status === "todo" && t.review_note && <p className="note"><Icon name="alert" /><span>Sent back: {t.review_note}</span></p>}
      {t.status === "todo" && !mine && !panel && !t.offer && !isOverdue(t) && <p className="small muted">{STATE.todo}</p>}
      {t.offer && (t.offer.to === p.me.id ? (
        <div className="stack" style={{ gap: 10 }}>
          {t.offer.reason && <p className="small muted">{nameOf(t.offer.by)}: {t.offer.reason}</p>}
          <p>{nameOf(t.offer.by)} asks you to {t.offer.kind === "join" ? "share this task" : `take over ${t.offer.from === t.owner_id ? "this task" : `${nameOf(t.offer.from)}'s part of this task`}`}. You get {hoursText(offerHours(t, p.me.id, t.offer.kind, t.offer.from))}{t.offer.due_date && `, and it's due ${shortDate(t.offer.due_date)}`}.</p>
          <ErrorNote message={error} />
          <div className="row">
            <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => act({ action: "accept_offer", task_id: t.id, seen: versionOf(t) }))}><Icon name="check" />Yes, I&apos;ll do it</button>
            <button type="button" className="btn" disabled={busy} onClick={() => run(() => act({ action: "refuse_offer", task_id: t.id }))}>No</button>
          </div>
        </div>
      ) : (
        <div className="row small muted"><span>{nameOf(t.offer.to)} was asked to {t.offer.kind === "join" ? "share this" : "take this over"}.</span>{canAsk && <button type="button" className="btn quiet small" style={{ margin: 0 }} disabled={busy} onClick={() => run(() => act({ action: "cancel_offer", task_id: t.id }))}>Cancel request</button>}</div>
      ))}
      {form === "proof" ? <ProofForm act={act} task={t} close={done} /> : form === "offer" ? <OfferForm {...ctx} close={done} /> : form === "reply" ? <ReplyForm act={act} task={t} close={done} /> : t.status === "todo" ? (
        <>
          {mine && isOverdue(t) && <p className="small muted">You can still hand this in. It will be marked as late.</p>}
          {(mine || canAsk) && <div className="row">
            {mine && <button type="button" className="btn" onClick={() => setForm("proof")} aria-label={`Add proof for ${t.title}`}>Add proof</button>}
            {canAsk && !t.offer && <button type="button" className="btn" onClick={() => setForm("offer")} aria-label={`Hand over or share ${t.title}`}>Hand over or share</button>}
            {reply}
          </div>}
        </>
      ) : (again || reply || moveable) && (
        <div className="row">
          {again && <button type="button" className="btn" onClick={() => setForm("proof")}>Replace proof</button>}
          {reply}
          {moveable && <button type="button" className="btn" onClick={() => setForm("offer")}>Move to someone else</button>}
        </div>
      )}
      {t.status === "submitted" && !form && <AICheck act={act} task={t} />}
      {t.confirmed_by === AI_ID && !mine && (form === "fix" ? <FixForm act={act} task={t} close={done} /> : <div><button type="button" className="btn" onClick={() => setForm("fix")}>Not right? Send it back</button></div>)}
      {t.status === "submitted" && !mine && (t.checks.some((c) => c.by === p.me.id) ? <p className="small muted">You checked this. One more teammate has to check it too.</p> : form === "confirm" ? <ConfirmForm act={act} task={t} needed={checksNeeded(p.members.length, t)} close={done} /> : form === "fix" ? <FixForm act={act} task={t} close={done} /> : (
        <div className="row">
          <button type="button" className="btn primary" onClick={() => setForm("confirm")}><Icon name="check" />Confirm</button>
          <button type="button" className="btn" onClick={() => setForm("fix")}>Return for fixes</button>
        </div>
      ))}
    </div>
  );
}

const READING = 40_000;

/** AI reads new proof by itself. The button is for when that didn't happen, such as a lost connection. */
function AICheck({ act, task }: { act: Act; task: Task }) {
  const { run, busy, error } = useRun();
  const [, wake] = useState(0);
  const left = task.ai_check ? 0 : new Date(task.submitted_at!).getTime() + READING - Date.now();
  useEffect(() => {
    if (left <= 0) return;
    const timer = setTimeout(() => wake((n) => n + 1), Math.min(left, READING) + 100);
    return () => clearTimeout(timer);
  });
  if (reviewProblem(task)) return null;
  if (left > 0) return <p className="row small muted" style={{ gap: 10 }} role="status"><Dots />AI is reading the work</p>;
  return (
    <div className="stack" style={{ gap: 8 }}>
      <ErrorNote message={error} />
      <div><button type="button" className="btn" disabled={busy} aria-busy={busy} onClick={() => run(() => act({ action: "ai_review", task_id: task.id }))}>{busy ? <><Dots />Reading the work</> : "Check with AI"}</button></div>
      <p className="small muted">If the work covers the task, AI confirms it and no teammate has to. The work is sent to Google Gemini.</p>
    </div>
  );
}

function ReplyForm({ act, task, close }: { act: Act; task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const text = new FormData(e.currentTarget).get("text");
    void run(async () => { await act({ action: "reply_flag", task_id: task.id, text }); close(); });
  };
  return (
    <form className="edit" onSubmit={send}>
      <div className="field"><label htmlFor={id}>Your reply</label><textarea className="input" id={id} name="text" required maxLength={LIMITS.note} autoFocus style={{ minHeight: 76 }} defaultValue={task.reply?.text} /></div>
      <p className="small muted">Your group and professor see it next to the flag. The flag stays.</p>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>Save reply</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  );
}

const LEVELS = ["", "The work is done, but the proof says little.", "The proof shows the finished work.", "Anyone could check it: the work itself and an explanation."];

function ConfirmForm({ act, task, needed, close }: { act: Act; task: Task; needed: number; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  // What was on screen when they started. If the proof changes meanwhile, the server asks them to look again.
  const [seen] = useState(() => versionOf(task));
  const strong = canBeStrong(task);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    void run(() => act({ action: "confirm", task_id: task.id, quality: form.get("quality"), note: form.get("note"), seen }));
  };
  const thin = flagsOf(task).find((f) => f.kind === "thin")?.text;
  if (thin) return (
    <form className="edit" onSubmit={send}>
      <p className="note"><Icon name="alert" /><span>{thin}. {needed > 1 ? "Two teammates have to check it, and it" : "It"} counts as basic. Your name and what you write appear next to it.</span></p>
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
            <span><b>{QUALITY[n]}</b><span className="small muted">{n === 3 && !strong ? "Needs both the work and an explanation." : LEVELS[n]}</span></span>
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
  const [seen] = useState(() => versionOf(task));
  const id = useId();
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const note = new FormData(e.currentTarget).get("note");
    void run(() => act({ action: "return", task_id: task.id, note, seen }));
  };
  return (
    <form className="edit" onSubmit={send}>
      <div className="field"><label htmlFor={id}>What needs fixing?</label><input className="input" id={id} name="note" required maxLength={300} autoFocus placeholder="The second chart has no labels" /></div>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy}>Send back</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  );
}

const ACCEPT = "image/*,.pdf,.docx,.pptx,.xlsx,.txt,.csv";

function ProofForm({ act, task, close }: { act: Act; task: Task; close: () => void }) {
  const { run, busy, error } = useRun();
  const id = useId();
  const [way, setWay] = useState<"file" | "link">("file");
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState("");
  const [note, setNote] = useState("");
  const isDoc = way === "link" && !!docId(link);
  const words = Math.ceil(task.estimated_hours * WORDS_PER_HOUR.doc);
  const send = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    void run(async () => {
      let next: MemberView;
      if (way === "file") {
        if (!file) throw new Error("Choose a file or photo.");
        const small = await shrinkPhoto(file);
        if (small.size > LIMITS.file) throw new Error("That file is over 4 MB. Put it in Google Drive and add the link instead.");
        const form = new FormData();
        form.set("task_id", task.id);
        form.set("proof_note", note);
        form.set("file", small);
        next = await act(form);
      } else next = await act({ action: "submit_proof", task_id: task.id, proof_link: link, proof_note: note });
      const saved = next.tasks.find((t) => t.id === task.id);
      // The proof is already safe. AI reads it afterwards, and a problem there never reaches the student as an error.
      if (saved && !reviewProblem(saved)) void act({ action: "ai_review", task_id: task.id }).catch(() => {});
      close();
    });
  };
  return (
    <form className="edit" onSubmit={send}>
      <div className="seg" role="group" aria-label="Kind of proof" style={{ justifySelf: "start" }}>
        <button type="button" aria-pressed={way === "file"} onClick={() => setWay("file")}>File or photo</button>
        <button type="button" aria-pressed={way === "link"} onClick={() => setWay("link")}>Link</button>
      </div>
      {way === "file" ? (
        <div className="stack" style={{ gap: 8 }}>
          <label className="drop">
            <input type="file" accept={ACCEPT} aria-label="File or photo of the finished work" onChange={(e) => { const f = e.target.files?.[0]; if (f) setFile(f); }} />
            <Icon name={file ? "check" : "file"} size={20} /><span>{file ? file.name : "Choose or drop a file or photo"}<small className="muted">{file ? "Choose another to replace it" : "Photo, PDF, Word, PowerPoint, Excel or text, up to 4 MB"}</small></span>
          </label>
          <p className="small muted">Photos are made smaller, and the place they were taken is removed.</p>
        </div>
      ) : (
        <div className="field"><label htmlFor={`${id}l`}>Link to the finished work</label><input className="input" id={`${id}l`} type="url" required maxLength={2000} placeholder="https://" value={link} onChange={(e) => setLink(e.target.value)} />
          {isDoc && <p className="small muted">Set the doc to &quot;Anyone with the link can view&quot;. For {hoursText(task.estimated_hours)} of work we expect at least {words} words.</p>}</div>
      )}
      <div className="field"><label htmlFor={`${id}n`}>What did you do?</label><textarea className="input" id={`${id}n`} maxLength={2000} style={{ minHeight: 76 }} placeholder="Cleaned 64 answers and removed 3 incomplete ones" value={note} onChange={(e) => setNote(e.target.value)} /></div>
      <p className="small muted">AI (Google Gemini) reads your work to check it covers the task. Your group and professor can see if it&apos;s flagged. For photos and private links, a teammate checks instead.</p>
      <ErrorNote message={error} />
      <div className="row"><button className="btn primary" disabled={busy} aria-busy={busy}>{busy ? <><Dots />Submitting</> : task.status === "todo" ? "Submit proof" : "Replace proof"}</button><button type="button" className="btn" onClick={close}>Cancel</button></div>
    </form>
  );
}

type Run = { run: (job: () => Promise<unknown>) => Promise<void>; busy: boolean; error: string | null };
function useRun(): Run {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = useCallback(async (job: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try { await job(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }, []);
  return { run, busy, error };
}
