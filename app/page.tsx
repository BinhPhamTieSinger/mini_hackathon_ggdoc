import { CreateForm, SampleButton } from "@/components/CreateForm";
import { Graph } from "@/components/Graph";
import { Header } from "@/components/ui";
import { CityCard, Views } from "@/components/Views";
import { dayOf } from "@/lib/client";
import { professorView } from "@/lib/rules";
import { sampleProject } from "@/lib/sample";

export const dynamic = "force-dynamic"; // the sample is always centred on today

export default function Home() {
  const p = professorView(sampleProject({ id: "sample", join: "", view: "", token_hash: "" }));
  return (
    <>
      <Header />
      <main className="wrap page home-page">
        <section className="hero">
          <div className="stack-lg">
            <h1>Split the work fairly. Show who did it.</h1>
            <p className="lead">Paste your assignment and say what you&apos;re good at. You get a plan with equal hours that everyone agrees to and your professor can see.</p>
            <div className="row"><a className="btn primary" href="#start">Start a project</a><SampleButton /></div>
          </div>
          <figure className="stack">
            <CityCard members={p.members} tasks={p.tasks} />
            <figcaption className="small muted">A sample project. Each tower is a task, and taller means more hours. Green is confirmed, yellow came in late, red is overdue, dotted isn&apos;t done. Drag to turn it.</figcaption>
          </figure>
        </section>

        <section className="stack-lg">
          <div className="stack" style={{ gap: 6 }}><h2>Every green square was checked</h2><p className="muted prose">One row per person, one square per day. Confirmed work turns green, late work yellow, and overdue work red.</p></div>
          <Graph members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} fill />
        </section>

        <section className="stack-lg">
          <div className="stack" style={{ gap: 6 }}><h2>See the whole project at once</h2><p className="muted prose">Tasks, subtasks and proof on one map. Pick any task to open it.</p></div>
          <Views name={p.name} members={p.members} tasks={p.tasks} events={p.events} created_at={p.created_at} deadline={p.deadline} tabs={["map", "timeline", "history"]} />
        </section>

        <section className="home" id="start">
          <div className="stack-lg">
            <h2 className="big">Start a project</h2>
            <p className="lead">Your group joins by scanning a code. Nobody needs an account.</p>
          </div>
          <CreateForm />
        </section>
      </main>
    </>
  );
}
