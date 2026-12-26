import { CreateForm } from "@/components/CreateForm";
import { Graph } from "@/components/Graph";
import { Header } from "@/components/ui";
import { dayOf } from "@/lib/client";
import { professorView } from "@/lib/rules";
import { sampleProject } from "@/lib/sample";

export const dynamic = "force-dynamic"; // the sample graph is always centred on today

export default function Home() {
  const p = professorView(sampleProject({ id: "sample", join: "", view: "", token_hash: "" }));
  return (
    <>
      <Header />
      <main className="wrap page">
        <section aria-label="Sample activity graph">
          <Graph members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} fill />
        </section>
        <div className="home">
          <div className="stack-lg">
            <h1>Split the work fairly. Show who did it.</h1>
            <p className="lead prose">Paste your assignment and say what you&apos;re good at. You get a plan with equal hours that everyone agrees to and your professor can see.</p>
            <p className="small muted prose">The graph above is a sample. Each square is one day. It turns green when a teammate confirms the work, and red when a task is overdue.</p>
          </div>
          <CreateForm />
        </div>
      </main>
    </>
  );
}
