"use client";
import { HoursBar, Icon, QUALITY, Quality, Tag, TaskMark, hoursLine } from "@/components/kit";
import { addDays, dayOf, hoursText, names, shortDate, stamp } from "@/lib/client";
import { NOBODY, type Person, kindOf, ordered } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { isOn, isTardy, namer, sharesOf, thinness, today } from "@/lib/rules";
import type { HistoryEvent, ProfessorTask } from "@/lib/types";
import type { PickTask } from "../draw/FloorPlan";
import { SharedBy, Story, hasStory } from "./TaskDetails";
import css from "./views.module.css";

type Props = { members: Person[]; tasks: ProfessorTask[]; events: HistoryEvent[]; onPick: PickTask; me?: string };

/** Every task by person, with its proof and who checked it. */
export function TaskList({ members, tasks, events, onPick, me }: Props) {
  const nameOf = namer(members), colorOf = colorIn(members);
  if (!tasks.length) return <p className="muted">No tasks yet.</p>;
  // Your own tasks come first, and tasks nobody owns come before everyone.
  const people = [...members].sort((a, b) => Number(b.id === me) - Number(a.id === me));
  const loose = tasks.filter((t) => !members.some((m) => m.id === t.owner_id));
  const groups = [...(loose.length ? [{ person: NOBODY, mine: loose }] : []), ...people.map((m) => ({ person: m, mine: tasks.filter((t) => isOn(t, m.id)) }))];
  return (
    <div className={css.list}>
      <div className={`${css.cols} ${css.head}`} aria-hidden="true"><span>Task</span><span>Due</span><span>Time</span><span>Proof</span><span>Status</span></div>
      {groups.map(({ person, mine }) => {
        const share = person.id ? sharesOf(tasks, person.id) : mine;
        const color = colorOf(person.id);
        const hours = share.reduce((a, t) => a + t.estimated_hours, 0);
        const all = share.length > 0 && share.every((t) => kindOf(t) === "done");
        return (
          <section key={person.id || "nobody"} className={css.group}>
            <div className={css.owner}>
              <h3>{person.id ? <Tag person={color} size="hand">{person.name}</Tag> : person.name}{person.id === me && <span className="small muted"> (you)</span>}</h3>
              <div className={css.bar}><HoursBar tasks={share} person={color} /></div>
              <p className="small">{all ? `All ${hoursText(hours)} confirmed` : hoursLine(share)}</p>
            </div>
            <ul>
              {ordered(mine).map(({ task: t, depth }) => (
                <Row key={t.id} task={t} depth={depth} color={colorOf(t.owner_id)} nameOf={nameOf} colorOf={colorOf} events={events} onPick={onPick} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

const short = (url: string) => url.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

function Proof({ task: t, onPick }: { task: ProfessorTask; onPick: PickTask }) {
  if (!t.proof_value) return <span className="small soft">No proof yet</span>;
  if (t.proof_type === "text") return <button type="button" className={css.url} onClick={(e) => onPick(t.id, e.currentTarget)}><Icon name="file" size={18} /><span>Written note</span></button>;
  const file = t.proof_type === "file" ? t.proof_file : null;
  const url = file ? `/api/files/${t.proof_value}` : t.proof_value;
  return (
    <a className={css.url} href={url} target="_blank" rel="noopener noreferrer nofollow">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {file?.type.startsWith("image/") ? <img className={css.thumb} src={url} alt="" loading="lazy" /> : <Icon name={file ? "file" : "link"} size={18} />}
      <span>{file ? file.name : short(url)}</span>
    </a>
  );
}

function status(t: ProfessorTask, nameOf: (id: string | null) => string, events: HistoryEvent[]): { main: string; more: string } {
  const kind = kindOf(t);
  if (kind === "new") {
    const added = events.findLast((e) => e.type === "added" && e.task_id === t.id);
    return { main: "Not agreed yet", more: added ? `Added by ${added.by_name}, ${shortDate(dayOf(added.at))}` : "" };
  }
  if (kind === "late") return { main: "Overdue", more: `Since ${shortDate(t.due_date)}` };
  if (kind === "todo") return { main: "Not done yet", more: t.due_date === today() ? "Due today" : t.due_date === addDays(today(), 1) ? "Due tomorrow" : `Due ${shortDate(t.due_date)}` };
  if (kind === "submitted") return { main: "Waiting for a check", more: t.submitted_at ? `Sent ${stamp(t.submitted_at)}` : "" };
  const checkers = t.checks.length > 1 ? names(t.checks.map((c) => nameOf(c.by))) : nameOf(t.confirmed_by);
  return {
    main: !t.quality ? "Confirmed" : thinness(t) ? `${QUALITY[t.quality]}, thin proof` : `${QUALITY[t.quality]} proof`,
    more: t.confirmed_at ? `${checkers}, ${stamp(t.confirmed_at)}` : "",
  };
}

type RowProps = { task: ProfessorTask; depth: 0 | 1; color: number; nameOf: (id: string | null) => string; colorOf: ReturnType<typeof colorIn>; events: HistoryEvent[]; onPick: PickTask };

function Row({ task: t, depth, color, nameOf, colorOf, events, onPick }: RowProps) {
  const kind = kindOf(t);
  const { main, more } = status(t, nameOf, events);
  const line = t.proof_note || (t.proof_type === "text" ? `“${t.proof_value}”` : t.description);
  const tardy = t.status !== "todo" && isTardy(t);
  return (
    <li className={`${css.row}${depth ? ` ${css.indent}` : ""}${kind === "new" ? ` ${css.pending}` : ""}${kind === "late" ? ` ${css.overdue}` : ""}`}>
      <div className={css.cols}>
        <div className={css.task}>
          <TaskMark task={t} person={color} />
          <div>
            <button type="button" className={css.title} onClick={(e) => onPick(t.id, e.currentTarget)}>{t.title}</button>
            {line && <p className={`small muted ${css.line}`}>{line}</p>}
            <SharedBy task={t} nameOf={nameOf} />
          </div>
        </div>
        <span className={`${css.due}${kind === "late" ? " red" : ""}`}>{shortDate(t.due_date)}</span>
        <span className={css.time}>{hoursText(t.estimated_hours)}</span>
        <span className={css.meta} aria-hidden="true">{hoursText(t.estimated_hours)}, due {shortDate(t.due_date)}</span>
        <div className={css.proofcell}><Proof task={t} onPick={onPick} /></div>
        <div className={`${css.status}${kind === "late" ? " red" : ""}`}>
          {kind === "done" && t.quality ? <Quality value={t.quality} /> : null}
          <p className="small"><b>{main}</b> <span className={kind === "late" ? undefined : "muted"}>{more}</span>{tardy && <span className="red"> handed in late</span>}</p>
        </div>
      </div>
      {hasStory(t) && <div className={css.story}><Story task={t} nameOf={nameOf} colorOf={colorOf} /></div>}
    </li>
  );
}
