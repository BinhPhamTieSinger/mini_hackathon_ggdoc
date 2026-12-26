import type { MemberView, Member, ProfessorView, Project, Status, Task } from "./types.ts";

export const FAIR_SHARE = 0.2;
export const LIMITS = { name: 60, project: 120, brief: 20000, profile: 2000, title: 140, text: 1000, proof: 2000, members: 12, tasks: 60, aiCalls: 30 };

/** Shown instead of an AI reason when a person made the choice. */
export const BY_LEADER = "Assigned by the leader.";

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

/** Hours are always added up here. The AI's own totals are never used. */
export function balance(members: { id: string }[], tasks: Pick<Task, "owner_id" | "estimated_hours">[]) {
  const hours = new Map(members.map((m) => [m.id, 0]));
  for (const t of tasks) if (t.owner_id && hours.has(t.owner_id)) hours.set(t.owner_id, hours.get(t.owner_id)! + t.estimated_hours);
  const total = [...hours.values()].reduce((a, b) => a + b, 0);
  const average = members.length ? total / members.length : 0;
  const off = members.filter((m) => Math.abs(hours.get(m.id)! - average) > average * FAIR_SHARE + 1e-9).map((m) => m.id);
  return { hours, average, off, fair: off.length === 0 };
}

/** Past its due date with no proof yet. */
export const isOverdue = (t: Pick<Task, "status" | "due_date">, now = today()) => t.status === "todo" && t.due_date < now;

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
  m.accepted_at ??= now;
  if (p.members.every((x) => x.accepted_at)) p.locked_at = now;
}

export function submitProof(p: Project, m: Member, taskId: string, type: unknown, value: unknown, now: string) {
  if (!p.locked_at) throw new AppError(409, "Tasks can be finished once everyone accepts the plan.");
  const t = findTask(p, taskId);
  if (t.owner_id !== m.id) throw new AppError(403, "Only the task owner can add proof.");
  if (t.status !== "todo") throw new AppError(409, "This task already has proof.");
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) throw new AppError(400, "Add proof before you mark this done.");
  if (v.length > LIMITS.proof) throw new AppError(400, `Keep proof under ${LIMITS.proof} characters.`);
  if (type !== "text" && type !== "link") throw new AppError(400, "Proof must be text or a link.");
  if (type === "link" && !isWebLink(v)) throw new AppError(400, "Enter a full link that starts with https://");
  Object.assign(t, { status: "submitted", proof_type: type, proof_value: v, submitted_at: now });
}

export function reviewProof(p: Project, m: Member, taskId: string, ok: boolean, now: string) {
  const t = findTask(p, taskId);
  if (t.owner_id === m.id) throw new AppError(403, "Someone else has to check your task.");
  if (t.status !== "submitted") throw new AppError(409, "This task isn't waiting to be checked.");
  if (ok) Object.assign(t, { status: "done", confirmed_by: m.id, confirmed_at: now });
  else Object.assign(t, { status: "todo", proof_type: null, proof_value: null, submitted_at: null });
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

export function memberView(p: Project, me: Member): MemberView {
  return {
    id: p.id, name: p.name, brief_text: p.brief_text, deadline: p.deadline, created_at: p.created_at, locked_at: p.locked_at,
    status: statusOf(p), plan_version: p.plan_version, is_sample: p.is_sample,
    join_token: `${p.id}.${p.join_secret}`, view_token: `${p.id}.${p.view_secret}`,
    me: { id: me.id, name: me.name, is_leader: me.is_leader, profile_text: me.profile_text },
    members: p.members.map((m) => ({ id: m.id, name: m.name, is_leader: m.is_leader, answered: !!m.profile_text, accepted: !!m.accepted_at })),
    tasks: p.tasks,
  };
}

export function professorView(p: Project): ProfessorView {
  return {
    name: p.name, deadline: p.deadline, created_at: p.created_at, locked_at: p.locked_at, status: statusOf(p), is_sample: p.is_sample,
    members: p.members.map((m) => ({ id: m.id, name: m.name })),
    tasks: p.tasks.map(({ reason: _reason, skill: _skill, ...t }) => t),
  };
}
