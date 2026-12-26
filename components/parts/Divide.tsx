"use client";
import { type CSSProperties, type ReactNode, useEffect, useRef, useState } from "react";
import { TaskMap } from "@/components/draw/TaskMap";
import type { Ctx } from "@/components/project/ctx";
import { DeleteTask, SplitTask, TaskForm } from "@/components/project/TaskForm";
import { Icon, Note, Pop, Roll, Tag, Tip, TipGroup, useMedia, useRun } from "@/components/kit";
import { hoursText, names, shortDate } from "@/lib/client";
import { ordered } from "@/lib/layout";
import { plural } from "@/lib/people";
import { balance, splitProblem, team } from "@/lib/rules";
import type { Task } from "@/lib/types";
import { fairRange, Other, withOwner } from "./Agree";
import { aiProblem } from "./problem";
import css from "./Divide.module.css";

type Step = "list_tasks" | "assign_tasks";
const total = (tasks: Task[]) => tasks.reduce((a, t) => a + t.estimated_hours, 0);
/** "38 hours" in a sentence. */
const hoursWord = (h: number) => `${hoursText(h).replace(" h", "")} ${h === 1 ? "hour" : "hours"}`;

export default function Divide(ctx: Ctx) {
  const { p, act, go, nameOf, colorOf } = ctx;
  const [hand, setHand] = useState(false);
  const [step, setStep] = useState<Step>("list_tasks");
  const ai = useRun();
  const here = useRef(true);
  useEffect(() => { here.current = true; return () => { here.current = false; }; }, []);
  const lead = p.me.is_leader, locked = p.status === "locked", has = p.tasks.length > 0;
  const loose = p.tasks.filter((t) => !t.owner_id).length;
  const ask = (action: Step) => {
    setStep(action);
    void ai.run(async () => {
      const next = await act({ action });
      // Not when you went on to something else while AI was working.
      if (action === "assign_tasks" && next.status === "reviewing" && here.current) go("agree");
    });
  };
  const busy = (action: Step) => ai.busy && step === action;
  // "Couldn't list the tasks" is old news once there are tasks.
  const problem = ai.error && (step === "assign_tasks" || !has) ? aiProblem(ai.error, step) : null;
  const fail = problem && (
    <div className="card late enter" role="alert">
      <div className={css.fail}>
        <Note red><strong>{problem.title}</strong><p className={css.say}>{problem.body}</p></Note>
        {has && problem.retry && <button type="button" className="btn" onClick={() => ask(step)}>Try again</button>}
      </div>
    </div>
  );
  const add = (trigger: "btn" | "btn quiet") => (
    <Pop title="New task" width={600} trigger={<button type="button" className={trigger}><Icon name="plus" />Add a task</button>}>{(close) => <TaskForm {...ctx} close={close} />}</Pop>
  );
  const missing = p.members.filter((m) => !m.answered);
  const quiet = missing.length > 0 && !locked && (
    <p className="muted">{missing.slice(0, 4).map((m) => <span key={m.id}><Tag person={colorOf(m.id)}>{m.name}</Tag> </span>)}{missing.length > 4 && `and ${missing.length - 4} more `}{missing.length > 1 ? "haven’t" : "hasn’t"} answered yet. The plan works better once everyone has, but you can go on.</p>
  );

  if (!lead && !locked) return <Waiting {...ctx} />;

  if (!has && locked) return (
    <>
      <div className={css.head}><h1>No tasks left</h1><p className="lead">{lead ? "Add the work that still has to be done. Each task counts once its owner agrees." : "The leader can add work that still has to be done. It counts once its owner agrees."}</p></div>
      {lead && <div className="row">{add("btn")}</div>}
    </>
  );

  if (!has) {
    const primary = <button type="button" className="btn primary" disabled={ai.busy} aria-busy={busy("list_tasks")} onClick={() => ask("list_tasks")}>{busy("list_tasks") ? "Reading the brief" : problem?.retry ? "Try again" : "List tasks with AI"}</button>;
    return (
      <>
        <div className={css.head}><h1>Turn the brief into tasks</h1><p className="lead">AI lists the tasks in your brief. You check them before anyone gets work.</p></div>
        {fail}
        <div className="row"><span className={css.wideOnly}>{primary}</span>{add("btn")}</div>
        {quiet}
        <div className={css.paper}>
          <Brief text={p.brief_text} reading={busy("list_tasks")} />
          <div className={`hand ${css.margin} enter-each`}><p>Everything the brief asks for becomes a task</p><p>Small tasks of 1 to 4 hours each</p><p>At least one task for each of you</p></div>
        </div>
        <div className="bar">{primary}</div>
      </>
    );
  }

  if (hand && !locked) return <ByHand {...ctx} fail={fail} back={() => setHand(false)} />;

  // AI gives everyone at least one task.
  const few = p.tasks.length < p.members.length;
  const listed = p.events.some((e) => e.type === "listed");
  const every = total(p.tasks), each = every / p.members.length;
  const started = p.tasks.some((t) => t.owner_id);
  const text = locked ? "Everyone agreed to these tasks. The leader can still add new work under Tick, and it counts once its owner agrees."
    : loose && few ? "Add at least one task for each of you before AI divides the work, or assign the tasks by hand."
    : !loose ? "Every task has an owner. If you change something here, everyone has to accept the plan again."
      : started ? `${plural(loose, "task")} still ${loose === 1 ? "needs" : "need"} an owner. Choose someone by hand, or let AI divide everything again.`
        : listed ? `AI listed ${plural(p.tasks.length, "task")} from the brief and can be wrong. Fix anything that’s off, then divide the work.` : "Fix anything that’s off, then divide the work.";
  const divide = <button type="button" className={`btn${loose && !few ? " primary" : ""}`} disabled={ai.busy || few} aria-busy={busy("assign_tasks")} onClick={() => ask("assign_tasks")}>{busy("assign_tasks") ? "Dividing the work" : started ? "Divide again with AI" : "Divide the work with AI"}</button>;
  const next = <button type="button" className="btn primary" onClick={() => go(locked ? "tick" : "agree")}>{locked ? "See the work" : "Review the plan"}</button>;
  const sums = `${plural(p.tasks.length, "task")}, ${hoursWord(every)}`;
  return (
    <>
      <div className={css.head}><h1>{locked ? "The tasks" : "Check the tasks"}</h1><p className="lead">{text}</p></div>
      {fail}
      <div className={`row ${css.wideOnly}`}>
        {(!loose || locked) && next}
        {!locked && divide}
        {!locked && <button type="button" className="btn" disabled={ai.busy} onClick={() => setHand(true)}>Assign by hand</button>}
      </div>
      {quiet}
      <section className={`card ${css.table}`} aria-label="Tasks">
        <div className={css.cols} aria-hidden="true"><span>Task</span><span>Skill</span><span>Hours</span><span>Due</span>{!locked && <span />}</div>
        <TipGroup>
          <ul className={css.rows}>
            {ordered(p.tasks).map((r) => <Row key={r.task.id} {...ctx} task={r.task as Task} sub={r.depth === 1} edit={!locked} owners={started || locked} />)}
          </ul>
        </TipGroup>
        <div className={`${css.foot} ${css.wideOnly}`}>
          {locked ? <span /> : add("btn quiet")}
          <strong>{sums}. That is about {hoursWord(Math.round(each * 10) / 10)} for each of you.</strong>
        </div>
      </section>
      {!locked && <div className={css.phoneOnly}><div className="row">{add("btn quiet")}<button type="button" className="btn quiet" onClick={() => setHand(true)}>Assign them by hand</button>{!loose && <button type="button" className="btn quiet" disabled={ai.busy || few} aria-busy={busy("assign_tasks")} onClick={() => ask("assign_tasks")}>Divide again with AI</button>}</div></div>}
      {!locked && <Other {...ctx} tabs={["map", "timeline", "list", "history"]} />}
      <div className="bar"><p className="small muted" style={{ textAlign: "center" }}>{sums}, about {hoursText(Math.round(each * 10) / 10).replace(" h", "")} for each of you</p>{loose && !locked ? divide : next}</div>
    </>
  );
}

function Row({ task: t, sub, edit, owners, ...ctx }: Ctx & { task: Task; sub: boolean; edit: boolean; owners: boolean }) {
  const { p, nameOf, colorOf } = ctx;
  const subs = p.tasks.filter((x) => x.parent_id === t.id).length;
  const kill = subs ? `Delete with ${plural(subs, "subtask")}` : "Delete task";
  return (
    <li className={sub ? css.sub : undefined}>
      <div className={css.name}>
        <strong>{t.title}</strong>
        {t.description && <p>{t.description}</p>}
        <p className={css.facts}>{t.skill && `${t.skill}, `}{hoursText(t.estimated_hours)}, due {shortDate(t.due_date)}</p>
        {owners && <div className={css.owners}>{t.owner_id ? team(t).map((id) => <Tag key={id} person={colorOf(id)}>{nameOf(id)}</Tag>) : <span className="small muted">No owner yet</span>}{t.pending && t.owner_id && <span className="small muted">not agreed yet</span>}</div>}
      </div>
      <span className={`muted ${css.skill}`}>{t.skill}</span>
      <span className={`num ${css.hours}`}><i className={css.length} style={{ width: Math.max(10, Math.min(72, t.estimated_hours * 18)) }} />{hoursText(t.estimated_hours)}</span>
      <span className={css.due}>{shortDate(t.due_date)}</span>
      {edit && (
        <div className={css.tools}>
          {!splitProblem(p, p.me, t) && <More title="Split into subtasks" name="Split into subtasks" label={`Split ${t.title} into subtasks`} icon="split">{(close) => <SplitTask {...ctx} task={t} close={close} />}</More>}
          <More title="Edit task" name="Edit task" label={`Edit ${t.title}`} icon="edit" width={600}>{(close) => <TaskForm {...ctx} task={t} close={close} />}</More>
          <More title={`${kill}?`} name={kill} label={subs ? `Delete ${t.title} and its ${plural(subs, "subtask")}` : `Delete ${t.title}`} icon="trash">{(close) => <DeleteTask {...ctx} task={t} close={close} />}</More>
        </div>
      )}
    </li>
  );
}

/** A small button with a tip that opens a sheet next to itself. */
function More({ title, name, label, icon, width, children }: { title: string; name: string; label: string; icon: "edit" | "trash" | "split"; width?: number; children: (close: () => void) => ReactNode }) {
  const [from, setFrom] = useState<Element | null>(null);
  return (
    <span className={icon === "trash" ? css.wideOnly : undefined}>
      <Tip text={name}><button type="button" className="btn icon" aria-label={label} aria-haspopup="dialog" aria-expanded={!!from} onClick={(e) => setFrom(from ? null : e.currentTarget)}>{icon === "split" ? <Fork /> : <Icon name={icon} />}</button></Tip>
      {from && <Pop title={title} anchor={from} open onOpenChange={(open) => { if (!open) setFrom(null); }} align="end" width={width}>{children}</Pop>}
    </span>
  );
}

/** One task that becomes several. */
const Fork = () => (
  <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M2.8 10.1C5 9.9 6.6 10.1 8.2 10C9 7 10.6 4.6 13.2 4.4L16.8 4.5M8.2 10C11 10.1 14 9.9 17 10M8.2 10C9 13 10.6 15.4 13.2 15.6L16.8 15.5" />
  </svg>
);

/** The assignment as the leader pasted it. Numbered lines become a list, and a short first line becomes the heading. */
function Brief({ text, reading }: { text: string; reading: boolean }) {
  const lines = text.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
  const title = lines.length > 1 && lines[0].length < 80 && !/[.:;]$|^\d/.test(lines[0]) ? lines.shift() : null;
  let count = 0;
  return (
    <section className={`card ${css.brief}${reading ? ` ${css.reading}` : ""}`} aria-label="Assignment brief">
      {title && <h2>{title}</h2>}
      {lines.map((x, i) => {
        const [, mark, rest] = /^(\d{1,2}[.)]|[-*•])\s+(.*)$/.exec(x) ?? [];
        if (!mark) return <p key={i}>{x}</p>;
        return <div key={i} className={css.item}><i>{mark.replace(/[.)]$/, "").replace(/^[-*•]$/, "–")}</i><p><span className={css.line} style={{ "--i": Math.min(count++, 12) } as CSSProperties}>{rest}</span></p></div>;
      })}
    </section>
  );
}

/** One column of people, one row per task. Every choice is saved right away. */
function ByHand({ fail, back, ...ctx }: Ctx & { fail: ReactNode; back: () => void }) {
  const { p, act, go, nameOf, colorOf } = ctx;
  // Choices that aren't saved yet. They go out one at a time, so quick clicks can't overtake each other,
  // and the line keeps moving when the leader leaves this page before the last one is saved.
  const [want, setWant] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<string | null>(null);
  const wide = useMedia("(min-width: 1080px)") && p.members.length <= 7;
  const latest = useRef<Record<string, string>>({}), queue = useRef(Promise.resolve()), saved = useRef(p.tasks);
  useEffect(() => { saved.current = p.tasks; }, [p.tasks]);
  const choose = (id: string, to: string) => {
    latest.current[id] = to;
    setError(null);
    setLast(id);
    setWant({ ...latest.current });
    queue.current = queue.current.then(async () => {
      const t = saved.current.find((x) => x.id === id);
      if (latest.current[id] !== to) return;
      try {
        if (t && t.owner_id !== to) await act(withOwner(t, to));
        if (latest.current[id] === to) delete latest.current[id];
      } catch (e) {
        latest.current = {};
        setLast(null);
        setError((e as Error).message);
      }
      setWant({ ...latest.current });
    });
  };

  const tasks = p.tasks.map((t) => (want[t.id] ? { ...t, owner_id: want[t.id], partner_ids: t.partner_ids.filter((id) => id !== want[t.id]) } : t));
  const { hours } = balance(p.members, tasks);
  const every = total(tasks), given = total(tasks.filter((t) => t.owner_id)), left = tasks.filter((t) => !t.owner_id).length;
  // The average of the finished plan, so the fair range stands still while the hours add up.
  const range = fairRange(every / p.members.length);
  const fairText = `${hoursText(range.low).replace(" h", "")} to ${hoursText(range.high).replace(" h", "")}`;
  const max = Math.max(range.high * 1.1, ...hours.values()) || 1;
  const at = (h: number) => `${(h / max) * 100}%`;
  const rows = ordered(tasks).map((r) => r.task as Task);
  const facts = (t: Task) => `${hoursText(t.estimated_hours)}, due ${shortDate(t.due_date)}${t.skill && `, ${t.skill}`}`;
  const shared = (t: Task) => t.partner_ids.length > 0 && <span className="small muted">Shared with {names(t.partner_ids.map(nameOf))}</span>;
  const picked = tasks.find((t) => t.id === last);
  const note = picked?.owner_id ? (() => { const h = hours.get(picked.owner_id) ?? 0; return `Now ${nameOf(picked.owner_id)} has ${hoursText(h)}${h > range.high + 1e-9 ? ", over the fair range" : h >= range.low - 1e-9 ? ", inside the fair range" : ""}`; })() : "";
  const person = (m: { id: string; name: string }) => {
    const h = hours.get(m.id)!;
    return (
      <div className={css.mini} data-person={colorOf(m.id)}>
        <Tag person={colorOf(m.id)} size="hand">{m.name}</Tag>
        <span className={css.gauge} aria-hidden="true">
          <i className={css.fair} style={{ left: at(range.low), width: at(range.high - range.low) }} />
          {h > 0 && <i className={css.fill} style={{ width: at(h) }} />}
          <i className={css.mean} style={{ left: at(range.average) }} />
        </span>
        <span className={`num${h > range.high + 1e-9 ? " red" : ""}`}><Roll>{hoursText(h)}</Roll></span>
      </div>
    );
  };
  const done = !left && !Object.keys(want).length;
  const show = <button type="button" className={`btn${done ? " primary" : ""}`} disabled={!done} onClick={() => go("agree")}>Show the plan</button>;
  const count = `${hoursText(given).replace(" h", "")} of ${hoursWord(every)} are given out.${left ? ` ${plural(left, "task")} still ${left === 1 ? "needs" : "need"} an owner.` : ""}`;
  return (
    <>
      <div className={css.head}>
        <h1>Assign the tasks by hand</h1>
        <p className="lead">Choose an owner for each task. The hours add up as you go, and {fairText} hours each is fair.</p>
      </div>
      {fail}
      <div className="row"><button type="button" className="btn quiet" onClick={back}><Icon name="back" />Back to the tasks</button></div>
      {error && <div className="card late" role="alert"><Note red><strong>That choice wasn&apos;t saved</strong><p className={css.say}>{error}</p></Note></div>}
      <section className={`card ${css.table}`} aria-label="Owners">
        {wide ? (
          <div className={css.scroll}>
            <table className={css.grid}>
              <thead><tr><th scope="col" className="small muted">Hours so far. The blue part is fair, {fairText} h, and the dotted line is the average, {hoursText(range.average)}.</th>{p.members.map((m) => <th scope="col" key={m.id}>{person(m)}</th>)}</tr></thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className={last === t.id ? css.chosen : undefined}>
                    <th scope="row"><div className={css.pickRow}><div className={css.name}><strong>{t.title}</strong><p>{facts(t)}</p>{shared(t)}</div>{last === t.id && <span className="hand enter">{note}</span>}</div></th>
                    {p.members.map((m) => (
                      <td key={m.id}><label className={css.radio} data-person={colorOf(m.id)}><input className="choice" type="radio" name={`owner-${t.id}`} checked={t.owner_id === m.id} onChange={() => choose(t.id, m.id)} aria-label={`${m.name} does ${t.title}`} /></label></td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <p className="small muted" style={{ margin: "8px 0 12px" }}>Hours so far. The blue part is fair, and the dotted line is the average, {hoursText(range.average)}.</p>
            <div className={css.sum}>{p.members.map((m) => <div key={m.id}>{person(m)}</div>)}</div>
            <ul className={css.choose}>
              {rows.map((t) => (
                <li key={t.id}>
                  <div className={css.name}><strong>{t.title}</strong><p>{facts(t)}</p>{shared(t)}</div>
                  <select className="input" aria-label={`Owner of ${t.title}`} value={t.owner_id ?? ""} onChange={(e) => choose(t.id, e.target.value)}>
                    <option value="" disabled>Choose</option>
                    {p.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </li>
              ))}
            </ul>
          </>
        )}
        <p className="sr" role="status">{note}</p>
        <div className={css.foot}><strong>{count}</strong><span className={css.wideOnly}>{show}</span></div>
      </section>
      <div className="bar">{show}</div>
    </>
  );
}

/** What everyone else sees until the work is divided. */
function Waiting(ctx: Ctx) {
  const { p, go } = ctx;
  const lead = p.members.find((m) => m.is_leader)!;
  const has = p.tasks.length > 0, reviewing = p.status === "reviewing";
  const answers = p.me.profile_text.split("\n").map((x) => x.trim()).filter(Boolean).map((x) => { const i = x.indexOf(":"); return i > 0 && i < 40 ? [x.slice(0, i), x.slice(i + 1).trim()] : ["", x]; });
  return (
    <>
      <div className={css.head}>
        <h1>{reviewing ? "The work is divided" : has ? `${lead.name} is checking the task list` : `${lead.name} will list the tasks`}</h1>
        <p className="lead">{reviewing ? "Read the plan, and accept it if it works for you." : has ? "You’ll see the plan here as soon as the work is divided." : `Then ${lead.name} divides the work, and you check the plan before it counts.`}</p>
      </div>
      {reviewing && <div className={css.wideOnly}><button type="button" className="btn primary" onClick={() => go("agree")}>Review the plan</button></div>}
      <div className={css.wait}>
        {reviewing ? <TaskMap name={p.name} members={p.members} tasks={p.tasks} look="proposal" size="small" /> : <TaskMap name={p.name} members={p.members} tasks={[]} look="people" notes={{ [p.me.id]: "Your tasks go here" }} />}
        <section className={`card ${css.answers}`}>
          <h2>Your answers</h2>
          {answers.length ? <dl>{answers.map(([k, v], i) => <div key={i}>{k && <dt>{k}</dt>}<dd>{v}</dd></div>)}</dl> : <p className="muted" style={{ margin: "8px 0 16px" }}>You haven&apos;t answered yet. The plan uses your answers to pick tasks that suit you.</p>}
          <button type="button" className="btn" onClick={() => go("join", "strengths")}>{answers.length ? "Edit my answers" : "Add my answers"}</button>
        </section>
      </div>
      {has && (
        <section className="stack">
          <div><h2>{reviewing ? "The tasks" : "The list so far"}</h2><p className="small muted">{plural(p.tasks.length, "task")}, {hoursWord(total(p.tasks))}. {lead.name} can still change them.</p></div>
          <div className={`card ${css.table}`}><ul className={css.rows}>{ordered(p.tasks).map((r) => <Row key={r.task.id} {...ctx} task={r.task as Task} sub={r.depth === 1} edit={false} owners={p.tasks.some((t) => t.owner_id)} />)}</ul></div>
        </section>
      )}
      {has && <Other {...ctx} tabs={["map", "timeline", "list", "history"]} />}
      {reviewing && <div className="bar"><button type="button" className="btn primary" onClick={() => go("agree")}>Review the plan</button></div>}
    </>
  );
}
