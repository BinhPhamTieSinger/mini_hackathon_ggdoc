"use client";
import { useLayoutEffect, useMemo, useRef, useState, useEffect } from "react";
import { hoursText, shortDate } from "@/lib/client";
import { type Person, kindOf, look, mapLayout } from "@/lib/layout";
import { flagsOf, isTardy, team, thinness } from "@/lib/rules";
import type { ProfessorTask } from "@/lib/types";
import { Icon } from "./icons";
import { Mark, Quality } from "./ui";

const useMeasure = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Width of an element, so layouts can be worked out in real pixels. */
export function useWidth(start: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(start);
  useMeasure(() => {
    const el = ref.current!;
    const read = () => setWidth(Math.max(280, Math.floor(el.clientWidth)));
    read();
    const watch = new ResizeObserver(read);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, width] as const;
}

export type PickTask = (id: string) => void;
type Props = { name: string; members: Person[]; tasks: ProfessorTask[]; pick: PickTask };

export function taskLine(t: ProfessorTask): string {
  const kind = kindOf(t);
  const h = `${hoursText(t.estimated_hours)}${team(t).length > 1 ? `, shared by ${team(t).length}` : ""}${t.status !== "todo" && isTardy(t) ? ", late" : ""}${flagsOf(t).some((f) => f.kind === "ai") ? ", AI check" : ""}`;
  if (kind === "new") return `${h}, ${t.owner_id ? "waiting for a yes" : "needs an owner"}`;
  if (kind === "late") return `${h}, overdue since ${shortDate(t.due_date)}`;
  const thin = !!thinness(t);
  if (kind === "submitted") return thin ? `${h}, thin proof, needs ${t.checks.length ? "one more check" : "a check"}` : `${h}, proof needs a check`;
  return kind === "done" ? (thin ? `${h}, thin proof` : h) : `${h}, due ${shortDate(t.due_date)}`;
}

export function TaskMap({ name, members, tasks, pick }: Props) {
  const [ref, width] = useWidth(1000);
  const { nodes, edges, height } = useMemo(() => mapLayout(members, tasks, width), [members, tasks, width]);
  return (
    <div className="map" ref={ref} style={{ height }}>
      <svg width={width} height={height} aria-hidden="true">
        {edges.map((e) => <path key={e.key} className={`edge ${e.look}`} d={e.d} />)}
      </svg>
      <ul>
        {nodes.map((n) => {
          const box = { left: n.x, top: n.y, width: n.w, height: n.h };
          if (n.person) return <li key={n.key} className={`node person${n.person.id ? "" : " none"}`} style={box}><span>{n.person.name}</span></li>;
          if (!n.row) return <li key={n.key} className="node root" style={box}><span>{name}</span></li>;
          const t = n.row.task;
          return (
            <li key={n.key} style={{ ...box, position: "absolute" }}>
              <button type="button" className={`node task-node ${look(t)}`} onClick={() => pick(t.id)}>
                <Mark task={t} />
                <span className="node-text"><b>{t.title}</b><small>{taskLine(t)}</small></span>
                {t.proof_value && <span className="node-proof"><Icon name={t.proof_type === "link" ? "link" : "file"} size={14} />{t.quality && <Quality value={t.quality} />}<span className="sr">{{ link: "Link proof", file: "File proof", text: "Written proof" }[t.proof_type!]}</span></span>}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
