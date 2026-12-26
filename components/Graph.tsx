"use client";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { addDays, dayOf, daysBetween, hoursText, shortDate } from "@/lib/client";
import { isOverdue, isTardy, sharesOf, today } from "@/lib/rules";
import type { ProfessorTask } from "@/lib/types";

type Props = { members: { id: string; name: string }[]; tasks: ProfessorTask[]; from: string; to: string; fill?: boolean };

/** Shade shows hours of confirmed work, on the day its proof came in. */
const level = (h: number) => (h <= 0 ? 0 : h < 1.5 ? 1 : h < 2 ? 2 : h < 3 ? 3 : 4);

export function Graph({ members, tasks, from, to, fill = false }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [tip, setTip] = useState<{ text: string; x: number; y: number } | null>(null);
  const now = today();
  const last = tasks.reduce((d, t) => (t.submitted_at && dayOf(t.submitted_at) > d ? dayOf(t.submitted_at) : d), to);
  const count = Math.max(7, daysBetween(from, last) + 1);
  const days = Array.from({ length: count }, (_, i) => addDays(from, i));
  const nowAt = days.indexOf(now);

  useEffect(() => {
    const el = scroller.current;
    const mark = el?.querySelector<HTMLElement>(".now");
    if (el && mark && el.scrollWidth > el.clientWidth) el.scrollLeft = mark.offsetLeft - el.clientWidth * 0.7;
  }, [nowAt]);

  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener("scroll", hide, true);
    return () => window.removeEventListener("scroll", hide, true);
  }, [tip]);

  const show = (el: HTMLElement, text: string) => {
    const r = el.getBoundingClientRect();
    setTip({ text, x: Math.min(Math.max(r.left + r.width / 2, 140), window.innerWidth - 140), y: r.top });
  };

  return (
    <div className={`graph${fill ? " fill" : ""}${count > 24 ? " wide" : ""}`} style={{ "--days": count } as CSSProperties}>
      <div className="graph-scroll" ref={scroller}>
        <div className="graph-grid">
          <div className="graph-name" aria-hidden="true" />
          {days.map((d, i) => {
            const monday = new Date(`${d}T00:00:00Z`).getUTCDay() === 1;
            return (
              <div key={d} className={`graph-day${d === now ? " now" : ""}`} aria-hidden="true">
                {(monday || (i === 0 && new Date(`${d}T00:00:00Z`).getUTCDay() < 5)) && i < count - 1 && <span>{shortDate(d)}</span>}
              </div>
            );
          })}
          {members.map((m) => {
            const mine = sharesOf(tasks, m.id);
            return [
              <div key={m.id} className="graph-name"><span title={m.name}>{m.name}</span></div>,
              ...days.map((d, i) => {
                const sent = mine.filter((t) => t.submitted_at && dayOf(t.submitted_at) === d);
                const done = sent.filter((t) => t.status === "done");
                const waiting = sent.filter((t) => t.status === "submitted");
                const due = mine.filter((t) => t.due_date === d && t.status === "todo" && !t.pending);
                const late = due.some((t) => isOverdue(t, now));
                const style = { "--d": i } as CSSProperties;
                if (!sent.length && !due.length) return <span key={m.id + d} className="cell" style={style} aria-hidden="true" />;
                const hours = done.reduce((a, t) => a + t.estimated_hours, 0);
                const text = [
                  `${m.name}, ${shortDate(d)}`,
                  ...done.map((t) => `Confirmed${isTardy(t) ? ", handed in late" : ""}: ${t.title} (${hoursText(t.estimated_hours)})`),
                  ...waiting.map((t) => `Waiting for a check${isTardy(t) ? ", handed in late" : ""}: ${t.title}`),
                  ...due.map((t) => `${isOverdue(t, now) ? "Overdue" : "Due"}: ${t.title}`),
                ].join("\n");
                return (
                  <button
                    key={m.id + d} type="button" style={style} aria-label={text}
                    className={`cell l${level(hours)}${late ? " late" : due.length ? " due" : ""}${waiting.length ? " wait" : ""}${sent.some(isTardy) ? " tardy" : ""}`}
                    onMouseEnter={(e) => show(e.currentTarget, text)} onMouseLeave={() => setTip(null)}
                    onFocus={(e) => show(e.currentTarget, text)} onBlur={() => setTip(null)} onClick={(e) => show(e.currentTarget, text)}
                  />
                );
              }),
            ];
          })}
        </div>
      </div>
      <div className="legend" aria-hidden="true">
        <span>Fewer<i className="cell" /><i className="cell l1" /><i className="cell l2" /><i className="cell l3" /><i className="cell l4" />more confirmed hours</span>
        <span><i className="cell tardy" />handed in late</span>
        <span><i className="cell late" />overdue</span>
        <span><i className="cell wait" />waiting for a check</span>
        <span><i className="cell due" />due</span>
      </div>
      {tip && <div className="tip" role="presentation" style={{ left: tip.x, top: tip.y }}>{tip.text}</div>}
    </div>
  );
}
