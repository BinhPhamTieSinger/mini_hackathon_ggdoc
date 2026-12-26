"use client";
import { type KeyboardEvent, type PointerEvent, useMemo, useRef, useState } from "react";
import { type Person, type Tower, camera, cityLayout, look } from "@/lib/layout";
import type { ProfessorTask } from "@/lib/types";
import { Icon } from "./icons";
import { type PickTask, taskLine, useWidth } from "./TaskMap";
import { stateText } from "./ui";

type Point = [number, number];
const START = -0.62;
const r1 = (n: number) => Math.round(n * 10) / 10;

/** The task tree in 3D: a street per person, a tower per task, taller for more hours. Drag to turn it. */
export function City({ members, tasks, pick, height: tallest = 460 }: { members: Person[]; tasks: ProfessorTask[]; pick: PickTask; height?: number }) {
  const [ref, width] = useWidth(560);
  const height = Math.min(tallest, Math.round(width * 0.8));
  const [turn, setTurn] = useState(START);
  const [over, setOver] = useState<string | null>(null);
  const drag = useRef<{ x: number; turn: number; moved: boolean } | null>(null);
  const city = useMemo(() => cityLayout(members, tasks), [members, tasks]);

  const cam = camera(turn);
  const [mx, my] = [city.long / 2 - 0.9, city.wide / 2];
  const raw = (x: number, y: number, z = 0) => cam.see(x - mx, y - my, z);
  const edge = { x0: -1.8, x1: city.long, y0: -0.6, y1: city.wide + 0.6 };
  const corners = [edge.x0, edge.x1].flatMap((x) => [edge.y0, edge.y1].map((y) => raw(x, y)));
  const tops = city.streets.flatMap((s) => s.towers.map((t) => raw(t.x + t.size / 2, t.y + t.size / 2, t.tall + 0.3)));
  const pts = [...corners, ...tops];
  const [left, right] = [Math.min(...pts.map((p) => p[0])), Math.max(...pts.map((p) => p[0]))];
  const [top, bottom] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
  const scale = Math.min((width - 72) / (right - left), (height - 48) / (bottom - top));
  const see = (x: number, y: number, z = 0): Point => {
    const [a, b] = raw(x, y, z);
    return [r1((a - (left + right) / 2) * scale + width / 2), r1((b - (top + bottom) / 2) * scale + height / 2 + 8)];
  };
  const shape = (...p: Point[]) => `M${p.map((q) => q.join(" ")).join("L")}Z`;
  const line = (a: Point, b: Point) => `M${a.join(" ")}L${b.join(" ")}`;

  const grid: string[] = [];
  for (let x = Math.ceil(edge.x0); x <= edge.x1; x++) grid.push(line(see(x, edge.y0), see(x, edge.y1)));
  for (let y = 0; y <= city.wide; y++) grid.push(line(see(edge.x0, y), see(edge.x1, y)));

  const towers = city.streets.flatMap((s) => s.towers).sort((a, b) => cam.depth(a.x + a.size / 2, a.y + a.size / 2) - cam.depth(b.x + b.size / 2, b.y + b.size / 2));
  const shown = towers.find((t) => t.task.id === over);

  const down = (e: PointerEvent) => { drag.current = { x: e.clientX, turn, moved: false }; };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < 5) return;
    if (!d.moved) e.currentTarget.setPointerCapture(e.pointerId);
    d.moved = true;
    setTurn(d.turn - (e.clientX - d.x) * 0.008);
  };
  // Cleared a moment later, so letting go after a drag doesn't also open a task.
  const up = () => { const d = drag.current; if (d?.moved) setTimeout(() => { drag.current = null; }); else drag.current = null; };
  const open = (t: Tower) => { if (!drag.current?.moved) pick(t.task.id); };
  const key = (e: KeyboardEvent, t: Tower) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(t.task.id); } };

  return (
    <div className="city" ref={ref}>
      <svg width={width} height={height} role="group" aria-label="Tasks in 3D" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <path className="ground" d={grid.join("")} />
        <path className="edge trunk" d={line(see(-1.2, city.streets[0].y), see(-1.2, city.streets.at(-1)!.y)) + city.streets.map((s) => line(see(-1.2, s.y), see(Math.max(0.4, s.end), s.y))).join("")} />
        {city.links.map((l) => <path key={l.key} className={`edge ${l.look} shared`} d={line(see(l.x, l.y0), see(l.x, l.y1))} />)}
        {towers.map((t) => {
          const { x, y, size: s, tall: z } = t;
          const [X, Y] = [x + s, y + s];
          const wall = (a: Point, b: Point) => shape(see(...a), see(...b), see(...b, z), see(...a, z));
          return (
            <g
              key={t.task.id} className={`tower ${look(t.task)}`} role="button" tabIndex={0} aria-label={`${t.task.title}. ${stateText(t.task)}. ${taskLine(t.task)}`}
              onClick={() => open(t)} onKeyDown={(e) => key(e, t)} onPointerEnter={() => setOver(t.task.id)} onPointerLeave={() => setOver(null)}
              onFocus={() => setOver(t.task.id)} onBlur={() => setOver(null)}
            >
              {cam.faces.east && <path className="side a" d={wall([X, y], [X, Y])} />}
              {cam.faces.west && <path className="side a" d={wall([x, y], [x, Y])} />}
              {cam.faces.south && <path className="side b" d={wall([x, Y], [X, Y])} />}
              {cam.faces.north && <path className="side b" d={wall([x, y], [X, y])} />}
              <path className="roof" d={shape(see(x, y, z), see(X, y, z), see(X, Y, z), see(x, Y, z))} />
              {t.kind === "submitted" && <circle className="lamp" cx={see(x + s / 2, y + s / 2, z)[0]} cy={see(x + s / 2, y + s / 2, z)[1]} r={Math.max(2.5, scale * 0.11)} />}
            </g>
          );
        })}
        {city.streets.map((s) => {
          const [x, y] = see(-1.55, s.y);
          return <text key={s.person.id} x={x} y={y + 4} textAnchor={Math.cos(turn) >= 0 ? "end" : "start"}>{s.person.name}</text>;
        })}
      </svg>
      {shown && (() => {
        const [x, y] = see(shown.x + shown.size / 2, shown.y + shown.size / 2, shown.tall);
        return <div className="city-tip" aria-hidden="true" style={{ left: Math.min(Math.max(x, 110), width - 110), top: Math.max(y, 64) }}><b>{shown.task.title}</b>{taskLine(shown.task)}</div>;
      })()}
      <div className="city-turn">
        <button type="button" className="btn icon" aria-label="Turn left" onClick={() => setTurn((v) => v + Math.PI / 8)}><Icon name="left" /></button>
        <button type="button" className="btn icon" aria-label="Turn right" onClick={() => setTurn((v) => v - Math.PI / 8)}><Icon name="right" /></button>
      </div>
    </div>
  );
}
