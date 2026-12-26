"use client";
import { type CSSProperties, type ReactNode, useState } from "react";
import { Icon, Note, Pop, Quality, Roll, TaskMark, usePhone } from "@/components/kit";
import type { Ctx } from "@/components/project/ctx";
import { GroupSettings } from "@/components/project/GroupSettings";
import { CardProof, type Done, dueText, OpenTask, standing, TaskActions, TaskHead } from "@/components/project/TaskActions";
import { TaskForm } from "@/components/project/TaskForm";
import { TaskPanel } from "@/components/project/TaskPanel";
import { TaskPop, useTaskPop, Views } from "@/components/views/Views";
import { daysBetween, hoursText, names, stamp } from "@/lib/client";
import { Word, word } from "@/lib/people";
import { checksNeeded, isOn, isOverdue, sharesOf, thinness, today } from "@/lib/rules";
import type { Task } from "@/lib/types";
import css from "./work.module.css";

const sum = (list: { estimated_hours: number }[]) => list.reduce((a, t) => a + t.estimated_hours, 0);
const byDate = (a: Task, b: Task) => a.due_date.localeCompare(b.due_date) || Number(!!b.parent_id) - Number(!!a.parent_id) || a.start_date.localeCompare(b.start_date);

/** The part where the group does the work and checks it. */
export default function Work(ctx: Ctx) {
  const { p, view, go } = ctx;
  // What you just did, until you do something else or look elsewhere.
  const [just, setJust] = useState<Done | null>(null);
  const done = p.tasks.filter((t) => t.status === "done").length;

  if (view === "settings") return (
    <div className={css.page}>
      <div className={css.top}>
        <h1>Settings</h1>
        <button type="button" className={`btn quiet ${css.back}`} onClick={() => go("work")}><Icon name="back" />Your work</button>
      </div>
      <GroupSettings {...ctx} />
    </div>
  );

  const own = !view || !["activity", "history"].includes(view);
  const voting = p.leader_votes.length > 0 && !p.leader_votes.some((v) => v.by === p.me.id);
  return (
    <div className={css.page}>
      <div className={css.top}>
        <h1>{p.tasks.length ? <><Roll>{done}</Roll> of <Roll>{p.tasks.length}</Roll> {p.tasks.length === 1 ? "task" : "tasks"} confirmed</> : "No tasks yet"}</h1>
        {own && <p className="lead" aria-live="polite">{(just && afterwards(ctx, just)) || yourLine(ctx)}</p>}
      </div>
      {voting && <Note icon="alert">Your group is voting for a new leader. <button type="button" className="link hit" onClick={() => go("work", "settings")}>See the vote</button></Note>}
      <Views
        members={p.members} tasks={p.tasks} events={p.events} created_at={p.created_at} deadline={p.deadline}
        tabs={["work", "activity", "history"]} view={view} onView={(v) => { setJust(null); go("work", v); }}
        work={<Mine {...ctx} just={just} onDone={setJust} />}
        tools={<button type="button" className="btn quiet" onClick={() => go("work", "settings")}>Settings</button>}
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

function Mine({ just, onDone, ...ctx }: Ctx & { just: Done | null; onDone: (d: Done) => void }) {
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
  const last = just && p.tasks.find((t) => t.id === just.id);
  // Shown once more right after you decided, so you can see what became of it.
  const recent = last && ((just.kind === "confirmed" && last.status === "done" && last.confirmed_by === me) || (just.kind === "returned" && last.review_note && last.status === "todo")) ? last : null;
  const rest = todo.slice(1);

  const card = (t: Task, i: number, options: { primary?: boolean; about?: ReactNode } = {}) => (
    <article key={t.id} className={`card stack enter${t.pending || t.offer?.to === me ? " new" : isOverdue(t) || (t.status === "todo" && t.review_note) ? " late" : ""}`} style={{ "--i": i } as CSSProperties}>
      <TaskHead task={t} colorOf={colorOf} nameOf={nameOf} onPick={pick} />
      {t.description && t.status === "todo" && <p className="small muted">{t.description}</p>}
      <CardProof task={t} nameOf={nameOf} />
      {options.about}
      <TaskActions {...ctx} task={t} primary={options.primary} onDone={did} />
    </article>
  );

  const row = (t: Task) => <Row key={t.id} {...ctx} task={t} pick={pick} onDone={did} />;
  // One solid button on the page: your next task, or a check when you have nothing left to do.
  // The tasks after it wait right below. When you hand one in, the first of them moves up.
  const nextBlock = next && (
    <Block title="Your next task">
      {card(next, 0, { primary: true })}
      {rest.length > 0 && <ul className={css.rows} aria-label="Then">{rest.map(row)}</ul>}
    </Block>
  );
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
  const handedIn = [...waiting, ...confirmed];
  const doneBlock = handedIn.length > 0 && <details><summary>Handed in ({handedIn.length})</summary><ul className={css.rows}>{handedIn.map(row)}</ul></details>;
  const checkBlock = check.length > 0 && <Block title="Waiting for your check" i={1}><div className={css.cards}>{check.map((t, i) => card(t, i, { primary: !next && i === 0 }))}</div></Block>;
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
  const empty = !mine.length && <p className={`muted ${css.empty}`}>No tasks yet. {p.me.is_leader ? "You can add one under Agree." : "The leader can add one, and it counts once you agree."}</p>;
  // Never points at a task that is gone.
  const pop = <TaskPop open={open && p.tasks.some((t) => t.id === open.id) ? open : null} close={close} tasks={p.tasks}>{(t) => <TaskPanel {...ctx} id={t.id} close={close} onDone={did} />}</TaskPop>;

  const mineBlock = !mine.length && <Block title="Your tasks">{empty}</Block>;

  if (phone) return <div className={css.work}>{recentBlock}{nextBlock}{newBlock}{checkBlock}{looseBlock}{mineBlock}{doneBlock}{pop}</div>;

  const others = newBlock || checkBlock || looseBlock;
  return (
    <div className={`${css.work} ${others ? css.columns : css.single}`}>
      <div className={css.column}>{recentBlock}{nextBlock}{mineBlock}{doneBlock}</div>
      {others && <div className={css.column}>{newBlock}{checkBlock}{looseBlock}</div>}
      {pop}
    </div>
  );
}

const adderOf = (p: Ctx["p"], t: Task, nameOf: Ctx["nameOf"]) =>
  [...p.events].reverse().find((e) => e.type === "added" && e.task_id === t.id)?.by_name ?? nameOf(p.members.find((m) => m.is_leader)?.id);

/** One line for a task that needs less room: later work, or work you handed in. */
function Row({ task: t, pick, onDone, ...ctx }: Ctx & { task: Task; pick: (id: string, from: Element) => void; onDone: (d: Done) => void }) {
  const { nameOf, colorOf } = ctx;
  const s = standing(t);
  return (
    <li className="enter">
      <TaskMark task={t} person={colorOf(t.owner_id)} />
      <div className={css.row}>
        <h3><OpenTask task={t} onPick={pick} /></h3>
        {t.status === "done"
          ? <p className={`${css.rated} small muted`}>{t.quality && <Quality value={t.quality} />}Confirmed by {nameOf(t.confirmed_by)}</p>
          : <p className={`small ${s.red ? "red" : "muted"}`}>{t.status === "submitted" || s.red ? s.text : `${hoursText(t.estimated_hours)}, ${dueText(t)}`}</p>}
      </div>
      {t.status === "todo" && <TaskActions {...ctx} task={t} brief primary={false} onDone={onDone} />}
    </li>
  );
}
