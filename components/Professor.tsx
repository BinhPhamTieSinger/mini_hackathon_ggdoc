"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Icon, Loading, Problem, Tag } from "@/components/kit";
import { Sky } from "@/components/shell/Sky";
import { api, dayOf, longDate, names, shortDate, timeLeft } from "@/lib/client";
import { colorIn, word } from "@/lib/people";
import { flagsOf } from "@/lib/rules";
import { hatch, inkBox, line } from "@/lib/sketch";
import type { ProfessorTask, ProfessorView } from "@/lib/types";
import { DayGrid } from "./draw/DayGrid";
import { HistoryTree } from "./draw/HistoryTree";
import { WhoDidWhat } from "./draw/WhoDidWhat";
import { Figure, Ground } from "./parts/ProfessorShare";
import css from "./Professor.module.css";
import { usePolling } from "./usePolling";
import { TaskCard } from "./views/TaskDetails";
import { TaskPop, useTaskPop } from "./views/Views";

/** Two answers on one page: who did what, and when it happened. Every task opens from either. */
export function Professor({ token }: { token: string }) {
  const load = useCallback(() => api<ProfessorView>(`/api/view/${token}`), [token]);
  const { data: p, failure } = usePolling(load);
  const { open, pick, close } = useTaskPop();
  if (!p) return failure ? <Problem title="We couldn't open this link">{failure.message}</Problem> : <Loading />;
  const colorOf = colorIn(p.members);
  const flagged = p.locked_at ? summary(p.tasks) : "";
  return (
    <div className={css.page}>
      <div className={css.sky}><Sky part="professor" shape="wide" /></div>
      <div className={css.inner}>
        <header className={css.bar}>
          <Link href="/" className={css.brand}><Logo />Splitty</Link>
          <p className={css.readonly}>You are looking in through a read-only link<Figure height={52} /></p>
        </header>

        {!p.locked_at ? (
          <>
            <div className={css.title}>
              <h1>{p.name}</h1>
              <p className="muted">Due {longDate(p.deadline)}, {timeLeft(p.deadline).replace(/^[DP]/, (c) => c.toLowerCase())}</p>
              {p.is_sample && <p className="small muted">Sample project. The people and work here are made up.</p>}
            </div>
            <div className={css.closed}>
              <div>
                <h2>The group is still agreeing on a plan.</h2>
                <p className="muted">Tasks appear here once every member has accepted it.</p>
              </div>
              <div><Shut /><Ground /></div>
            </div>
          </>
        ) : (
          <>
            <div className={css.head}>
              <div className={css.title}>
                <h1>{p.name}</h1>
                {p.is_sample && <p className="small muted">Sample project. The people and work here are made up.</p>}
              </div>
              <dl className={css.facts}>
                <div><dt>Due</dt><dd>{longDate(p.deadline)}</dd></div>
                <div><dt>Time left</dt><dd>{timeLeft(p.deadline)}</dd></div>
                <div><dt>Plan agreed</dt><dd>By everyone on {shortDate(dayOf(p.locked_at))}</dd></div>
                <div><dt>Confirmed</dt><dd>{p.tasks.filter((t) => t.status === "done").length} of {p.tasks.length} tasks</dd></div>
                <div className={css.all}><dt>Group</dt><dd>{p.members.map((m) => <Tag key={m.id} person={colorOf(m.id)}>{m.name}</Tag>)}</dd></div>
              </dl>
              <div className={css.about}>
                <h2 id="who">Who did what</h2>
                <p className="muted">Hours are estimates the group agreed on. A teammate or AI checks the proof. Students cannot confirm their own work.</p>
                {flagged && (
                  <div className={css.review}>
                    <a className="btn" href="#work"><Icon name="alert" />Review flagged work</a>
                    <p className="small muted">{flagged}</p>
                  </div>
                )}
              </div>
            </div>

            <section id="work" className={css.section} aria-labelledby="who">
              <WhoDidWhat members={p.members} tasks={p.tasks} onPick={pick} />
            </section>

            <section className={css.section} aria-labelledby="history">
              <div>
                <h2 id="history">History</h2>
                <p className="muted">Everyone agreed to the plan on {shortDate(dayOf(p.locked_at))}.</p>
              </div>
              <p className="muted">One row per person, one square per day. More lines mean more confirmed hours on the day proof was added.</p>
              <DayGrid members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} />
              <HistoryTree members={p.members} events={p.events} tasks={p.tasks} onPick={pick} first={6} />
            </section>

            <TaskPop open={open} close={close} tasks={p.tasks}>
              {(task) => <TaskCard task={task} tasks={p.tasks} members={p.members} />}
            </TaskPop>
          </>
        )}
        <Foot />
      </div>
    </div>
  );
}

/** What is worth a second look, in one sentence or two. Counts, never a grade. */
function summary(tasks: ProfessorTask[]): string {
  const count = (kind: string) => tasks.filter((t) => flagsOf(t).some((f) => f.kind === kind)).length;
  const moved = tasks.filter((t) => t.moves.some((m) => m.kind === "move")).length;
  const ai = count("ai");
  const parts = ([
    [count("overdue"), (n) => `${word(n)} overdue ${n === 1 ? "task" : "tasks"}`],
    [count("late"), (n) => `${word(n)} handed in late`],
    [count("thin"), (n) => `${word(n)} with thin proof`],
    [ai, (n) => `${word(n)} AI suggests checking`],
    [count("review"), (n) => `${word(n)} that ${n === 1 ? "needs" : "need"} review`],
    [moved, (n) => `${word(n)} that moved to someone else`],
  ] as [number, (n: number) => string][]).filter(([n]) => n > 0);
  if (!parts.length) return "";
  const text = names(parts.map(([n, say]) => say(n)));
  return `${text[0].toUpperCase()}${text.slice(1)}. Open the work to see the details.${ai ? " AI can be wrong." : ""}`;
}

const Logo = () => (
  <svg width="34" height="30" viewBox="0 0 34 30" aria-hidden="true" fill="var(--line-ink)">
    <path d={inkBox(2, 2, 30, 26, { seed: 3, over: 2, weight: 1.9 })} />
    <path d={`${line(13, 2, 13, 28, { seed: 5, over: 1 })} ${line(13, 14, 32, 14, { seed: 7, over: 1 })}`} fill="none" stroke="var(--line-ink)" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

/** The window before there is anything to see through it. */
function Shut() {
  return (
    <div className={css.shut}>
      <svg viewBox="0 0 470 350" role="img" aria-label="A closed window with a sign: Not open yet" fill="none">
        <rect x="10" y="10" width="450" height="330" fill="var(--shade)" />
        <path d={hatch(10, 10, 450, 330, { gap: 11, seed: 6 })} stroke="var(--line-pencil)" strokeWidth=".8" opacity=".6" />
        <path d={inkBox(10, 10, 450, 330, { seed: 4, over: 4, weight: 2.4 })} fill="var(--line-ink)" />
        <path d={inkBox(2, 2, 466, 346, { seed: 9, over: 6, weight: 1 })} fill="var(--line-ink)" />
        <path d={`${line(204, 14, 204, 336, { seed: 2, over: 0 })} ${line(367, 14, 367, 336, { seed: 3, over: 0 })} M70 108L114 36M86 114L142 26M342 290L396 206M358 298L394 244`} stroke="var(--line-build)" strokeWidth="1.8" />
        <path d="M172 146L235 101L300 146" stroke="var(--paper)" strokeWidth="1.8" />
        <g transform="rotate(-2 236 176)">
          <rect x="155" y="144" width="166" height="62" fill="var(--paper)" />
          <path d={inkBox(155, 144, 166, 62, { seed: 12, over: 3 })} fill="var(--line-ink)" />
          <text x="238" y="182" textAnchor="middle" className={css.sign}>Not open yet</text>
        </g>
      </svg>
      <Figure height={118} />
    </div>
  );
}

function Foot() {
  const [theme, setTheme] = useState<string | null>(null);
  useEffect(() => setTheme(document.documentElement.dataset.theme ?? "light"), []);
  const flip = () => {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    localStorage.setItem("theme", next);
    setTheme(next);
  };
  return (
    <footer className={css.foot}>
      <Link href="/how" className="btn quiet">How it works</Link>
      {theme && <button type="button" className="btn quiet" onClick={flip}><Icon name={theme === "dark" ? "sun" : "moon"} size={18} />{theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}</button>}
    </footer>
  );
}
