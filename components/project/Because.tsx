import { BY_LEADER } from "@/lib/rules";
import type { Task } from "@/lib/types";

/** The words of yours that this task was matched to. The server sends them to nobody else. */
export const Because = ({ task: t }: { task: Task }) =>
  t.because && t.reason !== BY_LEADER ? <p className="small muted">You wrote: <mark className="found">{t.because.quote}</mark></p> : null;
