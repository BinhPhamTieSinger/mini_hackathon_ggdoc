import { names } from "./client.ts";
import { Word, plural } from "./people.ts";
import { isOn, isOverdue } from "./rules.ts";
import type { MemberView } from "./types.ts";

/** One sentence for the title block: the thing that needs this person next. */
export function nowLine(p: MemberView): string {
  const me = p.me.id, many = (n: number, one: string, more: string) => `${Word(n)} ${n === 1 ? one : more}`;
  if (p.status === "locked") {
    const checks = p.tasks.filter((t) => t.status === "submitted" && !isOn(t, me) && !t.checks.some((c) => c.by === me)).length;
    if (checks) return many(checks, "task is waiting for your check", "tasks are waiting for your check");
    if (p.tasks.some((t) => t.offer?.to === me)) return "Someone asked you to take on a task";
    if (p.tasks.some((t) => t.pending && t.owner_id === me)) return "A new task needs your answer";
    const mine = p.tasks.filter((t) => !t.pending && isOn(t, me) && t.status === "todo");
    const late = mine.filter((t) => isOverdue(t)).length;
    if (late) return many(late, "of your tasks is overdue", "of your tasks are overdue");
    if (mine.length) return `${plural(mine.length, "task")} left for you`;
    return p.tasks.every((t) => t.status === "done") ? "All the work is confirmed" : "Nothing waits for you";
  }
  if (p.status === "reviewing") {
    const left = p.members.filter((m) => !m.accepted);
    return left.some((m) => m.id === me) ? "Waiting for you to accept" : `Waiting for ${left.length > 2 ? `${left.length} people` : names(left.map((m) => m.name))} to accept`;
  }
  const quiet = p.members.filter((m) => !m.answered);
  if (quiet.some((m) => m.id === me)) return "Waiting for your answers";
  if (quiet.length) return `Waiting for ${quiet.length > 2 ? `${quiet.length} people` : names(quiet.map((m) => m.name))} to answer`;
  return p.tasks.length ? "The work isn't divided yet" : "Waiting for more people or the task list";
}
