import type { AICheck, EventType, HistoryEvent, MemberView, Member, ProfessorTask, ProofFile, ProfessorView, Project, Quality, Status, Task } from "./types.ts";

export const FAIR_SHARE = 0.2;
export const LIMITS = { name: 60, project: 120, brief: 20000, profile: 2000, title: 140, text: 1000, proof: 2000, members: 12, tasks: 60, aiCalls: 30, profileCalls: 36, events: 500, document: 8000, note: 300, reviewCalls: 80, work: 20000, uploads: 60, file: 4_000_000, moves: 20, days: 730 };

/** Shown instead of an AI reason when a person made the choice. */
export const BY_LEADER = "Assigned by the leader.";

/** Stands in for a member's ID when AI confirmed a task. Real IDs are 12 characters. */
export const AI_ID = "ai";
const AI_PERSON = { id: AI_ID, name: "AI" };

/** Turns an ID into a name, including AI's. */
export const namer = (members: { id: string; name: string }[]) => (id: string | null | undefined) =>
  id === AI_ID ? "AI" : (members.find((m) => m.id === id)?.name ?? "someone");

export class AppError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function statusOf(p: Pick<Project, "locked_at" | "tasks">): Status {
  if (p.locked_at) return "locked";
  return p.tasks.length > 0 && p.tasks.every((t) => t.owner_id) ? "reviewing" : "collecting";
}

type Shared = { owner_id: string | null; partner_ids?: string[] };
/** Everyone working on a task. */
export const team = (t: Shared): string[] => (t.owner_id ? [t.owner_id, ...(t.partner_ids ?? [])] : []);
export const isOn = (t: Shared, id: string) => team(t).includes(id);
/** One person's tasks, with only their part of the hours. */
export const sharesOf = <T extends Shared & { estimated_hours: number }>(tasks: T[], id: string): T[] =>
  tasks.filter((t) => isOn(t, id)).map((t) => ({ ...t, estimated_hours: t.estimated_hours / team(t).length }));

/** Hours are always added up here. The AI's own totals are never used. */
export function balance(members: { id: string }[], tasks: (Shared & { estimated_hours: number })[]) {
  const hours = new Map(members.map((m) => [m.id, sharesOf(tasks, m.id).reduce((a, t) => a + t.estimated_hours, 0)]));
  const total = [...hours.values()].reduce((a, b) => a + b, 0);
  const average = members.length ? total / members.length : 0;
  const off = members.filter((m) => Math.abs(hours.get(m.id)! - average) > average * FAIR_SHARE + 1e-9).map((m) => m.id);
  return { hours, average, off, fair: off.length === 0 };
}

/** Past its due date with no proof yet. A task its owner never agreed to can't be overdue. */
export const isOverdue = (t: Pick<Task, "status" | "due_date"> & { pending?: boolean }, now = today()) => t.status === "todo" && !t.pending && t.due_date < now;

/** The first proof came after the due date. It still counts, but it stays yellow, even once it's confirmed. */
export const isTardy = (t: Pick<Task, "first_proof_at" | "due_date">) => !!t.first_proof_at && today(new Date(t.first_proof_at)) > t.due_date;

export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const shortDate = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
export const hoursText = (h: number) => `${Math.round(h * 100) / 100} h`;

export type Flag = { kind: "overdue" | "late" | "thin" | "ai" | "review"; text: string };

/** Everything worth a second look on one task. The group and the professor see the same list. It states facts and never gives a score. */
export function flagsOf(t: ProfessorTask, now = today()): Flag[] {
  const flags: Flag[] = [];
  if (isOverdue(t, now)) flags.push({ kind: "overdue", text: `Overdue since ${shortDate(t.due_date)}` });
  if (isTardy(t)) {
    const days = daysBetween(t.due_date, today(new Date(t.first_proof_at!)));
    flags.push({ kind: "late", text: `Handed in ${days} day${days > 1 ? "s" : ""} late` });
  }
  const thin = thinness(t);
  if (thin) flags.push({ kind: "thin", text: thin.kind === "link" ? "Thin proof: no explanation next to it" : `Thin proof: ${thin.have} ${thin.have === 1 ? "word" : "words"} for ${hoursText(t.estimated_hours)} of work` });
  if (t.ai_check?.result === "flag") flags.push({ kind: "ai", text: "AI suggests checking this one" });
  if (t.ai_check?.result === "unread" && t.status === "submitted") flags.push({ kind: "review", text: t.proof_file?.type.startsWith("image/") ? "Needs review: AI doesn't read photos" : `Needs review: AI couldn't read this ${t.proof_type === "file" ? "file" : "link"}` });
  return flags;
}

export function log(p: Project, type: EventType, m: Pick<Member, "id" | "name">, now: string, more: Partial<HistoryEvent> = {}) {
  const last = p.events.at(-1);
  // Ten quick edits read better as one line that says ten.
  if (type === "edited" && last?.type === "edited" && last.by === m.id) {
    last.at = now;
    last.count = (last.count ?? 1) + 1;
    return;
  }
  // Asking or replying over and over is one line too, so nobody can bury the history under it.
  if ((type === "offered" || type === "replied") && last?.type === type && last.by === m.id && last.task_id === more.task_id) {
    Object.assign(last, more, { at: now });
    return;
  }
  p.events.push({ at: now, type, by: m.id, by_name: m.name, ...more });
  while (p.events.length > LIMITS.events) p.events.splice(Math.max(0, p.events.findIndex((e) => SMALL.has(e.type))), 1);
}
/** Dropped first when the history is full. Proof, checks and moves stay as long as possible. */
const SMALL = new Set<EventType>(["edited", "offered", "refused", "replied"]);
const about = (t: Task) => ({ task_id: t.id, title: t.title, owner_id: t.owner_id, ...(isTardy(t) && { late: true }) });

/** The most hours this person ever had on a task, so passing work on doesn't make it look like they never agreed to it. */
const agreedOn = (t: ProfessorTask, id: string) =>
  Math.max(0, !t.pending && isOn(t, id) ? t.estimated_hours / team(t).length : 0, ...t.moves.filter((x) => x.from === id).map((x) => x.held));

/** Who has done how much, counting only confirmed work. Listed in group order, never ranked. */
export function contribution(members: { id: string; name: string }[], tasks: ProfessorTask[], now = today()) {
  const done = tasks.filter((t) => t.status === "done");
  const sum = (list: ProfessorTask[]) => list.reduce((a, t) => a + t.estimated_hours, 0);
  const all = sum(done);
  return members.map((m) => {
    const mine = sharesOf(done, m.id);
    const rated = mine.filter((t) => t.quality);
    // Flags are judged on the whole task, not on one person's part of it.
    const flags = tasks.filter((t) => isOn(t, m.id)).flatMap((t) => flagsOf(t, now).map((f) => ({ kind: f.kind, id: t.id })));
    const doubtful = new Set(flags.filter((f) => f.kind === "thin" || f.kind === "ai").map((f) => f.id));
    return {
      id: m.id, name: m.name, hours: sum(mine), share: all ? sum(mine) / all : 0,
      agreed: tasks.reduce((a, t) => a + agreedOn(t, m.id), 0),
      flagged: sum(mine.filter((t) => doubtful.has(t.id))),
      flags,
      moved: tasks.flatMap((t) => t.moves.filter((x) => x.from === m.id && x.kind === "move" && !isOn(t, m.id)).slice(-1).map((x) => ({ id: t.id, to: x.to }))),
      quality: rated.length ? rated.reduce((a, t) => a + t.quality!, 0) / rated.length : null,
      checks: done.filter((t) => t.confirmed_by === m.id || t.checks.some((c) => c.by === m.id)).length,
    };
  });
}

/** What someone sees when they decide about a task. It's sent back with their answer, so nobody says yes to something that changed a moment earlier. */
export const versionOf = (t: Task) => JSON.stringify([t.title, t.description, t.estimated_hours, t.start_date, t.due_date, t.submitted_at, t.offer]);

export function requireSeen(t: Task, seen: unknown) {
  if (typeof seen === "string" && seen !== versionOf(t)) throw new AppError(409, "This changed while you were looking at it. Close it and look again.");
}

/** Professors give extensions. After the lock the deadline can only move later, so nobody's agreed dates break. */
export function setDeadline(p: Project, m: Member, deadline: unknown, now: string) {
  requireLeader(m);
  checkDeadline(deadline);
  if (deadline === p.deadline) return;
  if (p.locked_at && deadline < p.deadline) throw new AppError(409, "Everyone agreed to dates up to the current deadline, so it can only move later.");
  const after = p.tasks.find((t) => t.due_date > deadline);
  if (after) throw new AppError(409, `"${after.title}" is due on ${shortDate(after.due_date)}. Change that date first.`);
  p.deadline = deadline;
  if (!p.locked_at) planChanged(p);
  log(p, "deadline", m, now, { title: deadline });
}

export function checkDeadline(d: unknown): asserts d is string {
  if (!isDate(d)) throw new AppError(400, "Choose a deadline.");
  if (d < today()) throw new AppError(400, "That deadline has already passed.");
  if (daysBetween(today(), d) > LIMITS.days) throw new AppError(400, "Choose a deadline within the next two years.");
}

/** Why the leader can't delete this task, or null when they can. */
export function deleteProblem(p: { locked_at: string | null; tasks: Task[] }, t: Task): string | null {
  const gone = p.tasks.filter((x) => x.id === t.id || x.parent_id === t.id);
  const say = (x: Task) => (x === t ? "This task" : `"${x.title}"`);
  // Work someone handed in is their contribution. The leader can't make it disappear.
  const handedIn = p.locked_at && gone.find((x) => x.status !== "todo");
  if (handedIn) return `${say(handedIn)} already has proof, so it can't be deleted.`;
  // Otherwise deleting a task would also delete the record of who gave it away, or of who didn't do it.
  const moved = gone.find((x) => x.moves.length);
  if (moved) return `${say(moved)} changed hands, so it stays on record.`;
  const late = p.locked_at && gone.find((x) => isOverdue(x));
  if (late) return `${say(late)} is overdue, so it stays on record. You can still move it to someone else.`;
  return null;
}

/** Any change to the plan cancels every acceptance. */
export function planChanged(p: Project) {
  p.plan_version += 1;
  for (const m of p.members) m.accepted_at = null;
}

export function requireLeader(m: Member) {
  if (!m.is_leader) throw new AppError(403, "Only the group leader can change the plan.");
}

export function requireUnlocked(p: Project) {
  if (p.locked_at) throw new AppError(409, "The plan is locked, so it can't be changed.");
}

export function findTask(p: Project, id: string): Task {
  const t = p.tasks.find((x) => x.id === id);
  if (!t) throw new AppError(404, "That task no longer exists.");
  return t;
}

export function accept(p: Project, m: Member, seenVersion: number, now: string) {
  requireUnlocked(p);
  if (statusOf(p) !== "reviewing") throw new AppError(409, "Every task needs an owner before anyone can accept.");
  if (p.members.length < 2) throw new AppError(409, "A group needs at least two members.");
  if (seenVersion !== p.plan_version) throw new AppError(409, "The plan just changed. Check it again, then accept.");
  if (m.accepted_at) return;
  // Otherwise work would be overdue from the moment everyone agreed to it.
  const stale = p.tasks.find((t) => t.due_date < today(new Date(now)));
  if (stale) throw new AppError(409, `"${stale.title}" was due on ${shortDate(stale.due_date)}. The leader has to choose a new date first.`);
  m.accepted_at = now;
  log(p, "accepted", m, now);
  if (p.members.every((x) => x.accepted_at)) {
    p.locked_at = now;
    log(p, "locked", m, now);
  }
}

/** Someone always has to stay off a task, so there's a person left to check it. */
export const maxPartners = (members: number) => Math.max(0, members - 2);

/** So one person who never answers can't hold up the group. Their tasks go back to the list. */
/** More than half of everyone, counting the current leader, so a few people can't take over a group. */
export const votesNeeded = (members: number) => Math.floor(members / 2) + 1;

/**
 * A leader who disappears would leave the group stuck, so members can choose another one.
 * The new leader has to be one of the voters: nobody gets the job without saying yes.
 */
export function voteLeader(p: Project, m: Member, choice: unknown, now: string) {
  if (!p.locked_at) throw new AppError(409, "You can vote for a new leader once everyone has accepted the plan.");
  if (!choice) {
    delete p.leader_votes[m.id];
    return;
  }
  const next = p.members.find((x) => x.id === choice);
  if (!next) throw new AppError(404, "This person isn't in the group.");
  if (next.is_leader) throw new AppError(409, `${next.name} is already the leader.`);
  p.leader_votes[m.id] = next.id;
  const voters = p.members.filter((x) => p.leader_votes[x.id] === next.id);
  if (voters.length < votesNeeded(p.members.length) || !voters.includes(next)) return;
  const old = p.members.find((x) => x.is_leader);
  for (const x of p.members) x.is_leader = x === next;
  p.leader_votes = {};
  log(p, "leader", next, now, { title: old?.name, other: voters.map((x) => x.name).join(", ") });
}

export function removeMember(p: Project, leader: Member, memberId: string, now: string) {
  requireLeader(leader);
  requireUnlocked(p);
  const gone = p.members.find((m) => m.id === memberId);
  if (!gone) throw new AppError(404, "That person isn't in the group.");
  if (gone.id === leader.id) throw new AppError(409, "The leader can't be removed.");
  p.members = p.members.filter((m) => m.id !== gone.id);
  for (const t of p.tasks) {
    const left = team(t).filter((id) => id !== gone.id);
    if (left.length === team(t).length) continue;
    if (t.owner_id === gone.id) t.reason = left.length ? BY_LEADER : "";
    t.owner_id = left[0] ?? null;
    t.partner_ids = left.slice(1);
  }
  for (const t of p.tasks) t.partner_ids = t.partner_ids.slice(0, maxPartners(p.members.length));
  planChanged(p);
  log(p, "removed", leader, now, { title: gone.name });
}

/** After the lock, a new task counts only once its owner agrees to it. */
export function answerTask(p: Project, m: Member, taskId: string, yes: boolean, now: string) {
  const t = findTask(p, taskId);
  if (t.owner_id !== m.id) throw new AppError(403, "Only the person it's meant for can answer.");
  if (!t.pending) throw new AppError(409, "This task is already agreed.");
  if (yes && t.due_date < today(new Date(now))) throw new AppError(409, "The due date has already passed. Ask the leader for a new one before you agree.");
  log(p, yes ? "agreed" : "declined", m, now, about(t));
  if (yes) t.pending = false;
  else Object.assign(t, { owner_id: null, reason: "" });
}

const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
export const countWords = (s: string) => [...segmenter.segment(s)].filter((x) => x.isWordLike).length;

/** Words expected for each hour of work: in a written note, and in a linked Google Doc, which holds the work itself. */
export const WORDS_PER_HOUR = { text: 15, doc: 50 };

type ProofParts = Pick<Task, "estimated_hours" | "proof_type" | "proof_value" | "proof_note" | "proof_words">;

/**
 * Says when proof is too small for the size of the task. Plain counting, no AI.
 * It can't tell good work from bad, so it never blocks anyone. It only asks for a second pair of eyes.
 */
export function thinness(t: ProofParts): { kind: "text" | "doc" | "link"; have: number; need: number } | null {
  if (!t.proof_value) return null;
  const note = countWords(t.proof_note ?? "");
  // "link" is anything we can't count words in, which includes photos.
  const kind = t.proof_type === "text" ? "text" : t.proof_words === null ? "link" : "doc";
  if (kind === "link") return note ? null : { kind, have: 0, need: 1 };
  const have = kind === "text" ? countWords(t.proof_value) : t.proof_words! + note;
  const need = Math.ceil(t.estimated_hours * WORDS_PER_HOUR[kind]);
  return have < need ? { kind, have, need } : null;
}

/** Thin proof needs two teammates who aren't on the task, or one when only one is left. */
export const checksNeeded = (members: number, t: Shared) => Math.max(1, Math.min(2, members - team(t).length));

/** Asks someone to take a task over, or to share it. Their credit changes, so nothing moves until they say yes. */
export function offerTask(p: Project, m: Member, taskId: string, ask: { to: unknown; kind: unknown; due_date?: unknown; reason?: unknown }, now: string) {
  if (!p.locked_at) throw new AppError(409, "The leader can change the owner until the plan is locked.");
  if (today(new Date(now)) > p.deadline) throw new AppError(409, "The deadline has passed. Talk to your professor about who did what.");
  const t = findTask(p, taskId);
  if (!m.is_leader && !isOn(t, m.id)) throw new AppError(403, "Only the leader or someone on this task can do that.");
  if (t.pending) throw new AppError(409, "Its owner hasn't agreed to this task yet.");
  const kind = ask.kind === "join" ? "join" : "move";
  // The leader can move work someone else really did, even after the owner handed something in. What they handed in stays on record.
  if (t.status !== "todo" && (kind === "join" || !m.is_leader)) throw new AppError(409, "This task already has proof. Only the leader can move it now.");
  if (t.offer) throw new AppError(409, "Someone was already asked. Cancel that first.");
  const to = p.members.find((x) => x.id === ask.to);
  if (!to) throw new AppError(400, "Choose a teammate.");
  // Someone sharing a task gives away their own part. The owner's part is up to the owner or the leader.
  const from = kind === "move" && !m.is_leader && t.owner_id !== m.id ? m.id : t.owner_id!;
  if (kind === "join" || from !== t.owner_id ? isOn(t, to.id) : t.owner_id === to.id) throw new AppError(400, `${to.name} is already on this task.`);
  // One person fewer means more hours for everyone left, and only one of them was asked.
  if (kind === "move" && isOn(t, to.id) && t.partner_ids.length > 1) throw new AppError(409, `${to.name} already shares this task, so the others would get more hours without being asked. Choose someone who isn't on it.`);
  if (t.moves.length >= LIMITS.moves) throw new AppError(409, "This task has changed hands too many times. Agree on who does it first.");
  if (kind === "join" && t.partner_ids.length >= maxPartners(p.members.length)) throw new AppError(409, "Someone has to stay off this task so they can check it.");
  const reason = typeof ask.reason === "string" ? ask.reason.trim().slice(0, LIMITS.note) : "";
  if (kind === "move" && !reason) throw new AppError(400, "Say why it's moving. Your professor can see the reason.");
  let due_date: string | null = null;
  const whole = kind === "move" && from === t.owner_id;
  if (whole && ask.due_date && ask.due_date !== t.due_date) {
    if (!isDate(ask.due_date) || ask.due_date < today() || ask.due_date > p.deadline) throw new AppError(400, "Choose a new due date between today and the project deadline.");
    due_date = ask.due_date;
  }
  if (whole && !due_date && t.due_date < today()) throw new AppError(400, "The due date has passed. Choose a new one, so they don't start out late.");
  t.offer = { to: to.id, by: m.id, kind, from, due_date, reason };
  if (to.id === m.id) return answerOffer(p, m, taskId, true, now);
  log(p, "offered", m, now, { ...about(t), other: to.name, kind });
}

/** The hours someone gets by saying yes: an equal part of everyone who would then be on the task. */
export function offerHours(t: Task, to: string, kind: "move" | "join", from = t.owner_id) {
  const others = team(t).filter((id) => id !== to && (kind === "join" || id !== from));
  return t.estimated_hours / (others.length + 1);
}

export function answerOffer(p: Project, m: Member, taskId: string, yes: boolean, now: string) {
  const t = findTask(p, taskId);
  if (!t.offer) throw new AppError(409, "This request was cancelled.");
  if (t.offer.to !== m.id) throw new AppError(403, "Only the person who was asked can answer.");
  const { kind, due_date, by, reason, from: giver } = t.offer;
  if (yes && today(new Date(now)) > p.deadline) throw new AppError(409, "The deadline has passed. Talk to your professor about who did what.");
  if (yes && kind === "move" && giver === t.owner_id && (due_date ?? t.due_date) < today(new Date(now))) throw new AppError(409, "The due date in this request has passed. Ask for a new one.");
  t.offer = null;
  if (!yes) return log(p, "refused", m, now, { ...about(t), kind });
  const held = t.estimated_hours / team(t).length;
  const record = (from: string): Task["moves"][number] => ({
    kind, from, to: m.id, by, at: now, reason, held, old_due_date: t.due_date,
    old_proof: t.proof_value && t.submitted_at ? { type: t.proof_type!, value: t.proof_value, note: t.proof_note, file: t.proof_file, submitted_at: t.submitted_at, confirmed: t.status === "done" } : null,
  });
  const from = namer(p.members)(t.owner_id);
  if (kind === "join") {
    t.moves.push(...team(t).map(record));
    t.partner_ids.push(m.id);
    return log(p, "shared", m, now, { ...about(t), other: from });
  }
  t.moves.push(record(giver));
  if (giver !== t.owner_id) {
    // Only one part of a shared task changes hands. The rest of the team carries on.
    t.partner_ids = t.partner_ids.map((id) => (id === giver ? m.id : id));
    return log(p, "moved", m, now, { ...about(t), other: namer(p.members)(giver) });
  }
  // The new owner starts fresh. Their own proof and their own dates count from here.
  Object.assign(t, { ...noProof(), first_proof_at: null, reply: null, review_note: null });
  t.partner_ids = t.partner_ids.filter((id) => id !== m.id);
  t.owner_id = m.id;
  t.reason = "";
  if (due_date) t.due_date = due_date;
  if (t.start_date > t.due_date) t.start_date = t.due_date;
  log(p, "moved", m, now, { ...about(t), other: from });
}

export function cancelOffer(p: Project, m: Member, taskId: string) {
  const t = findTask(p, taskId);
  if (!m.is_leader && !isOn(t, m.id)) throw new AppError(403, "Only the leader or someone on this task can do that.");
  t.offer = null;
}

/** Why AI can't check this proof, or null when it can. Checked before every call, so nothing is spent on proof it can't read. */
export function reviewProblem(t: ProofParts & Pick<Task, "status" | "ai_check">): string | null {
  if (t.status !== "submitted") return "This task isn't waiting to be checked.";
  if (thinness(t)) return "This proof is too thin for AI to check. Two teammates have to look at it.";
  if (t.proof_type !== "text" && t.proof_words === null) return "AI can't read this proof. A teammate has to open it.";
  if (t.ai_check && t.ai_check.result !== "failed") return "AI already looked at this proof. A teammate has to check it.";
  return null;
}

/** AI can finish a task, or suggest that someone checks it. It never blocks, rates or sends anything back. */
export function applyReview(p: Project, t: Task, check: Pick<AICheck, "result" | "note">, now: string) {
  t.ai_check = { at: now, ...check };
  // A teammate may have confirmed it while AI was still reading.
  if (check.result !== "ok" || t.status !== "submitted") return;
  Object.assign(t, { status: "done", confirmed_by: AI_ID, confirmed_at: now, quality: null });
  log(p, "confirmed", AI_PERSON, now, about(t));
}

const noProof = () => ({
  status: "todo" as const, proof_type: null, proof_value: null, proof_file: null, proof_note: null, proof_words: null,
  checks: [] as Task["checks"], ai_check: null, submitted_at: null, confirmed_by: null, confirmed_at: null, quality: null,
});
const sendBack = (t: Task, review_note: string) => Object.assign(t, { ...noProof(), review_note });

/** Work that was flagged, or that nobody could open yet, can be handed in again. The rest stays as it was checked. */
export function canReplace(t: ProfessorTask): boolean {
  const kinds = flagsOf(t).map((f) => f.kind);
  return t.status !== "todo" && (kinds.includes("thin") || kinds.includes("ai") || kinds.includes("review"));
}

/** One short explanation next to the flags. It never removes them. */
export function replyToFlag(p: Project, m: Member, taskId: string, answer: unknown, now: string) {
  const t = findTask(p, taskId);
  if (!isOn(t, m.id)) throw new AppError(403, "Only someone on this task can reply.");
  if (!flagsOf(t).length) throw new AppError(409, "This task has no flags to reply to.");
  const text = typeof answer === "string" ? answer.trim() : "";
  if (!text) throw new AppError(400, "Write a short reply.");
  if (text.length > LIMITS.note) throw new AppError(400, `Keep your reply under ${LIMITS.note} characters.`);
  t.reply = { text, at: now, by: m.id };
  log(p, "replied", m, now, about(t));
}

/** Moves the "agreed hours" record along when a task is split, so nobody's total changes. */
export function carryMoves(before: { estimated_hours: number }, t: Task) {
  for (const x of t.moves) if (isOn(t, x.from)) x.held = Math.max(0, x.held - (before.estimated_hours - t.estimated_hours) / team(t).length);
}

/** Why this person can't split this task, or null when they can. */
export function splitProblem(p: { locked_at: string | null; tasks: Task[] }, m: { id: string; is_leader: boolean }, t: Task): string | null {
  if (!m.is_leader && !(p.locked_at && isOn(t, m.id))) return "Only the leader or someone on this task can split it.";
  if (t.offer) return "Someone was asked to take this task. Wait for their answer.";
  if (t.pending) return "Agree to this task before you split it.";
  if (t.status !== "todo") return "This task already has proof.";
  // New steps would start clean, and hide that it was handed in before.
  if (t.first_proof_at) return "This task was already handed in once, so it can't be split.";
  if (p.tasks.some((x) => x.parent_id === t.id)) return "This task already has subtasks.";
  if (t.estimated_hours < (t.parent_id ? 1 : 1.5)) return "This task is too small to split.";
  return null;
}

/** Shares a task's own hours between its parts, in half hours. A main task keeps `keep` (0.5 h) to put them together, so the total never changes. */
export function splitHours(total: number, weights: number[], keep = 0.5): number[] {
  const halves = Math.round((total - keep) * 2);
  const parts = weights.slice(0, halves).map((w) => (w > 0 ? w : 1));
  if (!parts.length) return [];
  const sum = parts.reduce((a, b) => a + b, 0);
  const spare = halves - parts.length; // everyone gets one half hour first
  const exact = parts.map((w) => (w / sum) * spare);
  const out = exact.map((x) => 1 + Math.floor(x));
  const order = exact.map((x, i) => [x % 1, i]).sort((a, b) => b[0] - a[0]);
  for (let i = 0, left = halves - out.reduce((a, b) => a + b, 0); i < left; i++) out[order[i][1]] += 1;
  return out.map((x) => x / 2);
}

export type NewProof = { link?: unknown; note?: unknown; file?: { key: string } & ProofFile; words?: number | null };

export function submitProof(p: Project, m: Member, taskId: string, proof: NewProof, now: string) {
  if (!p.locked_at) throw new AppError(409, "Tasks can be finished once everyone accepts the plan.");
  const t = findTask(p, taskId);
  if (!isOn(t, m.id)) throw new AppError(403, "Only someone on this task can add proof.");
  if (t.pending) throw new AppError(409, "Agree to this task before you add proof.");
  const again = canReplace(t);
  if (t.status !== "todo" && !again) throw new AppError(409, "This task already has proof.");
  const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const [url, note] = [clean(proof.link), clean(proof.note)];
  if (!url && !proof.file) throw new AppError(400, "Add a link, a file or a photo of the work.");
  if (Math.max(url.length, note.length) > LIMITS.proof) throw new AppError(400, `Keep proof under ${LIMITS.proof} characters.`);
  if (url && !proof.file && !isWebLink(url)) throw new AppError(400, "Enter a full link that starts with https://");
  const { key, ...file } = proof.file ?? { key: "" };
  const words = proof.words ?? null;
  Object.assign(t, {
    ...noProof(), status: "submitted", proof_type: key ? "file" : "link", proof_value: key || url, proof_file: key ? file : null,
    proof_note: note || null, proof_words: words, ai_check: words === null ? { at: now, result: "unread", note: "" } : null,
    offer: null, submitted_at: now, first_proof_at: t.first_proof_at ?? now, review_note: null,
  });
  log(p, again ? "replaced" : "proof", m, now, about(t));
}

/** Uploaded files this project still points to. Any other file can be deleted. */
export const filesOf = (p: Pick<Project, "tasks">): Map<string, ProofFile> => new Map(p.tasks.flatMap((t) => [
  ...(t.proof_type === "file" && t.proof_file ? [[t.proof_value!, t.proof_file] as const] : []),
  ...t.moves.flatMap((x) => (x.old_proof?.file ? [[x.old_proof.value, x.old_proof.file] as const] : [])),
]));

/** Strong proof has to be something others can open, plus an explanation. */
export const canBeStrong = (t: Pick<Task, "proof_type" | "proof_note">) => (t.proof_type === "link" || t.proof_type === "file") && !!t.proof_note;

export function reviewProof(p: Project, m: Member, taskId: string, answer: { quality: unknown; note?: unknown } | { fix: unknown }, now: string) {
  const t = findTask(p, taskId);
  if (isOn(t, m.id)) throw new AppError(403, "Someone else has to check your task.");
  // A teammate can always overrule AI, but not another teammate.
  const overrule = "fix" in answer && t.confirmed_by === AI_ID;
  if (t.status !== "submitted" && !overrule) throw new AppError(409, "This task isn't waiting to be checked.");
  if ("fix" in answer) {
    const note = typeof answer.fix === "string" ? answer.fix.trim().slice(0, LIMITS.note) : "";
    if (!note) throw new AppError(400, "Say what needs fixing.");
    const event = about(t);
    sendBack(t, note);
    return log(p, "returned", m, now, event);
  }
  if (thinness(t)) {
    if (t.checks.some((c) => c.by === m.id)) throw new AppError(409, "You already checked this. Another teammate has to check it too.");
    const note = typeof answer.note === "string" ? answer.note.trim().slice(0, LIMITS.note) : "";
    if (countWords(note) < 3) throw new AppError(400, "Say what you opened and what you saw, in a few words.");
    t.checks.push({ by: m.id, at: now, note });
    if (t.checks.length < checksNeeded(p.members.length, t)) return log(p, "checked", m, now, about(t));
    Object.assign(t, { status: "done", confirmed_by: m.id, confirmed_at: now, quality: 1 });
    return log(p, "confirmed", m, now, { ...about(t), quality: 1 });
  }
  const quality = Number(answer.quality) as Quality;
  if (![1, 2, 3].includes(quality)) throw new AppError(400, "Say how well the proof shows the work.");
  if (quality === 3 && !canBeStrong(t)) throw new AppError(400, "Strong proof needs both the work and an explanation.");
  Object.assign(t, { status: "done", confirmed_by: m.id, confirmed_at: now, quality });
  log(p, "confirmed", m, now, { ...about(t), quality });
}

/** Blocks javascript: and data: links, which would otherwise run when a teammate clicks them. */
export function isWebLink(v: string): boolean {
  try {
    const u = new URL(v);
    return (u.protocol === "https:" || u.protocol === "http:") && u.hostname.includes(".");
  } catch {
    return false;
  }
}

export function clampHours(h: unknown): number {
  const n = Math.round(Number(h) * 2) / 2;
  return Number.isFinite(n) ? Math.min(40, Math.max(0.5, n)) : 1;
}

export function isDate(d: unknown): d is string {
  return typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
}

/** Campus time, so "today" is right even when the server runs elsewhere. */
export function today(at = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(at);
}

export function clampDue(d: unknown, deadline: string, from = today()): string {
  if (!isDate(d) || d > deadline) return deadline;
  return d < from ? (from < deadline ? from : deadline) : d;
}

/** A start that makes sense: never after the due date, and never missing. */
export function clampStart(d: unknown, due: string, from: string): string {
  if (isDate(d) && d <= due) return d < from && from <= due ? from : d;
  const guess = new Date(Date.parse(due) - 2 * 86400000).toISOString().slice(0, 10);
  return guess < from ? (from <= due ? from : due) : guess;
}

/** The history a project must have had, worked out from its tasks. Used for the sample and for projects made before history was kept. */
export function pastEvents(p: Omit<Project, "events">): HistoryEvent[] {
  const lead = p.members.find((m) => m.is_leader) ?? p.members[0];
  const name = (id: string | null) => p.members.find((m) => m.id === id)?.name ?? "Someone";
  const e: HistoryEvent[] = [{ at: p.created_at, type: "created", by: lead.id, by_name: lead.name }];
  if (p.locked_at) e.push({ at: p.locked_at, type: "locked", by: lead.id, by_name: lead.name });
  for (const t of p.tasks) {
    if (t.submitted_at) e.push({ at: t.submitted_at, type: "proof", by: t.owner_id!, by_name: name(t.owner_id), ...about(t) });
    if (t.confirmed_at) e.push({ at: t.confirmed_at, type: "confirmed", by: t.confirmed_by!, by_name: name(t.confirmed_by), ...about(t), ...(t.quality && { quality: t.quality }) });
  }
  return e.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

/** Fills in fields that projects saved by an earlier version don't have. */
export function upgrade(p: Project): Project {
  const from = today(new Date(p.created_at));
  p.profile_calls ??= 0;
  p.review_calls ??= 0;
  p.uploads ??= 0;
  p.leader_votes ??= {};
  for (const t of p.tasks) {
    t.parent_id ??= null;
    t.pending ??= false;
    t.proof_note ??= null;
    t.proof_words ??= null;
    t.checks ??= [];
    t.partner_ids ??= [];
    t.offer ??= null;
    if (t.offer) t.offer.from ??= t.owner_id!;
    t.moves ??= [];
    t.proof_file ??= null;
    t.first_proof_at ??= t.submitted_at;
    t.reply ??= null;
    const old = t.ai_check as unknown as { at: string; verdict?: "pass" | "unsure"; summary?: string } | null | undefined;
    t.ai_check = old?.verdict ? { at: old.at, result: old.verdict === "pass" ? "ok" : "unsure", note: old.summary ?? "" } : (t.ai_check ?? null);
    t.quality ??= null;
    t.review_note ??= null;
    t.start_date ??= clampStart(null, t.due_date, from);
  }
  p.events ??= pastEvents(p);
  return p;
}

export function memberView(p: Project, me: Member): MemberView {
  return {
    id: p.id, name: p.name, brief_text: p.brief_text, deadline: p.deadline, created_at: p.created_at, locked_at: p.locked_at,
    status: statusOf(p), plan_version: p.plan_version, is_sample: p.is_sample,
    join_token: `${p.id}.${p.join_secret}`, view_token: `${p.id}.${p.view_secret}`,
    me: { id: me.id, name: me.name, is_leader: me.is_leader, profile_text: me.profile_text },
    members: p.members.map((m) => ({ id: m.id, name: m.name, is_leader: m.is_leader, answered: !!m.profile_text, accepted: !!m.accepted_at })),
    leader_votes: Object.entries(p.leader_votes).map(([by, id]) => ({ by, for: id })),
    // Words from someone's answers go back to that person only, and only while the task is theirs.
    tasks: p.tasks.map((t) => (t.because && (t.because.by !== me.id || t.owner_id !== me.id) ? { ...t, because: undefined } : t)), events: p.events,
  };
}

export function professorView(p: Project): ProfessorView {
  return {
    name: p.name, deadline: p.deadline, created_at: p.created_at, locked_at: p.locked_at, status: statusOf(p), is_sample: p.is_sample,
    members: p.members.map((m) => ({ id: m.id, name: m.name })),
    tasks: p.tasks.map(({ reason: _reason, because: _because, skill: _skill, review_note: _note, offer: _offer, ...t }) => ({ ...t, ai_check: t.ai_check && { ...t.ai_check, note: "" } })), events: p.events,
  };
}
