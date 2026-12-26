"use client";
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import { Pop, Tag, Tip, TipGroup } from "@/components/kit";
import { addDays, dayOf, daysBetween, hoursText, shortDate } from "@/lib/client";
import type { Person } from "@/lib/layout";
import { colorIn } from "@/lib/people";
import { isOverdue, isTardy, sharesOf, today } from "@/lib/rules";
import { box, hatch, line, ring } from "@/lib/sketch";
import type { ProfessorTask } from "@/lib/types";
import css from "./dayGrid.module.css";

const level = (h: number) => h <= 0 ? 0 : h < 1.5 ? 1 : h < 2 ? 2 : h < 3 ? 3 : 4;
const scaleLabels = ["0", "0.5 to 1", "1.5", "2 to 2.5", "3 or more"];
const outline = box(4, 4, 36, 36, { over: 2.5, wobble: .4 });
const strokes = [0, 12, 8, 5, 3].map(gap => gap ? hatch(4, 4, 36, 36, { gap, jitter: .35 }) : "");

function Square({ shade = 0, due, late, waiting, tardy }: { shade?: number; due?: boolean; late?: boolean; waiting?: boolean; tardy?: boolean }) {
  const active = shade || due || waiting || late;
  return <svg viewBox="0 0 44 44" aria-hidden="true">
    <rect x="4" y="4" width="36" height="36" fill={shade > 1 ? "var(--person)" : active ? "var(--person-pale)" : "none"} />
    {!!shade && <path d={strokes[shade]} stroke="var(--line-ink)" opacity=".75" />}
    <path d={outline} stroke={late ? "var(--line-red)" : active ? "var(--line-ink)" : "var(--line-rule)"} strokeWidth={active ? 1.5 : 1} strokeDasharray={due && !late ? "5 4" : undefined} fill="none" />
    {waiting && <path d={ring(22, late ? 15 : 22, 4)} fill="var(--line-ink)" stroke="var(--paper)" />}
    {late && <path d={line(16,waiting ? 29 : 22,28,waiting ? 29 : 22,{ over: 0 })} stroke="var(--line-red)" strokeLinecap="round" strokeWidth="3" />}
    {tardy && <path d="M29 4H40V15Z" fill="var(--line-red)" />}
  </svg>;
}

type Props = { members: Person[]; tasks: ProfessorTask[]; from: string; to: string };

export function DayGrid({ members, tasks, from, to }: Props) {
  const now = today();
  const last = tasks.reduce((d, t) => t.submitted_at && dayOf(t.submitted_at) > d ? dayOf(t.submitted_at) : d, to);
  const count = Math.max(7, daysBetween(from, last) + 1);
  const days = Array.from({ length: count }, (_, i) => addDays(from, i));
  const nowAt = days.indexOf(now);
  const color = colorIn(members);
  const viewport = useRef<HTMLDivElement>(null);
  const [detail, setDetail] = useState<{ anchor: HTMLButtonElement; title: string; text: string } | null>(null);
  const [width, setWidth] = useState(1016);
  useLayoutEffect(() => {
    const el = viewport.current!;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    setWidth(el.clientWidth);
    return () => observer.disconnect();
  }, []);
  const narrow = width < 680;
  const names = narrow ? 68 : 100;
  const capacity = Math.max(1, Math.floor((width - names) / (narrow ? 44 : 34)));
  const split = count > capacity && count <= capacity * 2;
  const columns = split ? Math.ceil(count / 2) : count;
  const size = Math.min(60, Math.max(narrow ? 44 : 34, (width - names) / columns));
  const scroll = columns > capacity;
  useLayoutEffect(() => {
    if (scroll && nowAt >= 0) viewport.current!.scrollLeft = nowAt * size - (width - names) * .7;
  }, [nowAt, scroll, width, names, size]);

  const people = members.map(member => {
    const mine = sharesOf(tasks, member.id);
    return { member, mine: mine.map(t => ({ ...t, submitted: t.submitted_at && dayOf(t.submitted_at) })) };
  });
  return <div className={css.root}>
    <TipGroup>
      <div className={css.scroll} ref={viewport} role="region" aria-label="Daily activity" tabIndex={scroll ? 0 : undefined}>
        {(split ? [0, columns] : [0]).map(start => {
          const panel = days.slice(start, start + columns);
          return <div key={start} className={css.grid} style={{ gridTemplateColumns: names + "px repeat(" + panel.length + ", " + size + "px)" }}>
            <span />
            {panel.map((d,i) => {
              const monday = new Date(d+"T00:00:00Z").getUTCDay() === 1;
              const label = d === now ? "Today" : (monday || (i === 0 && !panel.slice(1,3).some(day => new Date(day+"T00:00:00Z").getUTCDay() === 1))) && (nowAt < 0 || Math.abs(nowAt-start-i) > 1) ? shortDate(d) : "";
              return <span key={d} className={`small ${css.date}`} aria-current={d === now ? "date" : undefined}>{label}</span>;
            })}
            {people.map(({ member, mine }) => <Fragment key={member.id}>
              <div className={css.name} title={member.name}><Tag person={color(member.id)} size={narrow ? "small" : "hand"}>{member.name}</Tag></div>
              {panel.map(d => {
                const sent = mine.filter(t => t.submitted === d);
                const due = mine.filter(t => t.status === "todo" && !t.pending && t.due_date === d);
                const done = sent.filter(t => t.status === "done");
                const waiting = sent.filter(t => t.status === "submitted");
                if (!done.length && !waiting.length && !due.length) return <Square key={d} />;
                const hours = done.reduce((sum, t) => sum + t.estimated_hours, 0);
                const title = member.name + ", " + shortDate(d);
                const text = [
                  ...done.map(t => `Confirmed${isTardy(t) ? ", handed in late" : ""}: ${t.title} (${hoursText(t.estimated_hours)})`),
                  ...waiting.map(t => `Waiting for a check${isTardy(t) ? ", handed in late" : ""}: ${t.title}`),
                  ...due.map(t => `${isOverdue(t,now) ? "Overdue" : "Due"}: ${t.title}`),
                ].join("\n");
                const button = <button type="button" data-person={color(member.id)} aria-label={title + "\n" + text}
                  aria-haspopup="dialog" onClick={e => setDetail({ anchor: e.currentTarget, title, text })}>
                  <Square shade={level(hours)} due={!!due.length} late={due.some(t => isOverdue(t,now))} waiting={!!waiting.length} tardy={sent.some(isTardy)} />
                </button>;
                return <Tip key={d} text={<span className="brief">{title}{"\n"}{text}</span>}>{button}</Tip>;
              })}
            </Fragment>)}
          </div>;
        })}
      </div>
    </TipGroup>
    <Pop title={detail?.title ?? ""} anchor={detail?.anchor} open={!!detail} onOpenChange={open => { if (!open) setDetail(null); }}>
      <p className="brief">{detail?.text}</p>
    </Pop>
    <div className={`small ${css.key}`} data-person={0}>
      <span>Fewer <span>{scaleLabels.map((label,i) => <span title={label + " confirmed hours"} key={i}>
        <Square shade={i} /><span className="sr">{label} confirmed hours. </span>
      </span>)}</span> more confirmed hours</span>
      <span><Square waiting />Waiting for a check</span>
      <span><Square late />Overdue</span>
      <span><Square due />Due</span>
      {tasks.some(isTardy) && <span><Square tardy shade={3} />Handed in late</span>}
    </div>
  </div>;
}
