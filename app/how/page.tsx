import type { Metadata } from "next";
import Link from "next/link";
import { Header } from "@/components/ui";

export const metadata: Metadata = { title: "How it works" };

type Step = { title: string; text: string; who?: string; back?: boolean; green?: boolean };
const STEPS: Step[] = [
  { title: "Create the project", text: "Add a name, the deadline and the assignment brief.", who: "Leader" },
  { title: "Join and describe yourself", text: "Scan the QR code, then say what you're good at. AI can read a CV or GitHub profile for you.", who: "Everyone" },
  { title: "List the tasks", text: "AI turns the brief into small tasks with estimated hours. The leader checks them.", who: "AI, then leader" },
  { back: true, title: "A task too big?", text: "AI can split a task or subtask into steps for the same person. The total hours stay the same." },
  { title: "Divide the work", text: "AI gives each task an owner and a reason. Plain code, not AI, adds up the hours.", who: "AI, then code" },
  { back: true, title: "Hours more than 20% apart?", text: "AI gets one retry. If it's still uneven, the leader moves a task." },
  { back: true, title: "Too much for one person?", text: "Two or more people can share a task. They split its hours evenly." },
  { title: "Agree", text: "Everyone sees the same plan and accepts it.", who: "Everyone" },
  { back: true, title: "Someone never answers?", text: "The leader can remove them. Their tasks go back to the list, so the group isn't stuck." },
  { back: true, title: "Something edited?", text: "Every acceptance resets, so nobody agrees to a plan they haven't seen." },
  { title: "Lock", text: "Once all have accepted, agreed tasks can't change.", who: "Automatic" },
  { back: true, title: "More work turns up?", text: "The leader adds a task or subtask, which counts once its owner agrees. Open tasks can be deleted, but overdue ones stay on record." },
  { back: true, title: "Can't do your task?", text: "Ask a teammate to take it over or share it. When they say yes, the hours move with it, and the reason stays on record." },
  { title: "Add proof", text: "Finish a task, then add a file, a photo or a link. AI reads it and checks that it covers the task.", who: "Task owner" },
  { back: true, title: "Missed the due date?", text: "You can still hand it in. It counts, and it stays yellow so everyone can see it was late." },
  { back: true, title: "Two sentences for four hours of work?", text: "Code compares the proof with the hours and marks it as thin. Two teammates then have to check it and say what they saw." },
  { back: true, title: "AI sees a clear gap?", text: "The task gets a flag. Its owner can reply or hand in new work, and a teammate decides." },
  { back: true, title: "A photo or a private link?", text: "AI can't read those, so the task says it needs review until a teammate has opened it." },
  { back: true, title: "Not finished?", text: "A teammate sends it back with a reason, and the owner adds new proof." },
  { back: true, title: "The leader disappears?", text: "The group votes for a new one. More than half have to agree, including the new leader." },
  { back: true, title: "Someone else did the work?", text: "The leader can move the task to them, even after proof was added. What the first owner handed in stays on record." },
  { green: true, title: "Confirm", text: "If AI finds that the work covers the task, it's confirmed. Otherwise a teammate opens it and rates the proof basic, clear or strong. The task turns green.", who: "Teammate or AI" },
  { back: true, title: "AI got it wrong?", text: "When AI isn't sure, a teammate decides. A teammate can also send back anything AI confirmed." },
  { title: "Show the professor", text: "A read-only link opens on who agreed to what, who finished it and what needs a second look, with the proof behind every flag.", who: "Professor" },
];

export default function How() {
  return (
    <>
      <Header />
      <main className="wrap page">
        <div className="stack">
          <h1>From assignment to proof</h1>
          <p className="muted prose">The main line is the path every project takes. Red branches are what happens when something goes wrong or changes.</p>
        </div>
        <ol className="flow">
          {STEPS.map((s, i) => (
            <li key={s.title} className={s.back ? "side" : undefined}>
              <div className="rail" aria-hidden="true">
                <svg viewBox="0 0 60 100" preserveAspectRatio="none">
                  <path d={`M14 ${i === 0 ? 50 : 0}V${i === STEPS.length - 1 ? 50 : 100}`} />
                  {s.back && <path className="back" d="M14 0C14 30 46 20 46 50S14 70 14 100" />}
                </svg>
                <span className={`dot${s.back ? " back" : s.green ? " green" : ""}`} />
              </div>
              <div className="text"><h2 style={{ fontSize: s.back ? "0.9375rem" : "1.0625rem" }}>{s.title}</h2><p className="muted">{s.text}</p></div>
              {s.who && <span className="who">{s.who}</span>}
            </li>
          ))}
        </ol>
        <div><Link className="btn primary" href="/">Start a project</Link></div>
      </main>
    </>
  );
}
