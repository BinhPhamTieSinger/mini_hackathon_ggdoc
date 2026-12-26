import Link from "next/link";
import { DayGrid } from "@/components/draw/DayGrid";
import { SampleView } from "@/components/home/SampleView";
import { Towers } from "@/components/home/Towers";
import css from "@/components/home/home.module.css";
import { Page } from "@/components/shell/Shell";
import { SampleButton } from "@/components/useOpen";
import { dayOf } from "@/lib/client";
import { professorView } from "@/lib/rules";
import { sampleProject } from "@/lib/sample";

export const dynamic = "force-dynamic";

export default function Home() {
  const p = professorView(sampleProject({ id: "sample", join: "", view: "", token_hash: "" }));
  const start = <Link className="btn primary" href="/new">Start a project</Link>;
  const below = <div className={css.below}>
    <section className={css.spread}>
      <div className="stack">
        <h2>Every hatched square was checked</h2>
        <p className="lead">One row per person, one square per day. Overdue work turns red.</p>
      </div>
      <DayGrid members={p.members} tasks={p.tasks} from={dayOf(p.created_at)} to={p.deadline} />
    </section>
    <section className={css.spread}>
      <div className="stack">
        <h2>Every step stays on record</h2>
        <p className="lead">Work branches off when someone hands it in and joins the main line once it’s confirmed. Red means it was sent back.</p>
      </div>
      <SampleView project={p} history />
    </section>
    <section className={css.spread}>
      <h2>Start a project</h2>
      <div className="stack"><p className="lead">Your group joins by scanning a code. Nobody needs an account.</p><div className={css.actions}>{start}</div></div>
    </section>
    <Towers />
  </div>;
  return <Page tower below={below}>
    <section className={`stack enter-each ${css.hero}`}>
      <h1>Split the work fairly.<br />Show who did it.</h1>
      <p className="lead">Paste your assignment and say what you’re good at. You get a plan with about the same hours for everyone, which your whole group accepts and your professor can see.</p>
      <div className={css.actions}>{start}<SampleButton /></div>
    </section>
    <SampleView project={p} />
  </Page>;
}
