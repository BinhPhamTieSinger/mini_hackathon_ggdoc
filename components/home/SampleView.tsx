"use client";
import { useState } from "react";
import { FloorPlan, type PickTask } from "../draw/FloorPlan";
import { HistoryTree } from "../draw/HistoryTree";
import { Pop } from "../kit";
import { TaskCard } from "../views/TaskDetails";
import type { ProfessorView } from "@/lib/types";
import { line } from "@/lib/sketch";
import css from "./home.module.css";

export function SampleView({ project, history = false }: { project: ProfessorView; history?: boolean }) {
  const { tasks, members, events } = project;
  const [picked, setPicked] = useState<{ id: string; from: Element } | null>(null);
  const task = tasks.find(t => t.id === picked?.id);
  const pick: PickTask = (id, from) => setPicked({ id, from });
  return <div className={css.sample}>
    {history ? <HistoryTree members={members} tasks={tasks} events={events} onPick={pick} first={6} /> :
      <figure>
        <figcaption className="small muted">A sample project. Pick any task to open it.</figcaption>
        <FloorPlan members={members} tasks={tasks.filter((t) => !t.pending)} look="progress" selected={picked?.id} onPick={pick} />
        <div className={`hand ${css.notes}`}>
          {["One room for each person", "More floor space means more hours", "Dense lines mean confirmed"].map((note, i) =>
            <div key={note}>
              <svg viewBox="0 0 100 60" aria-hidden="true">
                <path d={line(25, 57, 54 + i * 8, 4, { seed: i, wobble: 1.5, over: 0 })} fill="none" stroke="var(--line-pencil)" strokeWidth="1.4" />
                <circle cx={54+i*8} cy="4" r="3" fill="var(--line-pencil)" />
              </svg>
              {note}
            </div>)}
        </div>
      </figure>}
    <Pop title={task?.title ?? "Task"} open={!!task} anchor={picked?.from} onOpenChange={open => { if (!open) setPicked(null); }} width={460}>
      {task && <TaskCard task={task} tasks={tasks} members={members} />}
    </Pop>
  </div>;
}
