import type { Metadata } from "next";
import Link from "next/link";
import { Page } from "@/components/shell/Shell";
import { People } from "@/components/home/Towers";
import css from "@/components/home/home.module.css";

export const metadata: Metadata = { title: "How it works" };

type Part = { title: string; who: string; count: number; text: string; note?: string; changes?: [string, string][] };
const steps: Part[] = [
  { title: "Create the project", who: "Leader", count: 1, text: "Add a name, the deadline and the assignment brief." },
  { title: "Join and describe yourself", who: "Everyone", count: 4,
    text: "Scan the QR code, then say what you’re good at. AI can read a CV or GitHub profile for you.",
    note: "Your answers go to Google Gemini through Runware. Your professor never sees them." },
  { title: "Divide the work", who: "AI and the leader", count: 1,
    text: "AI lists tasks and estimates hours for the leader to check. AI suggests owners and reasons, and Splitty adds up the hours.",
    note: "AI can be wrong. Check its suggestions before you agree.",
    changes: [
      ["Large task", "AI can split a task or subtask into steps for the same person. The total hours stay the same."],
      ["Uneven hours", "Hours more than 20% apart? AI tries again once. If they’re still uneven, the leader moves a task."],
      ["Too much for one person", "Two or more people can share a task. They split its hours evenly."],
    ] },
  { title: "Agree", who: "Everyone", count: 4,
    text: "Everyone sees the same plan and accepts it. Splitty locks the plan when the last person accepts. Agreed tasks can’t change.",
    changes: [
      ["No answer", "The leader can remove someone who hasn’t answered. Their tasks go back to the list."],
      ["Plan edited", "When the leader changes the plan, everyone needs to accept it again."],
    ] },
  { title: "Add proof and confirm", who: "Task owner, AI and teammates", count: 2,
    text: "Finish a task, then add a file, a photo or a link. AI can confirm work it can read if it covers the task. Otherwise a teammate opens it and rates the proof basic, clear or strong.",
    changes: [
      ["More work", "The leader adds a task or subtask. It counts once its owner agrees. Open tasks can be deleted, but overdue ones stay on record."],
      ["Need a hand", "Ask someone to take over or share a task. When they agree, the hours move with it. The reason stays on record."],
      ["Missed the due date", "You can still hand in the work. It counts, and everyone can see it was late."],
      ["Thin proof", "Splitty compares the proof with the hours. If it’s thin, two teammates write what they checked. In a group of two, one check is enough."],
      ["AI sees a gap", "The task gets a flag. Its owner can reply or hand in new work, and a teammate decides."],
      ["Photo or private link", "AI can’t read these. The task needs review until a teammate opens the proof."],
      ["Fixes needed", "A teammate can send work back with a reason, even if AI confirmed it. The owner adds new proof."],
      ["Leader missing", "The group votes for a new leader. More than half have to agree, including the new leader."],
      ["Someone else did it", "The leader can move the task to them even after proof was added. What the first owner handed in stays on record."],
    ] },
  { title: "Show the professor", who: "Group and professor", count: 5,
    text: "A group member shares a read-only link. The professor can see who agreed to what, who finished it and what needs a second look, with the proof behind every flag and the project history." },
];

export default function How() {
  return <Page tower>
    <div className="stack enter">
      <h1>From assignment to proof</h1>
      <p className="lead">Follow the six parts of a project. The red notes show what to do when something changes.</p>
    </div>
    <ol className={css.how}>
      {steps.map(({ title, who, count, text, note, changes }, i) => <li key={title}>
        <div className={css.explain}>
          <div className="stack" style={{ gap: 7 }}>
            <h2>{title}</h2>
            <div className="row"><People count={count} /><strong>{who}</strong></div>
            <p className="lead">{text}</p>
          </div>
          {note && <p className={`hand ${css.annotation}`}>{note}</p>}
        </div>
        {changes && <div className={css.changes}>
          <svg aria-hidden="true" viewBox="0 0 800 140" preserveAspectRatio="none">
            <path d="M3 13C24 -2 50 5 127 4S610 2 736 4Q797 4 797 69T735 136C556 135 100 139 57 136Q15 135 4 127M16 124L4 127L13 133" stroke="var(--line-red)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" fill="none" />
            <circle cx="4" cy="13" r="3" fill="var(--line-red)" />
          </svg>
          {changes.map(([topic, detail]) => <div key={topic}><h3 className="heading red">{topic}</h3><p className="hand">{detail}</p></div>)}
        </div>}
        <span className={css.number} aria-hidden="true">{i + 1}</span>
      </li>)}
    </ol>
    <div className={css.actions}><Link className="btn primary" href="/new">Start a project</Link><Link href="/" className="btn quiet">Home</Link></div>
  </Page>;
}
