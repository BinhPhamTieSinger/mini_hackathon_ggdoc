import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { assignTasks, listTasks } from "./ai.ts";
import {
  AppError, BY_LEADER, LIMITS, accept, clampHours, findTask, isDate, memberView, planChanged, professorView,
  requireLeader, requireUnlocked, reviewProof, submitProof, today,
} from "./rules.ts";
import { sampleProject } from "./sample.ts";
import { createProject, loadProject, updateProject } from "./store.ts";
import type { Member, MemberView, Project, Task } from "./types.ts";

type Body = Record<string, unknown>;

const secret = (bytes = 24) => randomBytes(bytes).toString("base64url");
const newId = () => randomBytes(9).toString("base64url");
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

function text(v: unknown, label: string, max: number, required = true): string {
  const s = typeof v === "string" ? v.trim() : "";
  if (required && !s) throw new AppError(400, `${label} is required.`);
  if (s.length > max) throw new AppError(400, `${label} is too long. The limit is ${max} characters.`);
  return s;
}

function newMember(name: string, is_leader: boolean, profile_text = ""): { member: Member; token: string } {
  const token = secret();
  return { token, member: { id: newId(), name, is_leader, token_hash: hash(token), profile_text, accepted_at: null } };
}

function whoIs(p: Project, token: string | null): Member {
  const m = token && p.members.find((x) => x.token_hash && same(x.token_hash, hash(token)));
  if (!m) throw new AppError(401, "This browser hasn't joined the project.");
  return m;
}

function splitToken(token: string): [string, string] {
  const [id = "", key = ""] = token.split(".");
  return [id, key];
}

export async function create(body: Body) {
  const deadline = body.deadline;
  if (!isDate(deadline)) throw new AppError(400, "Choose a deadline.");
  if (deadline < today()) throw new AppError(400, "The deadline has already passed.");
  const { member, token } = newMember(text(body.leader_name, "Your name", LIMITS.name), true);
  const p: Project = {
    id: newId(), name: text(body.name, "Project name", LIMITS.project), brief_text: text(body.brief_text, "The assignment brief", LIMITS.brief),
    deadline, created_at: new Date().toISOString(), locked_at: null, join_secret: secret(), view_secret: secret(),
    plan_version: 0, ai_calls: 0, is_sample: false, members: [member], tasks: [],
  };
  await createProject(p);
  return { id: p.id, token };
}

export async function createSample() {
  const token = secret();
  const p = sampleProject({ id: newId(), join: secret(), view: secret(), token_hash: hash(token) });
  await createProject(p);
  return { id: p.id, token };
}

export async function joinInfo(joinToken: string) {
  const [id, key] = splitToken(joinToken);
  const p = await loadProject(id);
  if (!same(p.join_secret, key)) throw new AppError(404, "This join link doesn't work. Ask your leader for a new one.");
  return { id: p.id, name: p.name, deadline: p.deadline, locked: !!p.locked_at, members: p.members.map((m) => m.name) };
}

export async function join(joinToken: string, body: Body) {
  const [id, key] = splitToken(joinToken);
  const { member, token } = newMember(text(body.name, "Your name", LIMITS.name), false, text(body.profile_text, "Your answers", LIMITS.profile));
  await updateProject(id, (p) => {
    if (!same(p.join_secret, key)) throw new AppError(404, "This join link doesn't work. Ask your leader for a new one.");
    if (p.locked_at) throw new AppError(409, "This plan is already locked, so nobody else can join.");
    if (p.members.length >= LIMITS.members) throw new AppError(409, `A group can have up to ${LIMITS.members} members.`);
    const key2 = (s: string) => s.normalize("NFC").toLowerCase();
    if (p.members.some((m) => key2(m.name) === key2(member.name))) throw new AppError(409, "That name is taken. Add an initial so your group can tell you apart.");
    p.members.push(member);
    planChanged(p);
  });
  return { id, token };
}

export async function professor(viewToken: string) {
  const [id, key] = splitToken(viewToken);
  const p = await loadProject(id);
  if (!same(p.view_secret, key)) throw new AppError(404, "This link doesn't work. Ask the group for a new one.");
  return professorView(p);
}

export async function view(id: string, token: string | null): Promise<MemberView> {
  const p = await loadProject(id);
  return memberView(p, whoIs(p, token));
}

const blank = { status: "todo", proof_type: null, proof_value: null, submitted_at: null, confirmed_by: null, confirmed_at: null } as const;

async function runAI(id: string, token: string | null, kind: "list_tasks" | "assign_tasks") {
  // Count the call first, so a shared link can't be used to run up the Gemini bill.
  const { project: before } = await updateProject(id, (p) => {
    requireLeader(whoIs(p, token));
    requireUnlocked(p);
    if (kind === "assign_tasks" && p.tasks.length < p.members.length) throw new AppError(409, "Add at least one task per member first.");
    if (p.ai_calls >= LIMITS.aiCalls) throw new AppError(429, "This project has used all its AI attempts. You can still edit the plan by hand.");
    p.ai_calls += 1;
  });
  const drafts = kind === "list_tasks" ? await listTasks(before) : null;
  const assignments = kind === "assign_tasks" ? await assignTasks(before) : null;
  return updateProject(id, (p) => {
    requireUnlocked(p);
    if (p.plan_version !== before.plan_version) throw new AppError(409, "The plan or group changed while AI was working. Try again.");
    if (drafts) p.tasks = drafts.map((d): Task => ({ ...blank, ...d, id: newId(), owner_id: null, reason: "" }));
    for (const a of assignments ?? []) Object.assign(findTask(p, a.task_id), { owner_id: a.member_id, reason: a.reason });
    planChanged(p);
  });
}

function saveTask(p: Project, body: Body) {
  const owner = body.owner_id ? p.members.find((m) => m.id === body.owner_id) : null;
  if (body.owner_id && !owner) throw new AppError(400, "That person isn't in the group.");
  if (!isDate(body.due_date)) throw new AppError(400, "Choose a due date.");
  if (body.due_date > p.deadline) throw new AppError(400, "The due date is after the project deadline.");
  if (!(Number(body.estimated_hours) > 0)) throw new AppError(400, "Enter the estimated hours.");
  const fields = {
    title: text(body.title, "The task name", LIMITS.title), description: text(body.description, "The description", LIMITS.text, false),
    estimated_hours: clampHours(body.estimated_hours), due_date: body.due_date, owner_id: owner?.id ?? null,
  };
  if (body.task_id) {
    const t = findTask(p, String(body.task_id));
    if (t.owner_id !== fields.owner_id) t.reason = owner ? BY_LEADER : "";
    Object.assign(t, fields);
  } else {
    if (p.tasks.length >= LIMITS.tasks) throw new AppError(409, `A project can have up to ${LIMITS.tasks} tasks.`);
    p.tasks.push({ ...blank, ...fields, id: newId(), skill: "", reason: owner ? BY_LEADER : "" });
  }
  planChanged(p);
}

export async function act(id: string, token: string | null, body: Body): Promise<MemberView> {
  const action = body.action;
  if (action === "list_tasks" || action === "assign_tasks") {
    const { project } = await runAI(id, token, action);
    return memberView(project, whoIs(project, token));
  }
  const { project } = await updateProject(id, (p) => {
    const me = whoIs(p, token);
    const now = new Date().toISOString();
    switch (action) {
      case "save_profile":
        requireUnlocked(p);
        me.profile_text = text(body.profile_text, "Your answers", LIMITS.profile);
        return;
      case "save_task":
        requireLeader(me);
        requireUnlocked(p);
        return saveTask(p, body);
      case "delete_task":
        requireLeader(me);
        requireUnlocked(p);
        findTask(p, String(body.task_id));
        p.tasks = p.tasks.filter((t) => t.id !== body.task_id);
        return planChanged(p);
      case "accept":
        return accept(p, me, Number(body.plan_version), now);
      case "submit_proof":
        return submitProof(p, me, String(body.task_id), body.proof_type, body.proof_value, now);
      case "confirm":
        return reviewProof(p, me, String(body.task_id), true, now);
      case "return":
        return reviewProof(p, me, String(body.task_id), false, now);
      default:
        throw new AppError(400, "Unknown action.");
    }
  });
  return memberView(project, whoIs(project, token));
}
