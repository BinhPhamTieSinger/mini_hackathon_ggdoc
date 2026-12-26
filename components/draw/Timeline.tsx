"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { STATE, Tag, stateText } from "@/components/kit";
import { addDays, daysBetween, hoursText, shortDate } from "@/lib/client";
import { type Person, groups, kindOf } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { isTardy, today } from "@/lib/rules";
import { box, hatch, line, seedOf } from "@/lib/sketch";
import type { ProfessorTask } from "@/lib/types";
import type { PickTask } from "./FloorPlan";
import css from "./timeline.module.css";

type Props = { members: Person[]; tasks: ProfessorTask[]; from: string; to: string; selected?: string | null; onPick?: PickTask };

export function Timeline({ members, tasks, from, to, selected, onPick }: Props) {
  const first = tasks.reduce((d, t) => t.start_date < d ? t.start_date : d, from);
  const last = tasks.reduce((d, t) => t.due_date > d ? t.due_date : d, to);
  const count = Math.max(7, daysBetween(first, last) + 1);
  const now = daysBetween(first, today());
  const color = colorIn(members);
  const viewport = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(800);
  useLayoutEffect(() => {
    const el = viewport.current!;
    const measure = () => setWidth(el.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  const compact = width < 680;
  const label = compact ? 0 : Math.min(300, Math.round(width * .31));
  const track = Math.max(width - label - 6, count * (compact ? 14 : 18));
  const unit = track / count;
  const nowX = (now + .5) * unit;
  const dueX = (daysBetween(first, to) + 1) * unit;
  const inRange = now >= 0 && now < count;
  const scroll = track + label > width;
  useLayoutEffect(() => {
    if (scroll && inRange) viewport.current!.scrollLeft = nowX - (width - label) * .7;
  }, [scroll, inRange, nowX, width, label]);

  const dates = Array.from({ length: count }, (_, i) => addDays(first, i));
  return <div ref={viewport} className={css.viewport} role="region" aria-label="Task timeline" tabIndex={scroll ? 0 : undefined}>
    <div className={css.chart} style={{ width: track + label }}>
      <div className={css.axis} style={{ left: label }} aria-hidden="true">
        {dates.map((date, i) => {
          if (new Date(date + "T00:00:00Z").getUTCDay() !== 1) return null;
          const x = i * unit;
          return <div className={css.week} key={date} style={{ left: x }}>
            {x >= 25 && x <= track-25 && (!inRange || Math.abs(x-nowX) > 57) && <span>{shortDate(date)}</span>}
          </div>;
        })}
        {inRange && <div className={css.today} style={{ left: nowX }}>
          <span style={{ left: Math.max(24-nowX, Math.min(0, track-nowX-24)) }}>Today</span>
        </div>}
        <div className={css.due} style={{ left: dueX }}><span style={{ right: Math.min(0, dueX-78) }}>Due {shortDate(to)}</span></div>
      </div>
      {groups(members, tasks, true).map(({ person, rows }) => (
        <section key={person.id} data-person={color(person.id)} aria-label={person.name}>
          <h3 title={person.name} style={{ maxWidth: label || width-8 }}><Tag person={color(person.id)} size={compact ? "hand" : "large"}>{person.name}</Tag></h3>
          {rows.map(({ task: t, depth }) => {
            const x = daysBetween(first, t.start_date) * unit;
            const w = Math.max(1, daysBetween(t.start_date, t.due_date)+1) * unit;
            const sub = depth || !!t.parent_id;
            const h = sub ? 12 : 18;
            const kind = kindOf(t);
            const late = kind === "late";
            const tardy = t.status !== "todo" && isTardy(t);
            const seed = seedOf(t.id);
            const right = x + w > track * .55;
            const shared = t.partner_ids.length > 0 ? " (shared)" : "";
            const title = t.title + shared;
            const text = `${title}. ${stateText(t)}. ${shortDate(t.start_date)} to ${shortDate(t.due_date)}, ${hoursText(t.estimated_hours)}`;
            const El = onPick ? "button" : "div";
            return <El key={t.id} className={css.row} type={onPick ? "button" : undefined}
              aria-label={text} title={text} data-selected={selected === t.id} data-compact={compact}
              onFocus={e => {
                if (!scroll || !e.currentTarget.matches(":focus-visible")) return;
                const el = viewport.current!;
                if (x + w < el.scrollLeft || x > el.scrollLeft + width - label) el.scrollLeft = x - 16;
              }}
              onClick={onPick ? e => onPick(t.id, e.currentTarget) : undefined}>
              <span className={`${css.title} ${sub ? "small muted" : ""}`}
                style={compact ? scroll ? { maxWidth: width-10 } : { marginLeft: right ? 0 : x, marginRight: right ? track-x-w : 0, textAlign: right ? "right" : "left" } : { width: label, paddingLeft: sub ? 26 : 4 }}>
                <span>{title}</span>
                {!compact && (late || tardy) && <span className="small red" style={{ display: "block" }}>{tardy ? "Handed in late" : STATE[kind]}</span>}
              </span>
              <span className={css.track} style={{ width: track }}>
                <svg width={w} height={h} style={{ left: x }} aria-hidden="true">
                  <rect width={w} height={h} fill={kind === "done" ? "var(--person)" : kind === "new" ? "var(--trace)" : "var(--person-pale)"} />
                  {(kind === "done" || kind === "submitted") && <path d={hatch(0,0,w,h,{ gap: kind === "done" ? 6 : 13, seed, jitter: .4 })} stroke="var(--line-ink)" opacity=".8" />}
                  <path d={box(0,0,w,h,{ seed, over: 2, wobble: .3 })} stroke={late ? "var(--line-red)" : "var(--line-ink)"} strokeDasharray={kind === "new" ? "1.5 3" : kind === "todo" ? "6 4" : undefined} strokeWidth="1.4" fill="none" />
                  {late && <path d={line(w*.3,h/2,w*.7,h/2,{over:0})} stroke="var(--line-red)" strokeWidth="2" />}
                  {tardy && <path d={`M${w-8} 0h8v8Z`} fill="var(--line-red)" />}
                </svg>
              </span>
              {compact && (tardy || kind !== "done") && <span className={`small ${late || tardy ? "red" : "muted"} ${css.status}`}>{tardy ? "Handed in late" : STATE[kind]}</span>}
            </El>;
          })}
          {!rows.length && <p className="small muted">No tasks yet.</p>}
        </section>
      ))}
    </div>
  </div>;
}
