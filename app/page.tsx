import Link from "next/link";
import { SampleView } from "@/components/home/SampleView";
import css from "@/components/home/home.module.css";
import { Page } from "@/components/shell/Shell";
import { SampleButton } from "@/components/useOpen";
import { hoursText } from "@/lib/client";
import { professorView } from "@/lib/rules";
import { sampleProject } from "@/lib/sample";

export const dynamic = "force-dynamic";

export default function Home() {
  const sample = sampleProject({ id: "sample", join: "", view: "", token_hash: "" });
  const p = professorView(sample);
  const intro = sample.tasks.find((t) => t.ai_check?.result === "flag")!;
  const huy = sample.members.find((m) => m.id === intro.owner_id)!;
  const start = <Link className="btn primary" href="/new">Start a project</Link>;
  const below = <div className={css.below}>
    <section className={css.spread}>
      <div className="stack">
        <h2>See who did what</h2>
        <p className="lead">Hours count once someone checked the work. Overdue work and thin proof stay visible.</p>
      </div>
      <SampleView project={p} show="contributions" />
    </section>
    <section className={css.spread}>
      <div className="stack">
        <h2>Every step stays on record</h2>
        <p className="lead">Work branches off when someone hands it in and joins the main line once it’s confirmed. Red means it was sent back.</p>
      </div>
      <SampleView project={p} show="history" />
    </section>
    <section className={css.spread}>
      <div className="stack">
        <h2>Where AI helps</h2>
        <p className="lead">It does the reading and the first draft. Your group makes the decisions.</p>
      </div>
      <ol className={css.ai}>
        <li>
          <h3>It finds what you’re good at</h3>
          <p>{huy.name} wrote: “Good at: <mark className="quote">writing</mark>.”</p>
          <p className="small muted">It can also read a CV or a GitHub profile, and it underlines the words it used. You can remove anything that’s wrong.</p>
        </li>
        <li>
          <h3>It gives you tasks that fit</h3>
          <p>{huy.name} got “{intro.title}”, {hoursText(intro.estimated_hours)}.</p>
          <p className="small muted">Hours stay about equal for everyone. The plan only counts once the whole group accepts it.</p>
        </li>
        <li>
          <h3>It reads the work you hand in</h3>
          <p>AI noticed: “{intro.ai_check!.note}”</p>
          <p className="small muted">Work that covers the task is confirmed right away. When something is missing, a teammate decides.</p>
        </li>
      </ol>
    </section>
    <section className={css.spread}>
      <h2>Start a project</h2>
      <div className="stack"><p className="lead">Your group joins by scanning a code. Nobody needs an account.</p><div className={css.actions}>{start}</div></div>
    </section>
  </div>;
  return <Page tower below={below}>
    <section className={`stack enter-each ${css.hero}`}>
      <h1>Split the work fairly.<br />Show who did it.</h1>
      <p className="lead">Paste your assignment and say what you’re good at. You get a plan with about the same hours for everyone, which your whole group accepts and your professor can see.</p>
      <div className={css.actions}>{start}<SampleButton /></div>
    </section>
    <SampleView project={p} show="map" />
  </Page>;
}
