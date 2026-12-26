"use client";
import { type CSSProperties, useLayoutEffect, useRef, useState } from "react";
import { TaskMap } from "@/components/draw/TaskMap";
import type { Ctx } from "@/components/project/ctx";
import { SplitTask, TaskForm, clears } from "@/components/project/TaskForm";
import { TaskPanel } from "@/components/project/TaskPanel";
import { ErrorNote, Icon, Note, Pop, Tag, fly, usePhone, useRun } from "@/components/kit";
import { hoursText, names, shortDate } from "@/lib/client";
import { word } from "@/lib/people";
import { BY_LEADER, balance, isOn, splitProblem, team } from "@/lib/rules";
import type { Task } from "@/lib/types";
import { aiProblem } from "./problem";
import { Because } from "@/components/project/Because";
import css from "./Agree.module.css";

/** Everyone within 20% of the average is fair. The rules decide who is outside it; these numbers are for the screen. */
export const fairRange = (average: number) => ({ average, low: average * 0.8, high: average * 1.2 });
type Range = ReturnType<typeof fairRange>;
const rangeText = (r: Range) => `${hoursText(r.low).replace(" h", "")} to ${hoursText(r.high)}`;

/** The fields a task keeps when only its owner changes. */
export const withOwner = (t: Task, owner_id: string, partner_ids = t.partner_ids) => ({
  action: "save_task", task_id: t.id, title: t.title, description: t.description, estimated_hours: t.estimated_hours,
  start_date: t.start_date, due_date: t.due_date, parent_id: t.parent_id ?? "", owner_id, partner_ids: partner_ids.filter((id) => id !== owner_id),
});
/** What the plan would look like if this person got the task. */
const moved = (tasks: Task[], id: string, to: string) => tasks.map((t) => (t.id === id ? { ...t, owner_id: to, partner_ids: t.partner_ids.filter((x) => x !== to) } : t));

type Moved = { task: Task; from: string | null; to: string; version: number };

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
  const leader = p.members.find((m) => m.is_leader)!;
  const task = open && p.tasks.find((t) => t.id === open.id);
  // AI gives everyone at least one task.
  const few = p.tasks.length < p.members.length;
  const byAI = p.tasks.some((t) => t.reason && t.reason !== BY_LEADER);
  // Someone else may have changed the plan since. Then there's nothing to take back.
  const move = last && last.version === p.plan_version ? last : null;

  const give = async (t: Task, to: string, back?: string[]) => {
    const from = t.owner_id;
    const cell = root.current?.querySelector(`[data-task="${t.id}"]${from ? `[data-in="${from}"]` : ""}`);
    trip.current = cell ? { title: t.title, id: t.id, to, start: cell.getBoundingClientRect() } : null;
    try {
      const next = await act(withOwner(t, to, back));
      setLast(back ? null : { task: t, from, to, version: next.plan_version });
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

  const click = phone ? "Tap" : "Click";
  let title: string, text = "", red = false;
  if (locked) title = `Agreed by all ${all}`;
  else if (alone) {
    title = "Invite one more person";
    text = "A plan needs two people who agree.";
  } else if (me.accepted) {
    title = `Waiting for ${waiting.length > 2 ? `${word(waiting.length)} people` : names(waiting.map((m) => m.name))}`;
    text = "The plan locks when everyone has accepted.";
  } else if (!fair) {
    title = "The hours aren’t fair yet";
    text = `Fair is ${rangeText(range)} each. ${lead ? `${click} a task to give it to someone else.` : `${leader.name} can move a task.`}`;
    red = true;
  } else {
    title = move ? `${nameOf(move.to)} has the task now` : "Read the plan, then accept it";
    text = `${byAI ? "AI drafted it and can be wrong. " : ""}${click} a task to ${lead ? "move it" : "see why it went there"}.`;
  }

  const turn = !locked && !me.accepted && !alone;
  const problem = ai.error ? aiProblem(ai.error, "assign_tasks") : null;
  const yes = (wide: boolean) => <button type="button" className={`btn${wide ? " wide" : ""}${fair ? " primary" : ""}`} disabled={busy} aria-busy={busy} onClick={accept}>{fair ? "Accept plan" : "Accept anyway"}</button>;
  const work = (wide: boolean) => <button type="button" className={`btn primary${wide ? " wide" : ""}`} onClick={() => go("work")}>Go to your work</button>;

  return (
    <div className="stack" style={{ "--gap": "24px" } as CSSProperties} ref={root}>
      <div className={css.head}>
        <div><h1>{title}</h1>{text && <p className={`lead${red ? " red" : ""}`} role="status">{text}</p>}</div>
        <div className={`row ${css.wide}`}>{locked ? work(false) : alone ? <button type="button" className="btn primary" onClick={() => go("join")}>Invite</button> : turn && yes(false)}</div>
      </div>
      <ErrorNote message={error} />
      {problem && <div className="card late" role="alert"><Note red><strong>{problem.title}</strong><p style={{ color: "var(--text)" }}>{problem.body}</p></Note></div>}

      <TaskMap name={p.name} members={p.members} tasks={p.tasks} zoom selected={task?.id} onPick={(id, from) => setOpen({ id, from })}
        off={locked ? undefined : off} accepted={locked ? undefined : (id) => !!p.members.find((m) => m.id === id)?.accepted}
        tools={lead && (
          <>
            {move && !me.accepted && move.from && <button type="button" className="btn" disabled={busy} onClick={() => run(async () => { const t = p.tasks.find((x) => x.id === move.task.id); if (t) await give(t, move.from!, move.task.partner_ids); })}><Icon name="back" />Undo</button>}
            {!locked && !few && <button type="button" className="btn quiet" disabled={ai.busy} aria-busy={ai.busy} onClick={divide}>{ai.busy ? "Dividing the work" : "Divide again with AI"}</button>}
            <Pop title="New task" width={600} trigger={<button type="button" className="btn quiet"><Icon name="plus" />Add a task</button>}>{(close) => <TaskForm {...ctx} close={close} />}</Pop>
          </>
        )} />

      {task && open && (
        <Pop key={task.id} title={task.title} anchor={open.from} open onOpenChange={(next) => { if (!next) setOpen(null); }} side="right" width={locked ? 640 : 380} after={() => root.current?.querySelector<HTMLElement>(`[data-task="${task.id}"]`)}>
          {locked ? <TaskPanel {...ctx} id={task.id} close={() => setOpen(null)} />
            : lead ? <Give {...ctx} task={task} range={range} hours={hours} give={give} close={() => setOpen(null)} />
              : <About {...ctx} task={task} hours={hours} close={() => setOpen(null)} />}
        </Pop>
      )}

      {locked ? <div className="bar">{work(true)}</div> : alone ? <div className="bar"><button type="button" className="btn primary wide" onClick={() => go("join")}>Invite</button></div> : turn && <div className="bar">{yes(true)}</div>}
    </div>
  );
}

type CardProps = Ctx & { task: Task; hours: Map<string, number>; close: () => void };

const Facts = ({ task: t, nameOf }: { task: Task; nameOf: Ctx["nameOf"] }) => (
  <>
    <p className="small muted">{hoursText(t.estimated_hours)}, due {shortDate(t.due_date)}{t.skill && `, ${t.skill}`}{t.partner_ids.length > 0 && `. Shared by ${names(team(t).map(nameOf))}, ${hoursText(t.estimated_hours / team(t).length)} each`}</p>
    {t.description && <p style={{ whiteSpace: "pre-line" }}>{t.description}</p>}
  </>
);

/** For the leader: who else could do this task, and what that does to everyone's hours. */
function Give({ task: t, range, hours, give, ...ctx }: CardProps & { range: Range; give: (t: Task, to: string) => Promise<void> }) {
  const { p, nameOf, colorOf, close } = ctx;
  const [form, setForm] = useState<"edit" | "sub" | "split" | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const { run, busy, error } = useRun();
  const back = () => setForm(null);
  if (form === "split") return <SplitTask {...ctx} task={t} close={back} />;
  if (form) return <TaskForm {...ctx} task={form === "edit" ? t : undefined} parent={form === "sub" ? t : undefined} close={form === "edit" ? close : back} />;

  const after = (id: string) => balance(p.members, moved(p.tasks, t.id, id)).hours;
  const then = to ? after(to) : null;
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
      {to && warn && <p className="small muted">{warn}</p>}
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
function About({ p, task: t, nameOf, colorOf, hours, close }: CardProps) {
  const mine = isOn(t, p.me.id), who = mine ? p.me.id : t.owner_id;
  const lead = p.members.find((m) => m.is_leader)!;
  return (
    <div className={css.give}>
      <div className="row">{team(t).map((id) => <Tag key={id} person={colorOf(id)}>{nameOf(id)}</Tag>)}</div>
      <Facts task={t} nameOf={nameOf} />
      {t.reason && <><h3 className="heading">{mine ? "Why you?" : `Why ${nameOf(t.owner_id)}?`}</h3><p>{t.reason}</p><Because task={t} /></>}
      <p className="small muted">{who && `${mine ? "Your" : `${nameOf(who)}’s`} total is ${hoursText(hours.get(who) ?? 0)}. `}If something doesn&apos;t fit, ask {lead.name} to change it.</p>
      <div className="pop-end"><button type="button" className="btn" onClick={close}>Back to the plan</button></div>
    </div>
  );
}
