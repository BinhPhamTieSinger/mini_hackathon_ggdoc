"use client";
import { type CSSProperties, type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { FloorPlan } from "@/components/draw/FloorPlan";
import type { Ctx } from "@/components/project/ctx";
import { RemoveMember, SplitTask, TaskForm, clears } from "@/components/project/TaskForm";
import { TaskPanel } from "@/components/project/TaskPanel";
import { type ViewTab, Views } from "@/components/views/Views";
import { ErrorNote, Icon, Note, Pop, Roll, Swap, Tag, fly, usePhone, useRun } from "@/components/kit";
import { hoursText, names, shortDate, stamp } from "@/lib/client";
import { Word, word } from "@/lib/people";
import { BY_LEADER, balance, isOn, splitProblem, team } from "@/lib/rules";
import type { Task } from "@/lib/types";
import { aiProblem } from "./problem";
import { Because } from "@/components/project/Because";
import css from "./Agree.module.css";

/** Everyone within 20% of the average is fair. The rules decide who is outside it; these numbers are for the screen. */
export const fairRange = (average: number) => ({ average, low: average * 0.8, high: average * 1.2 });
type Range = ReturnType<typeof fairRange>;
const rangeText = (r: Range) => `${hoursText(r.low).replace(" h", "")} to ${hoursText(r.high)}`;

/** One person's hours as a measured line, in front of the fair range. */
export function FairBar({ hours, max, range, person, off = false }: { hours: number; max: number; range: Range; person: number; off?: boolean }) {
  const at = (h: number) => `${Math.min(100, (h / (max || 1)) * 100)}%`;
  return (
    <div className={`${css.fair}${off ? ` ${css.off}` : ""}`} data-person={person}>
      <div className={css.scale}>
        {range.average > 0 && <><span className={css.range} style={{ left: at(range.low), width: `${((range.high - range.low) / (max || 1)) * 100}%` }} /><span className={css.mean} style={{ left: at(range.average) }} /></>}
        <span className={css.length} style={{ width: at(hours) }}>{hours > 0 && <><span className="band" /><i /></>}<span className={`${css.hours} num`}><Roll>{hoursText(hours)}</Roll></span></span>
      </div>
    </div>
  );
}

/** The fields a task keeps when only its owner changes. */
export const withOwner = (t: Task, owner_id: string, partner_ids = t.partner_ids) => ({
  action: "save_task", task_id: t.id, title: t.title, description: t.description, estimated_hours: t.estimated_hours,
  start_date: t.start_date, due_date: t.due_date, parent_id: t.parent_id ?? "", owner_id, partner_ids: partner_ids.filter((id) => id !== owner_id),
});
/** What the plan would look like if this person got the task. */
const moved = (tasks: Task[], id: string, to: string) => tasks.map((t) => (t.id === id ? { ...t, owner_id: to, partner_ids: t.partner_ids.filter((x) => x !== to) } : t));

type Change = { id: string; before: number; after: number };
type Moved = { task: Task; from: string | null; to: string; version: number; changes: Change[] };

export default function Agree(ctx: Ctx) {
  const { p, act, nameOf, colorOf, go } = ctx;
  const phone = usePhone();
  const { run, busy, error } = useRun();
  const ai = useRun();
  const [open, setOpen] = useState<{ id: string; from: Element } | null>(null);
  const [last, setLast] = useState<Moved | null>(null);
  const trip = useRef<{ title: string; id: string; to: string; start: DOMRect } | null>(null);
  const root = useRef<HTMLDivElement>(null);

  // The plan has been drawn again. Now the task can travel from its old place to its new one.
  useLayoutEffect(() => {
    const t = trip.current;
    const end = t && root.current?.querySelector(`[data-task="${t.id}"][data-in="${t.to}"]`);
    if (!t || !end) return;
    trip.current = null;
    void fly(t.title, t.start, end.getBoundingClientRect(), { person: colorOf(t.to) });
  }, [p.plan_version, p.tasks, colorOf]);

  const locked = p.status === "locked", lead = p.me.is_leader;
  const all = word(p.members.length), alone = p.members.length < 2;
  const { hours, average, off, fair } = balance(p.members, locked ? p.tasks.filter((t) => !t.pending) : p.tasks);
  const range = fairRange(average);
  const me = p.members.find((m) => m.id === p.me.id)!;
  const waiting = p.members.filter((m) => !m.accepted && m.id !== me.id);
  const count = p.members.filter((m) => m.accepted).length;
  const leader = p.members.find((m) => m.is_leader)!;
  const task = open && p.tasks.find((t) => t.id === open.id);
  // AI gives everyone at least one task.
  const few = p.tasks.length < p.members.length;
  const byAI = p.tasks.some((t) => t.reason && t.reason !== BY_LEADER);
  // Someone else may have changed the plan since. Then there's nothing to take back.
  const move = last && last.version === p.plan_version ? last : null;
  const unanswered = p.members.filter((m) => !m.answered);

  const give = async (t: Task, to: string, back?: string[]) => {
    const from = t.owner_id;
    const cell = root.current?.querySelector(`[data-task="${t.id}"]${from ? `[data-in="${from}"]` : ""}`);
    trip.current = cell ? { title: t.title, id: t.id, to, start: cell.getBoundingClientRect() } : null;
    try {
      const next = await act(withOwner(t, to, back));
      const after = balance(next.members, next.tasks).hours;
      const changes = next.members.map((m) => ({ id: m.id, before: hours.get(m.id) ?? 0, after: after.get(m.id) ?? 0 })).filter((c) => Math.abs(c.before - c.after) > 1e-9);
      setLast(back ? null : { task: t, from, to, version: next.plan_version, changes });
    } catch (e) {
      trip.current = null;
      throw e;
    }
  };
  const accept = () => run(() => act({ action: "accept", plan_version: p.plan_version }));
  const divide = () => ai.run(async () => { const next = await act({ action: "assign_tasks" }); setLast(null); if (next.status !== "reviewing") go("divide"); });

  if (!locked && p.status !== "reviewing") return (
    <div className="stack">
      <h1>Every task needs an owner first</h1>
      <p className="lead">{lead ? "Choose who does the open tasks. Then everyone can read the plan and accept it." : `${leader.name} is still dividing the work. The plan appears here for you to check.`}</p>
      <div><button type="button" className="btn primary" onClick={() => go("divide")}>{lead ? "Choose owners" : "See the tasks"}</button></div>
    </div>
  );

  const over = off.filter((id) => hours.get(id)! > range.high), under = off.filter((id) => hours.get(id)! < range.low);
  let title: string, text: ReactNode;
  if (locked) {
    title = `Agreed by all ${all}`;
    text = phone ? "The plan is in ink now. Add proof when a task is done." : "The plan is in ink now. Start with your first task, and add proof when it’s done.";
  } else if (alone) {
    title = "Your group needs one more person";
    text = "Invite at least one teammate to continue. A plan needs two people who agree.";
  } else if (me.accepted) {
    title = phone || !waiting.length ? "You accepted the plan" : `Waiting for ${waiting.length > 2 ? `${word(waiting.length)} people` : names(waiting.map((m) => m.name))}`;
    const others = p.members.filter((m) => m.accepted && m.id !== me.id).map((m) => m.name);
    text = <>{names(["You", ...others])} have accepted. The plan locks when {waiting.length > 2 ? "everyone else" : names(waiting.map((m) => m.name))} accept{waiting.length === 1 ? "s" : ""} the same version.{lead && waiting.length === 1 && " As the leader, you can remove someone who never answers."}</>;
  } else if (!fair) {
    title = "This plan is out of balance";
    text = move ? `You moved “${move.task.title}”${move.from ? ` from ${nameOf(move.from)}` : ""} to ${nameOf(move.to)}. The room sizes show what that did.` : "The room sizes show who has more work and who has less.";
  } else if (move) {
    title = `${nameOf(move.to)} has the task now`;
    text = `“${move.task.title}” moved${move.from ? ` from ${nameOf(move.from)}` : ""} to ${nameOf(move.to)}. ${changeText(move.changes, nameOf)} Everyone is in the fair range and needs to accept the new plan.`;
  } else {
    title = "Read the plan, then accept it";
    text = lead
      ? `${byAI ? "AI suggested this plan and can be wrong. " : ""}It stays in pencil until all ${all} of you accept. Any change clears every acceptance.`
      : `${me.name}, check your ${hoursText(hours.get(me.id)!)} before you accept. ${byAI ? "AI suggested this plan and can be wrong. " : ""}It stays in pencil until all ${all} agree.`;
  }

  const max = Math.max(range.high * 1.12, ...hours.values()) || 1;
  const turn = !locked && !me.accepted && !alone;
  const problem = ai.error ? aiProblem(ai.error, "assign_tasks") : null;
  const status = alone ? "Invite at least one teammate to continue." : !count ? "Nobody has accepted yet" : `${Word(count)} of ${all} ${count === 1 ? "has" : "have"} accepted`;
  const says = names([...off.slice(0, 3).map((id) => `${nameOf(id)} has ${hoursText(hours.get(id)!)}`), ...(off.length > 3 ? [`${off.length - 3} more ${off.length > 4 ? "people are" : "person is"} off too`] : [])]);

  return (
    <div className="stack" style={{ "--gap": "24px" } as CSSProperties} ref={root}>
      <div className={css.head}>
        <div><h1>{title}</h1><p className="lead">{text}</p></div>
        {move && !me.accepted && move.from && lead && <button type="button" className="btn" disabled={busy} onClick={() => run(async () => { const t = p.tasks.find((x) => x.id === move.task.id); if (t) await give(t, move.from!, move.task.partner_ids); })}><Icon name="back" />Move it back</button>}
      </div>

      {locked && <div className={`row ${css.wide}`}><button type="button" className="btn primary" onClick={() => go("tick")}>Go to your tasks</button><button type="button" className="btn quiet" onClick={() => go("professor")}>Get the professor&apos;s link</button></div>}
      {alone && !locked && <div className="row"><button type="button" className="btn primary" onClick={() => go("join")}>Invite a teammate</button></div>}

      {!locked && !fair && (
        <div className="card late" role="status">
          <Note red>
            <strong>{says}</strong>
            <p style={{ color: "var(--text)" }}>The fair range is {rangeText(range)} each, within 20% of the average. {!lead ? `${leader.name} can move a task to even it out.` : over.length && under.length ? `Click one of ${nameOf(over[0])}’s tasks and give it to ${nameOf(under[0])}.` : "Move a task to even it out."}</p>
          </Note>
        </div>
      )}

      {!locked && (
        <div className={css.tools}>
          <p className={`muted ${css.wide}`}>One room for each of you, and the floor area is the hours. The handwriting says why a task went to that person. {lead ? "Click a task to give it to someone else." : "Click a task to read more."}</p>
          {lead && (
            <div className="row">
              <button type="button" className="btn" disabled={ai.busy || few} aria-busy={ai.busy} onClick={divide}>{ai.busy ? "Dividing the work" : "Divide again with AI"}</button>
              <Pop title="New task" width={600} align="end" trigger={<button type="button" className="btn quiet"><Icon name="plus" />Add a task</button>}>{(close) => <TaskForm {...ctx} close={close} />}</Pop>
            </div>
          )}
        </div>
      )}
      {lead && !locked && few && <p className="small muted">AI needs at least one task for each of you before it can divide the work again.</p>}
      {problem && <div className="card late" role="alert"><Note red><strong>{problem.title}</strong><p style={{ color: "var(--text)" }}>{problem.body}</p></Note></div>}
      {lead && !locked && unanswered.length > 0 && <p className="small muted">{names(unanswered.map((m) => m.name))} {unanswered.length > 1 ? "haven’t" : "hasn’t"} answered yet. The plan works better once everyone has.</p>}

      <div className={css.plan}>
        <FloorPlan members={p.members} tasks={p.tasks} look={locked ? "agreed" : "proposal"} reason={(id) => p.tasks.find((t) => t.id === id)?.reason || null}
          selected={task?.id} onPick={(id, from) => setOpen({ id, from })} circle={locked ? undefined : off} />
      </div>
      {phone && <p className="muted">The floor area is the hours. Tap a task to see why it went there.</p>}

      {task && open && (
        <Pop key={task.id} title={task.title} anchor={open.from} open onOpenChange={(next) => { if (!next) setOpen(null); }} side="right" width={locked ? 640 : 380} after={() => root.current?.querySelector<HTMLElement>(`[data-task="${task.id}"]`)}>
          {locked ? <TaskPanel {...ctx} id={task.id} close={() => setOpen(null)} />
            : lead ? <Give {...ctx} task={task} range={range} hours={hours} give={give} close={() => setOpen(null)} />
              : <About {...ctx} task={task} range={range} hours={hours} close={() => setOpen(null)} />}
        </Pop>
      )}

      <section className={css.table} aria-label="Hours and acceptance">
        {phone && <><h2>Hours and acceptance</h2><p className="small muted" style={{ marginBottom: 6 }}>The blue band is the fair range, {rangeText(range)}.</p></>}
        {!phone && !locked && (
          <div className={css.top}>
            {me.accepted && waiting.length ? <Note>You accepted. Waiting for {names(waiting.map((m) => m.name))}.</Note>
              : fair ? <Note>The hours are fair. Everyone is within 20% of the average, {hoursText(average)}.</Note> : <span />}
            {!alone && <strong aria-live="polite"><Roll>{`${count} of ${p.members.length} accepted`}</Roll></strong>}
          </div>
        )}
        <ErrorNote message={error} />
        <div className={css.cols} aria-hidden="true"><span>Name</span><div>Hours. Blue is fair, {rangeText(range)}, and the dotted line is the average, {hoursText(average)}</div><span>Accepted</span></div>
        <ul className={css.rows}>
          {p.members.map((m) => {
            const on = locked || m.accepted, mine = m.id === me.id;
            const event = [...p.events].reverse().find((e) => e.type === "accepted" && e.by === m.id);
            return (
              <li key={m.id}>
                <div className={css.who}><Tag person={colorOf(m.id)} size="hand">{m.name}</Tag>{mine && <span className="sr"> (you)</span>}</div>
                <FairBar hours={hours.get(m.id)!} max={max} range={range} person={colorOf(m.id)} off={!locked && off.includes(m.id)} />
                <div className={css.state}>
                  {mine && turn && !phone
                    ? <button type="button" className={`btn${fair && !task ? " primary" : ""}`} disabled={busy} aria-busy={busy} onClick={accept}>{fair ? "Accept plan" : "Accept anyway"}</button>
                    : <Swap id={String(on)}>{on ? <span className={css.yes}><Icon name="check" size={18} /><span>Accepted{event && <span className={css.when}> {stamp(event.at)}</span>}</span></span> : mine && turn ? "Your turn" : phone ? "Not yet" : "Not accepted yet"}</Swap>}
                  {lead && !locked && !m.is_leader && (
                    <Pop title={`Remove ${m.name}?`} align="end" trigger={<button type="button" className="btn quiet small" aria-label={`Remove ${m.name}`}>Remove</button>}>{(close) => <RemoveMember {...ctx} member={m} close={close} />}</Pop>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
      {!locked && !lead && <p className="small muted">{me.accepted ? "If the plan changes, everyone reviews it again." : `If something doesn’t fit, ask ${leader.name} to change it before you accept.`}</p>}

      {!locked && <Other {...ctx} />}

      {locked ? <div className="bar"><button type="button" className="btn primary wide" onClick={() => go("tick")}>Go to your tasks</button></div>
        : turn && <div className="bar"><p className="small muted" style={{ textAlign: "center" }}>{status}</p>{phone && <ErrorNote message={error} />}<button type="button" className={`btn wide${fair ? " primary" : ""}`} disabled={busy} aria-busy={busy} onClick={accept}>{fair ? "Accept plan" : "Accept anyway"}</button></div>}
    </div>
  );
}

/** "Lan goes from 9 h to 11 h, and Huy from 10 h to 8 h." */
function changeText(list: Change[], nameOf: Ctx["nameOf"], verb = "went"): string {
  if (!list.length) return "Nobody’s hours change.";
  const parts = list.map((c, i) => `${nameOf(c.id)} ${i ? "" : `${verb} `}from ${hoursText(c.before)} to ${hoursText(c.after)}`);
  return `${parts.length > 1 ? `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}` : parts[0]}.`;
}

type CardProps = Ctx & { task: Task; range: Range; hours: Map<string, number>; close: () => void };

const Facts = ({ task: t, nameOf }: { task: Task; nameOf: Ctx["nameOf"] }) => (
  <>
    <p className="small muted">{hoursText(t.estimated_hours)}, due {shortDate(t.due_date)}{t.skill && `, ${t.skill}`}{t.partner_ids.length > 0 && `. Shared by ${names(team(t).map(nameOf))}, ${hoursText(t.estimated_hours / team(t).length)} each`}</p>
    {t.description && <p style={{ whiteSpace: "pre-line" }}>{t.description}</p>}
  </>
);

/** For the leader: who else could do this task, and what that does to everyone's hours. */
function Give({ task: t, range, hours, give, ...ctx }: CardProps & { give: (t: Task, to: string) => Promise<void> }) {
  const { p, nameOf, colorOf, close } = ctx;
  const [form, setForm] = useState<"edit" | "sub" | "split" | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const { run, busy, error } = useRun();
  const back = () => setForm(null);
  if (form === "split") return <SplitTask {...ctx} task={t} close={back} />;
  if (form) return <TaskForm {...ctx} task={form === "edit" ? t : undefined} parent={form === "sub" ? t : undefined} close={form === "edit" ? close : back} />;

  const after = (id: string) => balance(p.members, moved(p.tasks, t.id, id)).hours;
  const then = to ? after(to) : null;
  const changes = then ? p.members.map((m) => ({ id: m.id, before: hours.get(m.id)!, after: then.get(m.id)! })).filter((c) => Math.abs(c.before - c.after) > 1e-9) : [];
  const out = then ? balance(p.members, moved(p.tasks, t.id, to!)).off : [];
  const worse = changes.filter((c) => out.includes(c.id));
  const warn = clears(p, "Moving this task");
  return (
    <div className={css.give}>
      <Facts task={t} nameOf={nameOf} />
      {t.reason && <p className={css.why}>{t.reason}</p>}
      <Because task={t} />
      <fieldset>
        <legend className="label">Give this task to</legend>
        <div className={css.options}>
          {p.members.map((m) => {
            const now = m.id === t.owner_id, was = hours.get(m.id)!;
            // For someone else on the task, this shows what the choice you made does to them.
            const next = now ? then?.get(m.id) : to && to !== m.id && Math.abs(then!.get(m.id)! - was) > 1e-9 ? then!.get(m.id)! : after(m.id).get(m.id)!;
            const many = next !== undefined && next > range.high + 1e-9, few = next !== undefined && next < range.low - 1e-9;
            return (
              <label key={m.id} className={now ? css.now : undefined}>
                <input className="choice" type="radio" name="to" value={m.id} disabled={now} checked={to === m.id} onChange={() => setTo(m.id)} />
                <Tag person={colorOf(m.id)}>{m.name}</Tag>
                <span className={many || (now && few) ? css.many : undefined}>
                  {now && next === undefined ? `Has it now, ${hoursText(was)}` : Math.abs(next! - was) < 1e-9 ? `Stays at ${hoursText(was)}` : `${hoursText(was)}, then ${hoursText(next!)}${many ? ", too many" : now && few ? ", too few" : ""}`}
                </span>
              </label>
            );
          })}
        </div>
      </fieldset>
      <div aria-live="polite" className="small">
        {worse.length > 0
          ? <p className="red">{names(worse.map((c) => `${nameOf(c.id)} would have ${hoursText(c.after)}`))}. {worse.length === 1 ? "That is" : worse.length === 2 ? "Both are" : "These are"} outside the fair range of {rangeText(range)}.</p>
          : to && changes.length > 0 && <p>{changeText(changes, nameOf, "goes")} {out.length ? "" : "Everyone stays in the fair range."}</p>}
        {warn && <p className="muted" style={{ marginTop: to ? 6 : 0 }}>{warn}</p>}
      </div>
      <ErrorNote message={error} />
      <div className="row">
        <button type="button" className={`btn${to ? " primary" : ""}`} disabled={!to || busy} aria-busy={busy} onClick={() => run(async () => { await give(t, to!); close(); })}>{to ? `Give it to ${nameOf(to)}` : "Choose someone"}</button>
        <button type="button" className="btn quiet" onClick={() => setForm("edit")}>Edit task</button>
      </div>
      <div className={`row ${css.more}`}>
        {!splitProblem(p, p.me, t) && <button type="button" className="btn quiet" onClick={() => setForm("split")}>Split into subtasks with AI</button>}
        {!t.parent_id && <button type="button" className="btn quiet" onClick={() => setForm("sub")}><Icon name="plus" />Add a subtask</button>}
      </div>
    </div>
  );
}

/** For everyone else: what the task is and why it went there. */
function About({ p, task: t, nameOf, colorOf, range, hours, close }: CardProps) {
  const mine = isOn(t, p.me.id), who = mine ? p.me.id : t.owner_id;
  const lead = p.members.find((m) => m.is_leader)!;
  return (
    <div className={css.give}>
      <div className="row">{team(t).map((id) => <Tag key={id} person={colorOf(id)}>{nameOf(id)}</Tag>)}</div>
      <Facts task={t} nameOf={nameOf} />
      {t.reason && <><h3 className="heading">{mine ? "Why you?" : `Why ${nameOf(t.owner_id)}?`}</h3><p>{t.reason}</p><Because task={t} /></>}
      <p className="small muted">{who && `${mine ? "Your" : `${nameOf(who)}’s`} total is ${hoursText(hours.get(who) ?? 0)}. The fair range is ${rangeText(range)}. `}If something doesn&apos;t fit, ask {lead.name} to change it.</p>
      <div className="pop-end"><button type="button" className="btn" onClick={close}>Back to the plan</button></div>
    </div>
  );
}

/** The same plan as dates, a list and its history. */
export function Other({ tabs = ["timeline", "list", "history"], ...ctx }: Ctx & { tabs?: ViewTab[] }) {
  const { p } = ctx;
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<ViewTab>(tabs[0]);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{tabs[0] === "map" ? "Map, timeline" : "Timeline"}, list and history</summary>
      {open && <div style={{ marginTop: 12 }}><Views members={p.members} tasks={p.tasks} events={p.events} created_at={p.created_at} deadline={p.deadline} me={p.me.id} tabs={tabs} view={tab} onView={setTab} detail={(id, close) => <TaskPanel {...ctx} id={id} close={close} />} /></div>}
    </details>
  );
}
