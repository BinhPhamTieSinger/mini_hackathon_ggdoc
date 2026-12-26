"use client";
import { useEffect, useRef } from "react";
import type { Part } from "@/lib/parts";
import { arc } from "../kit/fly";
import css from "./shell.module.css";

type Shape = "tower" | "phone" | "wide";
/** Where the sun stands during each part. The day starts at Create and ends with the moon at Professor. */
const SUN: Record<Shape, Record<Part, [number, number]>> = {
  tower: { create: [345, 403], join: [350, 261], divide: [338, 127], agree: [290, 42], work: [14, 236], professor: [330, 52] },
  phone: { create: [228, 47], join: [220, 31], divide: [204, 21], agree: [185, 17], work: [154, 31], professor: [190, 26] },
  wide: { create: [780, 90], join: [780, 80], divide: [780, 60], agree: [780, 50], work: [780, 60], professor: [780, 60] },
};
const SHAPE: Record<Shape, string> = { tower: css.atTower, phone: css.atPhone, wide: css.atWide };
const DISC = "M0.4 -18.4C10.6 -18.2 18.6 -10 18.4 0.4C18.3 10.4 10.2 18.6 -0.2 18.5C-10.4 18.4 -18.5 10.2 -18.4 -0.2C-18.3 -10.5 -10 -18.6 0.6 -18.3";
const MOON = "M3.6 -13.6C-6.4 -14.2 -13.8 -6.6 -13.4 1.6C-13 9.6 -6.6 14.4 0.8 14.2C7.4 14 12.6 10 14 5.8C8.6 6.8 2.8 4.8 0.2 -0.6C-2 -5.4 -0.4 -10.4 3.6 -13.6Z";

/** The marker sky with its sun. Put it in a box with position: relative. */
export function Sky({ part, shape }: { part: Part; shape: Shape }) {
  const sun = useRef<HTMLSpanElement>(null);
  const [x, y] = SUN[shape][part];
  const last = useRef<[number, number]>([x, y]);
  useEffect(() => {
    const [fx, fy] = last.current;
    last.current = [x, y];
    if (sun.current && (fx !== x || fy !== y)) arc(sun.current, { x: fx - x, y: fy - y }, { x: 0, y: 0 }, { shadow: false });
  }, [x, y]);
  return (
    <div className={`${css.sky} ${SHAPE[shape]}`} aria-hidden="true">
      <i style={{ background: `var(--sky-${part})` }} />
      <span ref={sun} style={{ left: x, top: y }}>
        <svg width="42" height="42" viewBox="-21 -21 42 42"><path d={part === "professor" ? MOON : DISC} fill="var(--light)" stroke="var(--line-ink)" strokeWidth="1.5" strokeLinecap="round" /></svg>
      </span>
    </div>
  );
}
