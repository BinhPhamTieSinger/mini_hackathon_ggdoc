import { BY_LEADER } from "@/lib/rules";
import type { Task } from "@/lib/types";

/** The owner's own words behind a task. The server sends them to the owner only. */
export const Because = ({ task: t }: { task: Task }) => (t.because && t.reason !== BY_LEADER ? (
  <p className="small muted">You wrote: <mark className="quote">{t.because.quote}</mark></p>
) : null);
