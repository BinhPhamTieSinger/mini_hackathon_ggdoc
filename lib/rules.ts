import type { EventType, HistoryEvent, MemberView, Member, ProfessorTask, ProfessorView, Project, Quality, Status, Task } from "./types.ts";

export const FAIR_SHARE = 0.2;
export const LIMITS = { name: 60, project: 120, brief: 20000, profile: 2000, title: 140, text: 1000, proof: 2000, members: 12, tasks: 60, aiCalls: 30, profileCalls: 36, events: 500, document: 8000, note: 300, reviewCalls: 20, work: 12000 };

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

/** Handed in after the due date. It still counts, but it stays yellow. */
export const isTardy = (t: Pick<Task, "submitted_at" | "due_date">) => !!t.submitted_at && today(new Date(t.submitted_at)) > t.due_date;

export function log(p: Project, type: EventType, m: Pick<Member, "id" | "name">, now: string, more: Partial<HistoryEvent> = {}) {
  const last = p.events.at(-1);
  // Ten quick edits read better as one line that says ten.
  if (type === "edited" && last?.type === "edited" && last.by === m.id) {
    last.at = now;
    last.count = (last.count ?? 1) + 1;
    return;
  }
  p.events.push({ at: now, type, by: m.id, by_name: m.name, ...more });
  if (p.events.length > LIMITS.events) p.events.splice(0, p.events.length - LIMITS.events);
}
const about = (t: Task) => ({ task_id: t.id, title: t.title, owner_id: t.owner_id, ...(isTardy(t) && { late: true }) });

/** Who has done how much, counting only confirmed work. Listed in group order, never ranked. */
export function contribution(members: { id: string; name: string }[], tasks: ProfessorTask[]) {
  const done = tasks.filter((t) => t.status === "done");
  const sum = (list: ProfessorTask[]) => list.reduce((a, t) => a + t.estimated_hours, 0);
  const all = sum(done);
  return members.map((m) => {
    const mine = sharesOf(done, m.id);
    const rated = mine.filter((t) => t.quality);
    return {
      id: m.id, name: m.name, hours: sum(mine), share: all ? sum(mine) / all : 0,
      done: mine.length, total: tasks.filter((t) => isOn(t, m.id) && !t.pending).length,
      quality: rated.length ? rated.reduce((a, t) => a + t.quality!, 0) / rated.length : null,
      checks: done.filter((t) => t.confirmed_by === m.id || t.checks.some((c) => c.by === m.id)).length,
      // Thin is judged on the whole task, not on one person's part of it.
      thin: done.filter((t) => isOn(t, m.id) && thinness(t)).length,
      late: mine.filter(isTardy).length,
    };
  });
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
  const kind = t.proof_type === "text" ? "text" : t.proof_words === null ? "link" : "doc";
  if (kind === "link") return note ? null : { kind, have: 0, need: 1 };
  const have = kind === "text" ? countWords(t.proof_value) : t.proof_words! + note;
  const need = Math.ceil(t.estimated_hours * WORDS_PER_HOUR[kind]);
  return have < need ? { kind, have, need } : null;
}

/** Thin proof needs two teammates who aren't on the task, or one when only one is left. */
export const checksNeeded = (members: number, t: Shared) => Math.max(1, Math.min(2, members - team(t).length));

/** Asks someone to take a task over, or to share it. Their credit changes, so nothing moves until they say yes. */
export function offerTask(p: Project, m: Member, taskId: string, ask: { to: unknown; kind: unknown; due_date?: unknown }, now: string) {
  if (!p.locked_at) throw new AppError(409, "The leader can change the owner until the plan is locked.");
  const t = findTask(p, taskId);
  if (!m.is_leader && !isOn(t, m.id)) throw new AppError(403, "Only the leader or someone on this task can do that.");
  if (t.pending) throw new AppError(409, "Its owner hasn't agreed to this task yet.");
  if (t.status !== "todo") throw new AppError(409, "This task already has proof.");
  if (t.offer) throw new AppError(409, "Someone was already asked. Cancel that first.");
  const to = p.members.find((x) => x.id === ask.to);
  if (!to) throw new AppError(400, "Choose a teammate.");
  const kind = ask.kind === "join" ? "join" : "move";
  // Someone sharing a task can bring in others, but can't give away its owner's part.
  if (kind === "move" && !m.is_leader && t.owner_id !== m.id) throw new AppError(403, "Only the owner or the leader can hand this over.");
  if (kind === "join" ? isOn(t, to.id) : t.owner_id === to.id) throw new AppError(400, `${to.name} is already on this task.`);
  if (kind === "join" && t.partner_ids.length >= maxPartners(p.members.length)) throw new AppError(409, "Someone has to stay off this task so they can check it.");
  let due_date: string | null = null;
  if (ask.due_date && ask.due_date !== t.due_date) {
    if (!isDate(ask.due_date) || ask.due_date < today() || ask.due_date > p.deadline) throw new AppError(400, "Choose a new due date between today and the project deadline.");
    due_date = ask.due_date;
  }
  t.offer = { to: to.id, by: m.id, kind, due_date };
  if (to.id === m.id) return answerOffer(p, m, taskId, true, now);
  log(p, "offered", m, now, { ...about(t), other: to.name, kind });
}

/** The hours someone gets by saying yes: an equal part of everyone who would then be on the task. */
export function offerHours(t: Task, to: string, kind: "move" | "join") {
  const others = (kind === "join" ? team(t) : t.partner_ids).filter((id) => id !== to);
  return t.estimated_hours / (others.length + 1);
}

export function answerOffer(p: Project, m: Member, taskId: string, yes: boolean, now: string) {
  const t = findTask(p, taskId);
  if (!t.offer) throw new AppError(409, "This request was cancelled.");
  if (t.offer.to !== m.id) throw new AppError(403, "Only the person who was asked can answer.");
  const { kind, due_date } = t.offer;
  t.offer = null;
  if (!yes) return log(p, "refused", m, now, { ...about(t), kind });
  if (kind === "join") {
    t.partner_ids.push(m.id);
    return log(p, "shared", m, now, { ...about(t), other: namer(p.members)(t.owner_id) });
  }
  const from = namer(p.members)(t.owner_id);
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
  if (t.ai_check) return "AI already looked at this proof. A teammate has to check it.";
  if (thinness(t)) return "This proof is too thin for AI to check. Two teammates have to look at it.";
  if (t.proof_type === "link" && t.proof_words === null) return "AI can only read written work and Google Docs that anyone with the link can view.";
  return null;
}

export type Review = { verdict: "pass" | "fix" | "unsure"; quality: Quality; summary: string; fixes: string[] };

/** AI can finish a task or send it back, exactly like a teammate. When it isn't sure, a teammate decides. */
export function applyReview(p: Project, t: Task, r: Review, now: string) {
  if (r.verdict === "fix") {
    const event = about(t);
    sendBack(t, `AI found: ${r.fixes.join(" ")}`);
    return log(p, "returned", AI_PERSON, now, event);
  }
  t.ai_check = { at: now, verdict: r.verdict, summary: r.summary };
  if (r.verdict === "unsure") return;
  Object.assign(t, { status: "done", confirmed_by: AI_ID, confirmed_at: now, quality: r.quality });
  log(p, "confirmed", AI_PERSON, now, { ...about(t), quality: r.quality });
}

const sendBack = (t: Task, review_note: string) =>
  Object.assign(t, { status: "todo", proof_type: null, proof_value: null, proof_note: null, proof_words: null, checks: [], ai_check: null, submitted_at: null, confirmed_by: null, confirmed_at: null, quality: null, review_note });

/** Why this person can't split this task, or null when they can. */
export function splitProblem(p: { locked_at: string | null; tasks: Task[] }, m: { id: string; is_leader: boolean }, t: Task): string | null {
  if (!m.is_leader && !(p.locked_at && isOn(t, m.id))) return "Only the leader or someone on this task can split it.";
  if (t.offer) return "Someone was asked to take this task. Wait for their answer.";
  if (t.pending) return "Agree to this task before you split it.";
  if (t.status !== "todo") return "This task already has proof.";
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

export function submitProof(p: Project, m: Member, taskId: string, link: unknown, note: unknown, now: string, docWords: number | null = null) {
  if (!p.locked_at) throw new AppError(409, "Tasks can be finished once everyone accepts the plan.");
  const t = findTask(p, taskId);
  if (!isOn(t, m.id)) throw new AppError(403, "Only someone on this task can add proof.");
  if (t.pending) throw new AppError(409, "Agree to this task before you add proof.");
  if (t.status !== "todo") throw new AppError(409, "This task already has proof.");
  const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const [url, words] = [clean(link), clean(note)];
  if (!url && !words) throw new AppError(400, "Add a link or say what you did.");
  if (Math.max(url.length, words.length) > LIMITS.proof) throw new AppError(400, `Keep proof under ${LIMITS.proof} characters.`);
  if (url && !isWebLink(url)) throw new AppError(400, "Enter a full link that starts with https://");
  Object.assign(t, {
    status: "submitted", proof_type: url ? "link" : "text", proof_value: url || words, proof_note: url && words ? words : null,
    proof_words: url ? docWords : null, checks: [], ai_check: null, offer: null, submitted_at: now, review_note: null,
  });
  log(p, "proof", m, now, about(t));
}

/** Strong proof has to be something others can open, plus an explanation. */
export const canBeStrong = (t: Pick<Task, "proof_type" | "proof_note">) => t.proof_type === "link" && !!t.proof_note;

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
  if (quality === 3 && !canBeStrong(t)) throw new AppError(400, "Strong proof needs both a link and an explanation.");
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
  for (const t of p.tasks) {
    t.parent_id ??= null;
    t.pending ??= false;
    t.proof_note ??= null;
    t.proof_words ??= null;
    t.checks ??= [];
    t.partner_ids ??= [];
    t.offer ??= null;
    t.ai_check ??= null;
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
    tasks: p.tasks, events: p.events,
  };
}

export function professorView(p: Project): ProfessorView {
  return {
    name: p.name, deadline: p.deadline, created_at: p.created_at, locked_at: p.locked_at, status: statusOf(p), is_sample: p.is_sample,
    members: p.members.map((m) => ({ id: m.id, name: m.name })),
    tasks: p.tasks.map(({ reason: _reason, skill: _skill, review_note: _note, offer: _offer, ...t }) => t), events: p.events,
  };
}
