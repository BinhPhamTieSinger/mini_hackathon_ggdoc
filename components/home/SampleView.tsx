"use client";
import { useState } from "react";
import { HistoryTree } from "../draw/HistoryTree";
import { type PickTask, TaskMap } from "../draw/TaskMap";
import { WhoDidWhat } from "../draw/WhoDidWhat";
import { Pop } from "../kit";
import { TaskCard } from "../views/TaskDetails";
import type { ProfessorView } from "@/lib/types";
import css from "./home.module.css";

/** The sample project on the home page, as a map, as contributions or as a history. */
export function SampleView({ project, show }: { project: ProfessorView; show: "map" | "contributions" | "history" }) {
  const { name, tasks, members, events } = project;
  const [picked, setPicked] = useState<{ id: string; from: Element } | null>(null);
  const task = tasks.find(t => t.id === picked?.id);
  const pick: PickTask = (id, from) => setPicked({ id, from });
  return <div className={css.sample}>
    {show === "history" ? <HistoryTree members={members} tasks={tasks} events={events} onPick={pick} first={6} />
      : show === "contributions" ? <WhoDidWhat members={members} tasks={tasks} onPick={pick} />
      : <figure>
        <figcaption className="small muted">A sample project. Pick any task to open it.</figcaption>
        <TaskMap name={name} members={members} tasks={tasks.filter((t) => !t.pending)} selected={picked?.id} onPick={pick} />
      </figure>}
    <Pop title={task?.title ?? "Task"} open={!!task} anchor={picked?.from} onOpenChange={open => { if (!open) setPicked(null); }} width={460}>
      {task && <TaskCard task={task} tasks={tasks} members={members} />}
    </Pop>
  </div>;
}
