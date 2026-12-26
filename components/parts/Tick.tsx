"use client";
import { type CSSProperties, type ReactNode, useState } from "react";
import { TaskMap } from "@/components/draw/TaskMap";
import { HoursBar, hoursLine, Icon, Mark, Note, Pop, Quality, QUALITY, Roll, STATE, Tag, TaskMark, usePhone } from "@/components/kit";
import type { Ctx } from "@/components/project/ctx";
import { GroupSettings } from "@/components/project/GroupSettings";
import { HandOver } from "@/components/project/HandOver";
import { CardProof, type Done, dueText, OpenTask, standing, TaskActions, TaskHead, WorkLink } from "@/components/project/TaskActions";
import { TaskForm } from "@/components/project/TaskForm";
import { TaskPanel } from "@/components/project/TaskPanel";
import { SharedBy } from "@/components/views/TaskDetails";
import { TaskPop, useTaskPop, Views } from "@/components/views/Views";
import { daysBetween, hoursText, names, shortDate, stamp } from "@/lib/client";
import type { Kind } from "@/lib/layout";
import { Word, word } from "@/lib/people";
import { checksNeeded, isOn, isOverdue, isTardy, sharesOf, thinness, today } from "@/lib/rules";
import { line } from "@/lib/sketch";
import type { Task } from "@/lib/types";
import css from "./tick.module.css";

const sum = (list: { estimated_hours: number }[]) => list.reduce((a, t) => a + t.estimated_hours, 0);
const byDate = (a: Task, b: Task) => a.due_date.localeCompare(b.due_date) || Number(!!b.parent_id) - Number(!!a.parent_id) || a.start_date.localeCompare(b.start_date);

/** The part where the group does the work and checks it. */
export default function Tick(ctx: Ctx) {
  const { p, view } = ctx;
  // What you just did, until you do something else or look elsewhere.
  const [just, setJust] = useState<Done | null>(null);
  const done = p.tasks.filter((t) => t.status === "done").length;
  const lead = p.members.find((m) => m.is_leader);

  if (view === "settings" || view === "handover") {
    const settings = view === "settings";
    return (
      <div className={css.tick}>
        <div className={css.top}>
          <h1>{settings ? "Your group and access" : "Hand over or share"}</h1>
          <p className="lead">{!settings ? "Choose who to ask. Nothing changes until they agree." : p.me.is_leader ? "You can add tasks, move work and change the deadline." : `${lead?.name ?? "The leader"} can add tasks, move work and change the deadline.`}</p>
          <button type="button" className={`btn quiet ${css.back}`} onClick={() => ctx.go("tick", "work")}><Icon name="back" />Your work</button>
        </div>
        {settings ? <GroupSettings {...ctx} /> : <HandOver {...ctx} onDone={setJust} />}
      </div>
    );
  }

  const own = !view || view === "work";
  const voting = p.leader_votes.length > 0 && !p.leader_votes.some((v) => v.by === p.me.id);
  return (
    <div className={css.tick}>
      <div className={css.top}>
        <h1>{p.tasks.length ? <><Roll>{done}</Roll> of <Roll>{p.tasks.length}</Roll> {p.tasks.length === 1 ? "task" : "tasks"} confirmed</> : "No tasks yet"}</h1>
        <p className="lead" aria-live="polite">{(own && just && afterwards(ctx, just)) || (own ? yourLine(ctx) : groupLine(ctx))}</p>
      </div>
      {voting && <Note icon="alert">Your group is voting for a new leader. <button type="button" className="link hit" onClick={() => ctx.go("tick", "settings")}>See the vote</button></Note>}
      <Views
        name={p.name} members={p.members} tasks={p.tasks} events={p.events} created_at={p.created_at} deadline={p.deadline} me={p.me.id}
        tabs={["work", "map", "timeline", "activity", "history", "list"]} view={view} onView={(v) => { setJust(null); ctx.go("tick", v); }}
        work={<Work {...ctx} just={just} onDone={setJust} />}
        tools={(
          <>
            <button type="button" className="btn quiet" onClick={() => ctx.go("tick", "handover")}>Hand over or share</button>
            <button type="button" className="btn quiet" onClick={() => ctx.go("tick", "settings")}>Group settings</button>
          </>
        )}
        mapTools={p.me.is_leader && (
          <Pop title="New task" align="end" trigger={<button type="button" className="btn"><Icon name="plus" />Add a task</button>}>
            {(close) => <TaskForm {...ctx} close={close} />}
          </Pop>
        )}
        detail={(id, close) => <TaskPanel {...ctx} id={id} close={close} />}
      />
    </div>
  );
}

/* The line under the title */

function daysLeft(deadline: string): string {
  const n = daysBetween(today(), deadline);
  return n < 0 ? "The deadline has passed." : n === 0 ? "The project is due today." : `${Word(n)} ${n === 1 ? "day" : "days"} left.`;
}

const toCheck = ({ p }: Ctx) => p.tasks.filter((t) => t.status === "submitted" && !isOn(t, p.me.id) && !t.checks.some((c) => c.by === p.me.id));

function yourLine(ctx: Ctx): string {
  const { p, nameOf } = ctx;
  const mine = p.tasks.filter((t) => isOn(t, p.me.id) && !t.pending);
  const late = mine.filter((t) => isOverdue(t)).length;
  const open = mine.filter((t) => t.status === "todo").length - late;
  const check = toCheck(ctx);
  const from = [...new Set(check.map((t) => nameOf(t.owner_id)))];
  const parts = [
    late > 0 && `${word(late)} of your tasks ${late === 1 ? "is" : "are"} overdue`,
    check.length > 0 && (from.length < 4 ? `${names(from)} ${from.length === 1 ? "is" : "are"} waiting for your check` : `${word(check.length)} tasks are waiting for your check`),
  ].filter((x): x is string => !!x);
  if (parts.length) { const s = parts.join(", and "); return `${s[0].toUpperCase()}${s.slice(1)}.`; }
  if (open) return `${Word(open)} of yours ${open === 1 ? "is" : "are"} open. ${daysLeft(p.deadline)}`;
  return p.tasks.length && p.tasks.every((t) => t.status === "done") ? `The whole plan is done. ${daysLeft(p.deadline)}` : `Nothing is waiting for you. ${daysLeft(p.deadline)}`;
}

function groupLine({ p }: Ctx): string {
  const wait = p.tasks.filter((t) => t.status === "submitted").length, late = p.tasks.filter((t) => isOverdue(t)).length;
  const is = (n: number) => (n === 1 ? "is" : "are");
  const text = wait && late ? `${Word(wait)} ${is(wait)} waiting for a check and ${word(late)} ${is(late)} overdue.`
    : late ? `${Word(late)} ${is(late)} overdue.` : wait ? `${Word(wait)} ${is(wait)} waiting for a check.` : "Nothing is waiting for a check.";
  return `${text} ${daysLeft(p.deadline)}`;
}

/** What your last action changed, or null when it no longer holds. */
function afterwards(ctx: Ctx, { kind, id, to }: Done): string | null {
  const { p, nameOf } = ctx;
  const t = p.tasks.find((x) => x.id === id);
  if (!t) return null;
  const owner = nameOf(t.owner_id);
  const total = hoursText(sum(sharesOf(p.tasks.filter((x) => !x.pending), p.me.id)));
  if (kind === "proof") {
    if (t.status === "done") return `${nameOf(t.confirmed_by)} confirmed your work.`;
    if (t.status !== "submitted") return null;
    const next = toCheck(ctx)[0];
    const two = checksNeeded(p.members.length, t) > 1;
    const state = thinness(t) ? `Thin proof. ${two ? "Two teammates need" : "A teammate needs"} to check it.`
      : t.ai_check ? "A teammate needs to check your proof." : "AI is reading your work. If it isn't sure, a teammate checks it.";
    return `${state}${next ? ` You can review ${nameOf(next.owner_id)}'s work while you wait.` : ""}`;
  }
  if (kind === "confirmed") {
    if (t.status === "submitted") return `You checked ${owner}'s work. One more teammate has to check it too.`;
    const agreed = p.tasks.filter((x) => !x.pending);
    if (t.status === "done" && t.confirmed_by !== p.me.id) return `${nameOf(t.confirmed_by)} checked ${owner}'s work too, so it's confirmed.`;
    return t.status === "done" ? `You confirmed ${owner}'s work. That brings the group to ${hoursText(sum(agreed.filter((x) => x.status === "done"))).replace(" h", "")} of ${hoursText(sum(agreed)).replace(" h", "")} agreed hours.` : null;
  }
  if (kind === "returned") return t.review_note ? `${owner} can fix it and submit new proof. Your professor can't see your note.` : null;
  if (kind === "asked") return to === p.me.id ? `You took over “${t.title}”. Your total is now ${total}.` : t.offer ? `You asked ${nameOf(t.offer.to)} to ${t.offer.kind === "join" ? "share" : "take over"} “${t.title}”. Nothing changes until they say yes.` : null;
  if (kind === "agreed" || kind === "accepted") return `You agreed to “${t.title}”. Your total is now ${total}.`;
  return `You declined “${t.title}”. Your total stays at ${total}.`;
}

/* The first tab */

const Block = ({ title, i = 0, children }: { title: string; i?: number; children: ReactNode }) => (
  <section className={`${css.block} enter`} style={{ "--i": i } as CSSProperties}><h2>{title}</h2>{children}</section>
);

function Work({ just, onDone, ...ctx }: Ctx & { just: Done | null; onDone: (d: Done) => void }) {
  const { p, nameOf, colorOf } = ctx;
  const phone = usePhone();
  const { open, pick, close } = useTaskPop();
  const me = p.me.id;
  const did = (d: Done) => { close(); onDone(d); };

  const asked = p.tasks.filter((t) => (t.pending && t.owner_id === me) || t.offer?.to === me);
  const check = toCheck(ctx);
  const mine = p.tasks.filter((t) => isOn(t, me) && !t.pending);
  const todo = mine.filter((t) => t.status === "todo").sort((a, b) => Number(isOverdue(b)) - Number(isOverdue(a)) || Number(!!b.review_note) - Number(!!a.review_note) || byDate(a, b));
  const waiting = mine.filter((t) => t.status === "submitted").sort(byDate);
  const confirmed = mine.filter((t) => t.status === "done").sort(byDate);
  const loose = p.tasks.filter((t) => !t.owner_id && (p.me.is_leader || (just?.kind === "declined" && just.id === t.id)));

  const next = todo[0];
  const family = next && familyOf(p.tasks, next, me);
  const last = just && p.tasks.find((t) => t.id === just.id);
  // Shown once more right after you decided, so you can see what became of it.
  const recent = last && ((just.kind === "confirmed" && last.status === "done" && last.confirmed_by === me) || (just.kind === "returned" && last.review_note && last.status === "todo")) ? last : null;
  const rest = todo.slice(1).filter((t) => !family?.includes(t));

  const card = (t: Task, i: number, options: { primary?: boolean; about?: ReactNode } = {}) => (
    <article key={t.id} className={`card stack enter${t.pending || t.offer?.to === me ? " new" : isOverdue(t) || (t.status === "todo" && t.review_note) ? " late" : ""}`} style={{ "--i": i } as CSSProperties}>
      <TaskHead task={t} colorOf={colorOf} nameOf={nameOf} onPick={pick} />
      {t.description && t.status === "todo" && <p className="small muted">{t.description}</p>}
      <CardProof task={t} nameOf={nameOf} />
      {options.about}
      <TaskActions {...ctx} task={t} primary={options.primary} onDone={did} />
    </article>
  );

  // One solid button on the page. On a phone the check comes first, on a computer your own next task.
  const checkFirst = check.length > 0 && (phone || !next);
  const nextBlock = next && (family
    ? <Steps {...ctx} next={next} family={family} primary={!checkFirst} pick={pick} onDone={did} />
    : phone ? card(next, 0, { primary: !checkFirst }) : <Block title="Your next task">{card(next, 0, { primary: !checkFirst })}</Block>);
  const recentBlock = recent && (
    <Block title={just!.kind === "confirmed" ? "You just confirmed" : `Your note to ${nameOf(recent.owner_id)}`}>
      <article className={`card stack${just!.kind === "returned" ? " late" : ""}`}>
        <TaskHead task={recent} colorOf={colorOf} nameOf={nameOf} onPick={pick} />
        <CardProof task={recent} nameOf={nameOf} />
        {just!.kind === "returned" ? <p>{recent.review_note}</p> : recent.confirmed_at && <p className="small muted">You confirmed this on {stamp(recent.confirmed_at).replace(",", " at")}.</p>}
      </article>
      {just!.kind === "returned" && <p className="small muted">Your professor can see that you sent it back. Only the group can read your note.</p>}
    </Block>
  );
  const waitingBlock = waiting.length > 0 && <Block title="Your proof"><div className={css.cards}>{waiting.map((t, i) => card(t, i))}</div></Block>;
  const checkBlock = check.length > 0 && <Block title="Waiting for your check" i={1}><div className={css.cards}>{check.map((t, i) => card(t, i, { primary: checkFirst && i === 0 }))}</div></Block>;
  const newBlock = asked.length > 0 && (
    <Block title="New for you" i={2}>
      <div className={css.cards}>{asked.map((t, i) => card(t, i, { about: <p className="small">{t.pending ? `${adderOf(p, t, nameOf)} added this after everyone agreed. It` : "This request came after everyone agreed. It"} only counts if you say yes.</p> }))}</div>
    </Block>
  );
  const looseBlock = loose.length > 0 && (
    <Block title="No owner yet" i={2}>
      <div className={css.cards}>
        {loose.map((t) => (
          <article key={t.id} className="card new stack">
            <TaskHead task={t} colorOf={colorOf} nameOf={nameOf} onPick={pick} />
            {p.me.is_leader
              ? <><p className="small">Nobody has taken this yet. It counts once someone agrees.</p><div><Pop title="Edit task" trigger={<button type="button" className="btn">Choose someone</button>}>{(shut) => <TaskForm {...ctx} task={t} close={shut} />}</Pop></div></>
              : <p className="small">Nobody has taken this yet. The leader can offer it to someone else.</p>}
          </article>
        ))}
      </div>
    </Block>
  );
  const row = (t: Task) => <Row key={t.id} {...ctx} task={t} phone={phone} pick={pick} onDone={did} />;
  const empty = !mine.length && <p className={`muted ${css.empty}`}>No tasks yet. {p.me.is_leader ? "You can add one on the map." : "The leader can add one, and it counts once you agree."}</p>;
  // Never points at a task that is gone.
  const pop = <TaskPop open={open && p.tasks.some((t) => t.id === open.id) ? open : null} close={close} tasks={p.tasks}>{(t) => <TaskPanel {...ctx} id={t.id} close={close} onDone={did} />}</TaskPop>;

  if (phone) return (
    <div className={css.work}>
      {recentBlock}
      {waitingBlock}
      {checkBlock}
      {newBlock}
      {looseBlock}
      <Block title="Your tasks" i={3}>
        {mine.length > 0 && <div className="stack" style={{ gap: 6 }}><HoursBar tasks={sharesOf(p.tasks, me)} person={colorOf(me)} /><p className="small">{hoursLine(sharesOf(p.tasks, me))}</p></div>}
        {empty}
        {nextBlock}
        <ul className={css.rows}>{[...rest, ...confirmed].map(row)}</ul>
      </Block>
      {pop}
    </div>
  );

  return (
    <div className={css.work}>
      {family && nextBlock}
      <div className={css.columns}>
        <div className={css.column}>
          {!family && nextBlock}
          {recentBlock}
          {waitingBlock}
          {checkBlock}
          {rest.length > 0 && <Block title="After that" i={2}><ul className={css.rows}>{rest.map(row)}</ul></Block>}
          {confirmed.length > 0 && <Block title="Your confirmed tasks" i={3}><ul className={css.rows}>{confirmed.map(row)}</ul></Block>}
          {!mine.length && <Block title="Your tasks">{empty}</Block>}
        </div>
        <div className={css.column}>
          <div>
            <TaskMap name={p.name} members={p.members} tasks={p.tasks} look="progress" size="small" selected={open?.id} onPick={pick} />
            <Key arrow={asked.length > 0} tardy={p.tasks.some((t) => t.status !== "todo" && isTardy(t))} />
          </div>
          {newBlock}
          {looseBlock}
        </div>
      </div>
      {pop}
    </div>
  );
}

const adderOf = (p: Ctx["p"], t: Task, nameOf: Ctx["nameOf"]) =>
  [...p.events].reverse().find((e) => e.type === "added" && e.task_id === t.id)?.by_name ?? nameOf(p.members.find((m) => m.is_leader)?.id);

const KINDS: Kind[] = ["done", "submitted", "todo", "late", "new"];
function Key({ arrow, tardy }: { arrow: boolean; tardy: boolean }) {
  return (
    <div className={css.legend}>
      {arrow && (
        <svg className={css.arrow} width="40" height="72" viewBox="0 0 40 72" fill="none" stroke="var(--line-pencil)" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
          <path d="M12 3C2 22 6 44 30 66" /><path d={line(30, 66, 18, 64, { seed: 4, over: 0 })} /><path d={line(30, 66, 28, 54, { seed: 5, over: 0 })} />
        </svg>
      )}
      <div className={css.hint}>
        <ul className={css.key} aria-label="What the patterns mean">
          {KINDS.map((k) => <li key={k}><Mark kind={k} label="" />{STATE[k]}</li>)}
          {tardy && <li><Mark kind="done" tardy label="" />Handed in late</li>}
        </ul>
        <p className="muted">Pick a task to see its proof and who checked it.</p>
      </div>
    </div>
  );
}

function dueIn(t: Task): string {
  const now = today(), n = daysBetween(now, t.due_date);
  if (t.start_date > now) return `Starts ${shortDate(t.start_date)}`;
  return n <= 0 ? "Due today" : n === 1 ? "Due tomorrow" : `Due in ${word(n)} days`;
}

/** A task that needs less room: later work, or work that is confirmed. */
function Row({ task: t, phone, pick, onDone, ...ctx }: Ctx & { task: Task; phone: boolean; pick: (id: string, from: Element) => void; onDone: (d: Done) => void }) {
  const { nameOf, colorOf } = ctx;
  const s = standing(t);
  const done = t.status === "done";
  return (
    <li className="enter">
      <TaskMark task={t} person={colorOf(t.owner_id)} />
      <div className={css.row}>
        <h3><OpenTask task={t} onPick={pick} /></h3>
        <p className="small muted">{hoursText(t.estimated_hours)}, {dueText(t)}</p>
        <SharedBy task={t} nameOf={nameOf} />
        {phone && done && <WorkLink task={t} small />}
        {done
          ? <p className={`${css.rated} small`}>{t.quality && <Quality value={t.quality} />}<b>{t.quality ? `${QUALITY[t.quality]} proof` : "Confirmed"}</b><span className="muted">{nameOf(t.confirmed_by)}{t.confirmed_at && `, ${stamp(t.confirmed_at)}`}{isTardy(t) && ", handed in late"}</span></p>
          : <p className="small"><b className={s.red ? "red" : undefined}>{s.text}</b>{!isOverdue(t) && <span className="muted"> {dueIn(t)}</span>}</p>}
        {t.offer && <p className="small muted">{nameOf(t.offer.to)} was asked to {t.offer.kind === "join" ? "share this" : "take this over"}.</p>}
      </div>
      {!done && <TaskActions {...ctx} task={t} brief primary={false} onDone={onDone} />}
    </li>
  );
}
/* One task in steps */

/** The main task and its steps, when all of it is yours and small enough to draw. */
function familyOf(tasks: Task[], t: Task, me: string): Task[] | null {
  const main = t.parent_id ? tasks.find((x) => x.id === t.parent_id) : t;
  if (!main) return null;
  const steps = tasks.filter((x) => x.parent_id === main.id);
  const all = [...steps, main];
  return steps.length && steps.length <= 5 && all.every((x) => isOn(x, me) && !x.pending) ? all : null;
}

function Steps({ next, family, primary, pick, onDone, ...ctx }: Ctx & { next: Task; family: Task[]; primary: boolean; pick: (id: string, from: Element) => void; onDone: (d: Done) => void }) {
  const { p, nameOf, colorOf } = ctx;
  const main = family.at(-1)!;
  const total = hoursText(sum(family));
  const byAI = p.events.find((e) => e.type === "split" && e.task_id === main.id);
  const s = standing(next);
  return (
    <section className={`card ${css.steps}${isOverdue(next) || next.review_note ? " late" : ""} enter`}>
      <h2><OpenTask task={main} onPick={pick} /></h2>
      <div className={css.facts}>
        <div className="stack" style={{ gap: 6 }}>
          <p className="row" style={{ gap: 8 }}><TaskMark task={next} person={colorOf(next.owner_id)} /><b className={s.red ? "red" : undefined}>{s.text}</b></p>
          {main.description && <p className="muted">{main.description}</p>}
          <SharedBy task={main} nameOf={nameOf} />
        </div>
        <dl className={css.dl}>
          <div><dt>Owner</dt><dd><Tag person={colorOf(main.owner_id)}>{nameOf(main.owner_id)}</Tag></dd></div>
          <div><dt>Time</dt><dd>{total} in total</dd></div>
          <div><dt>Dates</dt><dd>{shortDate(family.map((t) => t.start_date).sort()[0])} to {shortDate(family.map((t) => t.due_date).sort().at(-1)!)}</dd></div>
        </dl>
      </div>
      <p className={`hand ${css.measure}`}>{byAI ? `The ${total} stay the same.` : `${total} in total`}</p>
      <ol className={css.parts}>
        {family.map((t) => (
          <li key={t.id} className={css.part} data-person={colorOf(t.owner_id)} style={{ "--h": Math.max(1, t.estimated_hours) } as CSSProperties}>
            <div className={css.piece} data-done={t.status === "done"}>{hoursText(t.estimated_hours)}</div>
            <div className="stack" style={{ gap: 4 }}>
              <h3 className="row" style={{ gap: 8, flexWrap: "nowrap", alignItems: "flex-start" }}><TaskMark task={t} person={colorOf(t.owner_id)} /><OpenTask task={t} onPick={pick} /></h3>
              <p className={`small ${isOverdue(t) ? "red" : "muted"}`}>{t === main ? "Main task, " : ""}{t.status === "todo" ? (isOverdue(t) ? `overdue since ${shortDate(t.due_date)}` : dueText(t)) : standing(t).text.toLowerCase()}</p>
            </div>
          </li>
        ))}
      </ol>
      <div className="stack">
        <p>Next: <b>{next.title}</b></p>
        {/* The key drops a half-filled form when someone else finishes this step first, so it can't end up on the next one. */}
        <TaskActions key={next.id} {...ctx} task={next} primary={primary} onDone={onDone} />
      </div>
      {byAI && <p className="small muted">AI suggested {byAI.count === 1 ? "this step" : `these ${word(byAI.count ?? family.length - 1)} steps`}. It can be wrong.</p>}
    </section>
  );
}
