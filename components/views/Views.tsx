"use client";
import { type KeyboardEvent, type ReactNode, useEffect, useId, useRef, useState } from "react";
import { Mark, Pop } from "@/components/kit";
import { dayOf } from "@/lib/client";
import type { Person } from "@/lib/layout";
import { isTardy } from "@/lib/rules";
import type { HistoryEvent, ProfessorTask } from "@/lib/types";
import { DayGrid } from "../draw/DayGrid";
import { HistoryTree } from "../draw/HistoryTree";
import { type PickTask, TaskMap } from "../draw/TaskMap";
import { Timeline } from "../draw/Timeline";
import { WhoDidWhat } from "../draw/WhoDidWhat";
import { TaskCard } from "./TaskDetails";
import { TaskList } from "./TaskList";
import css from "./views.module.css";

export type ViewTab = "work" | "map" | "timeline" | "activity" | "history" | "list";
export type ViewsProps = {
  name: string; members: Person[]; tasks: ProfessorTask[]; events: HistoryEvent[]; created_at: string; deadline: string;
  /** In order. The first one shows when `view` is null or unknown. */
  tabs: ViewTab[];
  view: string | null; onView: (view: ViewTab) => void;
  /** Content of the "work" tab. */
  work?: ReactNode;
  /** Quiet links or buttons at the end of the tab row. */
  tools?: ReactNode;
  /** Buttons above the map, such as "Add a task". */
  mapTools?: ReactNode;
  /** What opens when a task is picked. Defaults to a read-only card. */
  detail?: (id: string, close: () => void) => ReactNode;
  /** Your own member ID. Your tasks come first in the list. */
  me?: string;
};

const TABS: Record<ViewTab, string> = { work: "Your work", map: "Map", timeline: "Timeline", activity: "Activity", history: "History", list: "List" };
const LEADS: Record<ViewTab, string> = {
  work: "",
  map: "The lines go from the project to each person, and from each person to their tasks. Pick any task to open it.",
  timeline: "Each bar runs from the start date through the due date. Thinner bars show subtasks.",
  activity: "One row per person, one square per day. More lines mean more confirmed hours on the day proof was added.",
  history: "Each branch starts when someone adds proof, and joins the group's line again when a teammate confirms it.",
  list: "Every task, with its proof and who checked it.",
};

type Opened = { id: string; from: Element } | null;

/** Which task is open and what it was picked from. */
export function useTaskPop() {
  const [open, setOpen] = useState<Opened>(null);
  return { open, pick: ((id, from) => setOpen({ id, from })) as PickTask, close: () => setOpen(null) };
}

/** The opened task, on a small sheet next to what was picked. It closes if the task disappears. */
export function TaskPop({ open, close, tasks, children }: { open: Opened; close: () => void; tasks: ProfessorTask[]; children: (task: ProfessorTask) => ReactNode }) {
  const task = open && tasks.find((t) => t.id === open.id);
  const gone = !!open && !task;
  useEffect(() => { if (gone) close(); }, [gone, close]);
  if (!open || !task) return null;
  return <Pop key={task.id} title={task.title} anchor={open.from} open onOpenChange={(next) => { if (!next) close(); }} side="right" width={500}>{children(task)}</Pop>;
}

/** One project, seen several ways. */
export function Views({ name, members, tasks, events, created_at, deadline, tabs, view, onView, work, tools, mapTools, detail, me }: ViewsProps) {
  const tab = tabs.find((t) => t === view) ?? tabs[0];
  const { open, pick, close } = useTaskPop();
  const id = useId();
  const list = useRef<HTMLDivElement>(null);
  // Nothing that the arrow keys bring up moves.
  const [still, setStill] = useState(false);
  const from = dayOf(created_at);
  const selected = open?.id ?? null;

  // On a phone the tabs scroll sideways. Keep the current one in sight without moving the page.
  useEffect(() => {
    const row = list.current, el = row?.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!row || !el) return;
    const a = row.getBoundingClientRect(), b = el.getBoundingClientRect();
    if (b.left < a.left) row.scrollLeft -= a.left - b.left + 24;
    else if (b.right > a.right) row.scrollLeft += b.right - a.right + 24;
  }, [tab]);

  const keys = (e: KeyboardEvent) => {
    const at = tabs.indexOf(tab);
    const to = e.key === "ArrowRight" ? at + 1 : e.key === "ArrowLeft" ? at - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = tabs[(to + tabs.length) % tabs.length];
    setStill(true);
    close();
    onView(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };

  return (
    <div className={css.views}>
      <div className={css.top}>
        <div className="tabs" role="tablist" aria-label="Views" ref={list} onKeyDown={keys}>
          {tabs.map((t) => <button key={t} id={`${id}-${t}`} type="button" className="tab" role="tab" aria-selected={t === tab} aria-controls={`${id}-panel`} tabIndex={t === tab ? 0 : -1} onClick={() => { setStill(false); close(); onView(t); }}>{TABS[t]}</button>)}
        </div>
        {(tools || (tab === "map" && mapTools)) && <div className={css.tools}>{tab === "map" && mapTools}{tools}</div>}
      </div>
      <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${tab}`} className={`${css.panel}${still ? " still" : ""}`}>
        {tab === "work" && work}
        {LEADS[tab] && <p className={`muted ${css.lead}`}>{LEADS[tab]}</p>}
        {tab === "map" && <TaskMap name={name} members={members} tasks={tasks} look="progress" selected={selected} onPick={pick} />}
        {tab === "timeline" && <Timeline members={members} tasks={tasks} from={from} to={deadline} selected={selected} onPick={pick} />}
        {(tab === "map" || tab === "timeline") && <StatusKey tasks={tasks} />}
        {tab === "activity" && (
          <>
            <DayGrid members={members} tasks={tasks} from={from} to={deadline} />
            <div className={css.who}>
              <h2>Who did what</h2>
              <p className="muted prose">Hours are estimates. The group agreed on the original plan, and owners agree to any extra work. A teammate or AI checks each task. Owners can&apos;t confirm their own work.</p>
              <WhoDidWhat members={members} tasks={tasks} onPick={pick} />
            </div>
          </>
        )}
        {tab === "history" && <HistoryTree members={members} events={events} tasks={tasks} onPick={pick} />}
        {tab === "list" && <TaskList members={members} tasks={tasks} events={events} onPick={pick} me={me} />}
      </div>
      <TaskPop open={open} close={close} tasks={tasks}>
        {(task) => (detail ? detail(task.id, close) : <TaskCard task={task} tasks={tasks} members={members} />)}
      </TaskPop>
    </div>
  );
}

function StatusKey({ tasks }: { tasks: ProfessorTask[] }) {
  return (
    <ul className={css.key} aria-label="What the patterns mean">
      <li><Mark kind="done" label="" />Confirmed</li>
      <li><Mark kind="submitted" label="" />Waiting for a check</li>
      <li><Mark kind="todo" label="" />Not done yet</li>
      <li><Mark kind="late" label="" />Overdue</li>
      <li><Mark kind="new" label="" />Not agreed yet</li>
      {tasks.some((t) => t.status !== "todo" && isTardy(t)) && <li><Mark kind="done" tardy label="" />Handed in late</li>}
    </ul>
  );
}
