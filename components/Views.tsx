"use client";
import { type ReactNode, useId, useState } from "react";
import { dayOf, shortDate } from "@/lib/client";
import type { Person } from "@/lib/layout";
import { namer } from "@/lib/rules";
import type { HistoryEvent, ProfessorTask } from "@/lib/types";
import { City } from "./City";
import { Contribution } from "./Contribution";
import { Graph } from "./Graph";
import { History } from "./History";
import { TaskMap } from "./TaskMap";
import { Timeline } from "./Timeline";
import { Mark, Proof, SharedBy, Sheet, stateText, totalHours } from "./ui";

const TABS = { map: "Map", timeline: "Timeline", activity: "Activity", history: "History", list: "List" };
export type Tab = keyof typeof TABS;

type Props = {
  name: string; members: Person[]; tasks: ProfessorTask[]; events: HistoryEvent[]; created_at: string; deadline: string;
  tabs: Tab[]; list?: ReactNode; tools?: ReactNode;
  /** Puts who did what above the tabs instead of inside Activity. */
  people?: boolean;
  /** What opens when a task is picked. Defaults to a read-only card. */
  detail?: (id: string) => ReactNode;
};

/** One project, seen five ways. */
export function Views({ name, members, tasks, events, created_at, deadline, tabs, list, tools, people, detail }: Props) {
  const [tab, setTab] = useState<Tab>(tabs[0]);
  const [flat, setFlat] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const id = useId();
  const from = dayOf(created_at);
  const task = tasks.find((t) => t.id === open);
  const move = (by: number) => {
    const next = tabs[(tabs.indexOf(tab) + by + tabs.length) % tabs.length];
    setTab(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return (
    <div className="stack-lg">
      {people && <Contribution members={members} tasks={tasks} pick={setOpen} />}
      <div className="views-top" style={people ? { marginTop: 32 } : undefined}>
        <div className="tabs" role="tablist" aria-label="Views" onKeyDown={(e) => { if (e.key === "ArrowRight") move(1); if (e.key === "ArrowLeft") move(-1); }}>
          {tabs.map((t) => <button key={t} id={`${id}-${t}`} type="button" role="tab" aria-selected={t === tab} aria-controls={`${id}-panel`} tabIndex={t === tab ? 0 : -1} onClick={() => setTab(t)}>{TABS[t]}</button>)}
        </div>
        {(tab === "map" || tools) && <div className="row">
          {tab === "map" && (
            <div className="seg" role="group" aria-label="Map style">
              <button type="button" aria-pressed={flat} onClick={() => setFlat(true)}>2D</button>
              <button type="button" aria-pressed={!flat} onClick={() => setFlat(false)}>3D</button>
            </div>
          )}
          {tools}
        </div>}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} className="stack-lg">
        {tab === "map" && (flat ? <TaskMap name={name} members={members} tasks={tasks} pick={setOpen} /> : <City members={members} tasks={tasks} pick={setOpen} />)}
        {tab === "timeline" && <Timeline members={members} tasks={tasks} from={from} to={deadline} pick={setOpen} />}
        {(tab === "map" || tab === "timeline") && <Legend />}
        {tab === "activity" && <><Graph members={members} tasks={tasks} from={from} to={deadline} fill />{!people && <><h3>Who did what</h3><Contribution members={members} tasks={tasks} pick={setOpen} /></>}</>}
        {tab === "history" && <History members={members} events={events} />}
        {tab === "list" && list}
      </div>
      {task && <Sheet label={task.title} close={() => setOpen(null)}>{detail ? detail(task.id) : <TaskCard task={task} tasks={tasks} members={members} />}</Sheet>}
    </div>
  );
}

/** The 3D view on its own, for the home page. */
export function CityCard({ members, tasks }: { members: Person[]; tasks: ProfessorTask[] }) {
  const [open, setOpen] = useState<string | null>(null);
  const task = tasks.find((t) => t.id === open);
  return (
    <>
      <City members={members} tasks={tasks} pick={setOpen} height={400} />
      {task && <Sheet label={task.title} close={() => setOpen(null)}><TaskCard task={task} tasks={tasks} members={members} /></Sheet>}
    </>
  );
}

const Legend = () => (
  <div className="legend" aria-hidden="true" style={{ marginTop: 0 }}>
    <span><i className="key done" />confirmed</span><span><i className="key done tardy" />handed in late</span><span><i className="key late" />overdue</span>
    <span><i className="key submitted" />waiting for a check</span><span><i className="key todo" />not done yet</span><span><i className="key new" />not agreed yet</span>
  </div>
);

/** Who owns it, what it belongs to and what belongs to it. */
export function TaskFacts({ task: t, tasks, members }: { task: ProfessorTask; tasks: ProfessorTask[]; members: Person[] }) {
  const parent = tasks.find((x) => x.id === t.parent_id);
  const subs = tasks.filter((x) => x.parent_id === t.id);
  const who = (id: string | null) => (id ? namer(members)(id) : "No owner yet");
  return (
    <div className="stack">
      <div className="stack" style={{ gap: 6 }}>
        <p className="state on"><Mark task={t} />{stateText(t)}</p>
        <h2>{t.title}</h2>
        {t.description && <p className="muted">{t.description}</p>}
      </div>
      <dl className="facts-list">
        <div><dt>Owner</dt><dd>{who(t.owner_id)}{t.partner_ids.length > 0 && <><br /><SharedBy task={t} nameOf={who} /></>}</dd></div>
        <div><dt>Time</dt><dd>{totalHours([t])}</dd></div>
        <div><dt>Dates</dt><dd>{shortDate(t.start_date)} to {shortDate(t.due_date)}</dd></div>
        {parent && <div><dt>Part of</dt><dd>{parent.title}</dd></div>}
      </dl>
      {subs.length > 0 && <div className="stack" style={{ gap: 8 }}><h3>Subtasks</h3><ul className="stack" style={{ gap: 8 }}>{subs.map((s) => <li key={s.id} className="row" style={{ gap: 10, flexWrap: "nowrap" }}><Mark task={s} /><span>{s.title} <span className="muted">{who(s.owner_id)}</span></span></li>)}</ul></div>}
    </div>
  );
}

function TaskCard(props: { task: ProfessorTask; tasks: ProfessorTask[]; members: Person[] }) {
  const nameOf = namer(props.members);
  return (
    <div className="stack-lg">
      <TaskFacts {...props} />
      {(props.task.proof_value || props.task.moves.length > 0 || props.task.reply) && <div className="stack" style={{ gap: 8 }}><h3>{props.task.proof_value ? "Proof" : "On record"}</h3><Proof task={props.task} nameOf={nameOf} /></div>}
    </div>
  );
}
