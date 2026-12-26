import { hoursText, shortDate } from "./rules.ts";
import { plural, word } from "./people.ts";
import type { MemberView } from "./types.ts";

export type Part = "create" | "join" | "divide" | "agree" | "work" | "professor";
export const PARTS: { key: Part; name: string }[] = [
  { key: "create", name: "Create" }, { key: "join", name: "Join" }, { key: "divide", name: "Divide" },
  { key: "agree", name: "Agree" }, { key: "work", name: "Work" }, { key: "professor", name: "Professor" },
];
/** Links from when Work was called Tick still open it. */
export const partOf = (v: string | null): Part | null => PARTS.find((x) => x.key === (v === "tick" ? "work" : v))?.key ?? null;

/** One floor of the tower. `count` is the short text on a computer, `line` the longer one in the phone menu. */
export type Storey = { key: Part; name: string; open: boolean; count: string; line: string };

export function storeys(p: MemberView): Storey[] {
  const locked = p.status === "locked", reviewing = p.status === "reviewing";
  const people = p.members.length;
  const done = p.tasks.filter((t) => t.status === "done").length;
  const accepted = locked ? people : p.members.filter((m) => m.accepted).length;
  const hours = p.tasks.reduce((a, t) => a + t.estimated_hours, 0);
  const more: Record<Part, Omit<Storey, "key" | "name">> = {
    create: { open: true, count: "", line: `Due ${shortDate(p.deadline)}` },
    join: { open: true, count: String(people), line: people === 1 ? "1 person" : `${people} people` },
    divide: { open: true, count: p.tasks.length ? String(p.tasks.length) : "", line: p.tasks.length ? `${plural(p.tasks.length, "task")}, ${hoursText(hours).replace(" h", hours === 1 ? " hour" : " hours")}` : "No tasks yet" },
    agree: { open: locked || reviewing, count: locked || reviewing ? `${accepted} of ${people}` : "", line: locked ? `Agreed by all ${word(people)}` : reviewing ? `${accepted} of ${people} accepted` : "Opens once every task has an owner" },
    work: { open: locked, count: locked ? `${done} of ${p.tasks.length}` : "", line: locked ? `${done} of ${p.tasks.length} confirmed` : "Opens once all accept" },
    professor: { open: locked, count: "", line: locked ? "Link ready to share" : "Opens once all accept" },
  };
  return PARTS.map((x) => ({ ...x, ...more[x.key] }));
}

/** Where the project stands decides which part opens first. */
export const startPart = (p: MemberView): Part => (p.status === "locked" ? "work" : p.status === "reviewing" ? "agree" : p.tasks.length ? "divide" : "join");

/** The tower before a project exists: only the first storey stands. */
export const blankFloors = (): Storey[] => PARTS.map((x) => ({ ...x, open: x.key === "create", count: "", line: x.key === "create" ? "Start here" : "Opens later" }));
