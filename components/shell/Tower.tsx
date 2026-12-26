"use client";
import Link from "next/link";
import type { CSSProperties } from "react";
import type { Part, Storey } from "@/lib/parts";
import { hatch, ink, line, poly } from "@/lib/sketch";
import { FIGURE, PLANTS, type Plant } from "./plants";
import css from "./shell.module.css";

type Size = "side" | "phone";
type Spot = [plant: Plant, x: number, y: number, scale: number];
/** Every storey is x, y, width and height including its roof. The front starts 13 lower and ends 18 earlier. */
const LAYOUT: Record<Size, { w: number; h: number; ground: number; figure: [number, number]; boxes: Record<Part, [number, number, number, number]>; window: [number, number, number, number]; plants: Partial<Record<Part | "ground", Spot[]>> }> = {
  side: {
    w: 290, h: 418, ground: 405, figure: [274, 404], window: [132, 26, 66, 46],
    boxes: { create: [0, 3, 188, 71], join: [44, 61, 218, 79], divide: [10, 127, 164, 67], agree: [0, 181, 246, 91], work: [58, 259, 194, 73], professor: [22, 319, 232, 85] },
    plants: { ground: [["cypress", 4, 405, 1]], professor: [["pine", 38, 329, 1]], agree: [["bush", 188, 192.5, 1], ["tree", 212, 190, 1]], divide: [["bush", 27, 137.8, 1.13]], join: [["bush", 208, 72.4, 1], ["tree", 230, 71, 0.83]], create: [["bush", 122, 13.8, 1.21], ["sapling", 150, 12, 1]] },
  },
  phone: {
    w: 358, h: 536, ground: 521, figure: [353, 520], window: [214, 24, 74, 71],
    boxes: { create: [0, 3, 250, 89], join: [56, 79, 294, 97], divide: [12, 163, 254, 89], agree: [0, 239, 344, 109], work: [80, 335, 266, 93], professor: [26, 415, 318, 105] },
    plants: { ground: [["cypress", 6, 521, 1.09]], professor: [["pine", 52, 425, 1.18]], agree: [["bush", 284, 250.6, 1.17], ["tree", 312, 248, 1.12]], divide: [["bush", 33, 173.9, 1.34]], join: [["bush", 278, 90.5, 1.18], ["tree", 308, 88.5, 1]], create: [["bush", 170, 13.9, 1.41], ["sapling", 206, 12, 1.09]] },
  },
};
const DX = 18, DY = 13;

function Growth({ spots, x = 0, y = 0 }: { spots?: Spot[]; x?: number; y?: number }) {
  return spots?.map(([plant, px, py, s]) => {
    const { leaf, lines, trunk } = PLANTS[plant];
    return (
      <g key={plant + px} transform={`translate(${px - x} ${py - y}) scale(${s})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
        {trunk && <path d={trunk} stroke="var(--line-ink)" strokeWidth="1.6" />}
        <path d={leaf} fill="var(--leaf)" /><path d={lines} stroke="var(--leaf-deep)" strokeWidth="1.2" />
      </g>
    );
  });
}

function Drawing({ part, size, state }: { part: Part; size: Size; state: "open" | "here" | "shut" }) {
  const { boxes, window: win, plants } = LAYOUT[size];
  const [x, y, w, h] = boxes[part];
  const fw = w - DX, seed = part.length * 7 + part.charCodeAt(0);
  const roof = poly([[0, DY], [DX, 0], [w, 0], [fw, DY]]), side = poly([[fw, DY], [w, 0], [w, h - DY], [fw, h]]);
  const edges: [number, number, number, number][] = [[0, DY, fw, DY], [fw, DY, fw, h], [fw, h, 0, h], [0, h, 0, DY], [0, DY, DX, 0], [DX, 0, w, 0], [w, 0, fw, DY], [w, 0, w, h - DY], [w, h - DY, fw, h]];
  const [wx, wy, ww, wh] = win;
  const panes: [number, number, number, number][] = [[wx, wy, wx + ww, wy], [wx + ww, wy, wx + ww, wy + wh], [wx + ww, wy + wh, wx, wy + wh], [wx, wy + wh, wx, wy], [wx + ww / 3, wy, wx + ww / 3, wy + wh], [wx + (ww * 2) / 3, wy, wx + (ww * 2) / 3, wy + wh], [wx, wy + wh / 3, wx + ww, wy + wh / 3]];
  return (
    <svg className={css.drawing} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" aria-hidden="true">
      {state === "shut" ? (
        <>
          <path d={`${poly([[0, DY], [DX, 0], [w, 0], [w, h - DY], [fw, h], [0, h]])}`} fill="var(--paper)" opacity=".45" />
          <path d={edges.map((e) => line(...e, { seed, over: 1.5, wobble: 0.3 })).join(" ")} fill="none" stroke="var(--line-pencil)" strokeWidth="1.2" strokeDasharray="7 4" />
          {part === "professor" && <path d={panes.map((e) => line(...e, { seed, over: 1, wobble: 0.2 })).join(" ")} fill="none" stroke="var(--line-pencil)" strokeWidth="1" strokeDasharray="5 4" />}
        </>
      ) : (
        <>
          <path d={roof} fill={state === "here" ? "var(--shade)" : "var(--paper)"} />
          <path d={side} fill={state === "here" ? "var(--ink-hover)" : "var(--shade)"} />
          <path className={css.front} d={poly([[0, DY], [fw, DY], [fw, h], [0, h]])} fill={state === "here" ? "var(--ink)" : "var(--paper)"} />
          <g transform={`matrix(1 ${-DY / DX} 0 1 ${fw} ${DY})`}><path d={hatch(0, 0, DX, h - DY, { gap: 5, seed, jitter: 0.6 })} fill="none" stroke="var(--line-ink)" strokeWidth=".8" opacity=".7" /></g>
          {part === "professor" && <><path d={poly([[wx, wy], [wx + ww, wy], [wx + ww, wy + wh], [wx, wy + wh]])} fill="var(--light)" /><path d={panes.map((e, i) => ink(...e, { seed: seed + i, over: 1.5, weight: 1.2, wobble: 0.2 })).join(" ")} fill="var(--line-ink)" /></>}
          <path d={edges.map((e, i) => ink(...e, { seed: seed + i * 3, over: 4, weight: 1.6, wobble: 0.35 })).join(" ")} fill="var(--line-ink)" />
          <Growth spots={plants[part]} x={x} y={y} />
        </>
      )}
    </svg>
  );
}

/** The menu: six storeys, one for each part of the project. */
export function Tower({ part, floors, size = "side", href, go }: { part: Part; floors: Storey[]; size?: Size; href?: (part: Part) => string; go?: (part: Part) => void }) {
  const L = LAYOUT[size];
  const pct = (v: number) => `${(v / L.w) * 100}%`;
  return (
    <nav aria-label="Parts of the project" className={`${css.tower} ${size === "phone" ? css.big : ""}`} style={{ height: L.h }}>
      <svg className={css.drawing} viewBox={`0 0 ${L.w} ${L.h}`} preserveAspectRatio="none" aria-hidden="true">
        <path d={ink(-10, L.ground, L.w + 2, L.ground - 1, { seed: 3, weight: 2, wobble: 0.8 })} fill="var(--line-ink)" />
        {[0.06, 0.34, 0.62, 0.86].map((t, i) => <path key={t} d={hatch(L.w * t, L.ground + 3, 30, 9, { gap: 7, seed: i + 2 })} fill="none" stroke="var(--line-pencil)" strokeWidth=".9" />)}
        <Growth spots={L.plants.ground} />
        <path d={FIGURE} transform={`translate(${L.figure[0]} ${L.figure[1]})`} fill="none" stroke="var(--line-ink)" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      <ol>
        {floors.map((f, i) => {
          const [x, y, w, h] = L.boxes[f.key];
          const here = f.key === part, link = f.open && !!href;
          const state = here ? "here" : f.open ? "open" : "shut";
          const body = (
            <>
              <Drawing part={f.key} size={size} state={state} />
              <span className={css.label} style={{ paddingRight: `${(DX / w) * 100 + 5}%` }}>
                <span className={css.move}>
                  <span className={css.number} aria-hidden="true">{i + 1}</span>
                  <span className={css.words}><span className={css.name}>{f.name}</span>{size === "phone" && <span className={css.line}>{f.line}</span>}</span>
                </span>
                {size === "side" && f.count && <span className={`${css.count} num`}>{f.count}</span>}
                {!f.open && !here && <span className="sr">, not open yet</span>}
              </span>
            </>
          );
          const style = { left: pct(x), width: pct(w), top: y, height: h, zIndex: 6 - i } as CSSProperties;
          return (
            <li key={f.key} className={css[state]} style={style}>
              {link ? (
                <Link href={href(f.key)} aria-current={here ? "page" : undefined} onClick={(e) => { if (go && !e.metaKey && !e.ctrlKey && !e.shiftKey) { e.preventDefault(); go(f.key); } }}>{body}</Link>
              ) : <div aria-current={here ? "page" : undefined}>{body}</div>}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
