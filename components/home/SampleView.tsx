"use client";
import { useState } from "react";
import { HistoryTree } from "../draw/HistoryTree";
import { type PickTask, TaskMap } from "../draw/TaskMap";
import { Pop } from "../kit";
import { TaskCard } from "../views/TaskDetails";
import type { ProfessorView } from "@/lib/types";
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
        <TaskMap name={project.name} members={members} tasks={tasks.filter((t) => !t.pending)} look="progress" selected={picked?.id} onPick={pick} />
        <div className={`hand ${css.notes}`}>
          {["One line to each person", "Then one to each of their tasks", "A dashed line isn’t done yet"].map((note) => <div key={note}>{note}</div>)}
        </div>
      </figure>}
    <Pop title={task?.title ?? "Task"} open={!!task} anchor={picked?.from} onOpenChange={open => { if (!open) setPicked(null); }} width={460}>
      {task && <TaskCard task={task} tasks={tasks} members={members} />}
    </Pop>
  </div>;
}
