import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { type Profile, assignTasks, listTasks, readProfile, reviewWork, splitTask } from "./ai.ts";
import { docText, docWords } from "./doc.ts";
import { checkFile, fileText } from "./files.ts";
import {
  AppError, BY_LEADER, LIMITS, accept, answerOffer, answerTask, applyReview, canReplace, cancelOffer, carryMoves, clampHours, clampStart, countWords, filesOf, findTask, isDate, isOn, log, maxPartners, memberView,
  offerTask, planChanged, professorView,
  checkDeadline, deleteProblem, requireSeen, setDeadline, removeMember, replyToFlag, requireLeader, requireUnlocked, reviewProblem, reviewProof, splitProblem, submitProof, today, voteLeader,
} from "./rules.ts";
import { sampleProject } from "./sample.ts";
import { createProject, dropFiles, loadFile, loadProject, saveFile, spendToday, updateProject } from "./store.ts";
import type { Member, MemberView, Project, Task } from "./types.ts";

type Body = Record<string, unknown>;

const secret = (bytes = 24) => randomBytes(bytes).toString("base64url");
const newId = () => randomBytes(9).toString("base64url");
const hash = (v: string) => createHash("sha256").update(v).digest("hex");
const same = (a: string, b: string) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));

function text(v: unknown, label: string, max: number, required = true): string {
  // Invisible characters and ones that flip the reading direction can make one name look like another.
  const s = typeof v === "string" ? v.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").trim() : "";
  if (required && !s.replace(/[\p{C}\s]/gu, "")) throw new AppError(400, `${label} is required.`);
  if (s.length > max) throw new AppError(400, `${label} is too long. The limit is ${max} characters.`);
  return s;
}

/** History says "Confirmed by AI", so no person can have that name. */
function personName(v: unknown): string {
  const name = text(v, "Your name", LIMITS.name).replace(/\s+/g, " ");
  // Ai and Ái are real names, so only the capital letters are taken.
  if (/^A\W*I\W*$/.test(name)) throw new AppError(400, 'Choose another name. "AI" is used for automatic checks.');
  return name;
}

function newMember(name: string, is_leader: boolean, profile_text = ""): { member: Member; token: string } {
  const token = secret();
  return { token, member: { id: newId(), name, is_leader, token_hash: hash(token), profile_text, accepted_at: null } };
}

function whoIs(p: Project, token: string | null): Member {
  const [key, as] = (token ?? "").split("~");
  const m = key && p.members.find((x) => x.token_hash && same(x.token_hash, hash(key)));
  if (!m) throw new AppError(401, "This browser hasn't joined the project.");
  if (!as) return m;
  // Only the made-up people in a sample project can be tried on. In a real one, everyone is only themselves.
  const other = p.is_sample && p.members.find((x) => x.id === as);
  if (!other) throw new AppError(401, "You can only switch people in a sample project.");
  return other;
}

function splitToken(token: string): [string, string] {
  const [id = "", key = ""] = token.split(".");
  return [id, key];
}

export async function create(body: Body) {
  const deadline = body.deadline;
  checkDeadline(deadline);
  const { member, token } = newMember(personName(body.leader_name), true);
  const p: Project = {
    id: newId(), name: text(body.name, "Project name", LIMITS.project), brief_text: text(body.brief_text, "The assignment brief", LIMITS.brief),
    deadline, created_at: new Date().toISOString(), locked_at: null, join_secret: secret(), view_secret: secret(),
    plan_version: 0, ai_calls: 0, profile_calls: 0, review_calls: 0, uploads: 0, leader_votes: {}, is_sample: false, members: [member], tasks: [], events: [],
  };
  log(p, "created", member, p.created_at);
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
  const { member, token } = newMember(personName(body.name), false, text(body.profile_text, "Your answers", LIMITS.profile));
  await updateProject(id, (p) => {
    if (!same(p.join_secret, key)) throw new AppError(404, "This join link doesn't work. Ask your leader for a new one.");
    if (p.locked_at) throw new AppError(409, "This plan is already locked, so nobody else can join.");
    if (p.members.length >= LIMITS.members) throw new AppError(409, `A group can have up to ${LIMITS.members} members.`);
    const key2 = (s: string) => s.normalize("NFC").toLowerCase();
    if (p.members.some((m) => key2(m.name) === key2(member.name))) throw new AppError(409, "That name is taken. Add an initial so your group can tell you apart.");
    p.members.push(member);
    planChanged(p);
    log(p, "joined", member, new Date().toISOString());
  });
  return { id, token };
}

/** Turns a CV, report or GitHub profile into a draft the student can fix. The text itself is never saved. */
export async function draftProfile(joinToken: string, body: Body): Promise<Profile> {
  const [id, key] = splitToken(joinToken);
  const document = text(body.document, "The document", LIMITS.document);
  await updateProject(id, (p) => {
    if (!same(p.join_secret, key)) throw new AppError(404, "This join link doesn't work. Ask your leader for a new one.");
    requireUnlocked(p);
    if (p.profile_calls >= LIMITS.profileCalls) throw new AppError(429, "This project has used all its file reads. Answer the questions below instead.");
    p.profile_calls += 1;
  });
  await spendToday();
  return readProfile(document);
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

const blank = () => ({
  parent_id: null, partner_ids: [], offer: null, moves: [], pending: false, status: "todo" as const, proof_type: null, proof_value: null, proof_file: null, proof_note: null, proof_words: null,
  submitted_at: null, first_proof_at: null, checks: [], ai_check: null, reply: null, confirmed_by: null, confirmed_at: null, quality: null, review_note: null,
});

/** Counts the call before making it, so a shared link can't be used to run up the AI bill. */
function spendAICall(p: Project) {
  if (p.ai_calls >= LIMITS.aiCalls) throw new AppError(429, "This project has used all its AI attempts. You can still edit the plan by hand.");
  p.ai_calls += 1;
}

async function runAI(id: string, token: string | null, kind: "list_tasks" | "assign_tasks") {
  const { project: before } = await updateProject(id, (p) => {
    requireLeader(whoIs(p, token));
    requireUnlocked(p);
    if (kind === "assign_tasks" && p.tasks.length < p.members.length) throw new AppError(409, "Add at least one task per member first.");
    spendAICall(p);
  });
  await spendToday();
  const drafts = kind === "list_tasks" ? await listTasks(before) : null;
  const assignments = kind === "assign_tasks" ? await assignTasks(before) : null;
  return updateProject(id, (p) => {
    requireUnlocked(p);
    if (p.plan_version !== before.plan_version) throw new AppError(409, "The plan or group changed while AI was working. Try again.");
    if (drafts) {
      const ids = new Map<string, string>(); // main task title to ID
      const made = drafts.map(({ part_of, ...d }) => {
        const id = newId();
        if (!part_of && !ids.has(d.title)) ids.set(d.title, id);
        return { part_of, task: { ...blank(), ...d, id, owner_id: null, reason: "" } as Task };
      });
      p.tasks = made.map(({ part_of, task }) => ({ ...task, parent_id: ids.get(part_of) ?? null }));
    }
    for (const a of assignments ?? []) Object.assign(findTask(p, a.task_id), { owner_id: a.member_id, partner_ids: [], reason: a.reason, because: a.quote ? { by: a.member_id, quote: a.quote } : undefined });
    planChanged(p);
    log(p, drafts ? "listed" : "divided", whoIs(p, token), new Date().toISOString(), { count: p.tasks.length });
  });
}

/** AI breaks one task into steps for the same person. Its total hours stay the same, so nobody has to agree again after the lock. */
async function runSplit(id: string, token: string | null, taskId: string) {
  const check = (p: Project) => {
    const t = findTask(p, taskId);
    const problem = splitProblem(p, whoIs(p, token), t);
    if (problem) throw new AppError(409, problem);
    if (p.tasks.length + 4 > LIMITS.tasks) throw new AppError(409, `A project can have up to ${LIMITS.tasks} tasks.`);
    return t;
  };
  const { project: before } = await updateProject(id, (p) => {
    check(p);
    spendAICall(p);
  });
  await spendToday();
  const old = findTask(before, taskId);
  const parts = await splitTask(before, old);
  return updateProject(id, (p) => {
    const t = check(p);
    const same = (["title", "estimated_hours", "start_date", "due_date", "owner_id"] as const).every((k) => t[k] === old[k]);
    if (!same) throw new AppError(409, "This task changed while AI was working. Try again.");
    const subtasks = parts.map((x): Task => ({ ...blank(), ...x, id: newId(), parent_id: t.parent_id ?? t.id, skill: t.skill, owner_id: t.owner_id, partner_ids: [...t.partner_ids], reason: t.reason }));
    // Tasks go two levels deep, so the steps of a subtask take its place next to its siblings.
    p.tasks.splice(p.tasks.indexOf(t) + (t.parent_id ? 0 : 1), t.parent_id ? 1 : 0, ...subtasks);
    if (!t.parent_id) {
      const before = { estimated_hours: t.estimated_hours };
      t.estimated_hours = 0.5;
      carryMoves(before, t);
    } else {
      subtasks[0].moves = t.moves;
      carryMoves(t, subtasks[0]);
    }
    if (!p.locked_at) planChanged(p);
    log(p, "split", whoIs(p, token), new Date().toISOString(), { task_id: t.id, title: t.title, owner_id: t.owner_id, count: subtasks.length });
  });
}

/** The text of a proof, read again each time and never saved. */
async function workText(t: Task): Promise<string | null> {
  if (t.proof_type === "text") return t.proof_value;
  if (t.proof_type === "link") return docText(t.proof_value);
  const bytes = t.proof_file && (await loadFile(t.proof_value!));
  return bytes ? fileText(t.proof_file!.type, bytes) : null;
}

/**
 * AI compares the work with the task. It runs after the proof is safely saved, so whatever goes wrong here,
 * the student has handed in their work and a teammate can still check it.
 */
async function runReview(id: string, token: string | null, taskId: string) {
  const started = Date.now();
  const before = await loadProject(id);
  whoIs(before, token);
  const seen = findTask(before, taskId);
  const problem = reviewProblem(seen);
  if (problem) throw new AppError(409, problem);
  const check = await (async (): Promise<Parameters<typeof applyReview>[2]> => {
    try {
      const work = await workText(seen);
      if (!work?.trim()) return { result: "unread", note: "" };
      await updateProject(id, (p) => {
        if (p.review_calls >= LIMITS.reviewCalls) throw new AppError(429, "This project has used all its AI checks.");
        p.review_calls += 1;
      });
      await spendToday();
      // The host stops everything at 30 seconds. Opening a slow file leaves AI less time, never too little to save the answer.
      return await reviewWork(before, seen, work, Math.max(1000, Math.min(20_000, started + 25_000 - Date.now())));
    } catch (e) {
      console.error("AI check skipped:", e instanceof Error ? e.message.slice(0, 200) : e);
      return { result: "failed", note: "" };
    }
  })();
  return updateProject(id, (p) => {
    const t = p.tasks.find((x) => x.id === taskId);
    // Only counts if this is still the proof AI read, and only the first answer does. Asking twice at once can't pick the nicer one.
    if (t && t.submitted_at === seen.submitted_at && (!t.ai_check || t.ai_check.result === "failed")) applyReview(p, t, check, new Date().toISOString());
  });
}

/** One request saves the file and hands in the proof, so a file can't be left behind without a task. */
export async function submitFile(id: string, token: string | null, form: FormData): Promise<MemberView> {
  const [upload, note, taskId] = [form.get("file"), form.get("proof_note"), String(form.get("task_id"))];
  if (!(upload instanceof File)) throw new AppError(400, "Choose a file.");
  const bytes = new Uint8Array(await upload.arrayBuffer());
  const file = { key: `${id}.${secret(18)}`, ...checkFile(upload.name, bytes) };
  const add = (p: Project, words: number | null) => {
    if (p.uploads >= LIMITS.uploads) throw new AppError(429, "This project has used all its uploads. Add a link instead.");
    submitProof(p, whoIs(p, token), taskId, { note, file, words }, new Date().toISOString());
    p.uploads += 1;
  };
  // A trial run on a copy, so someone who isn't allowed to never gets a file stored.
  add(await loadProject(id), null);
  const work = await fileText(file.type, bytes);
  await saveFile(file.key, bytes);
  let old: string[] = [];
  const { project } = await updateProject(id, (p) => {
    old = [...filesOf(p).keys()];
    add(p, work === null ? null : countWords(work));
  }).catch(async (e) => {
    // A save can go through even when its answer gets lost. Only delete the file when we're sure nothing points to it.
    const used = await loadProject(id).then((p) => filesOf(p).has(file.key), () => true);
    if (!used) await dropFiles([file.key]);
    throw e;
  });
  await dropFiles(old.filter((k) => !filesOf(project).has(k)));
  return memberView(project, whoIs(project, token));
}

/** The key is a long random secret, like every other link here. It stops working once the project no longer uses the file. */
export async function openFile(key: string) {
  const file = filesOf(await loadProject(key.split(".")[0])).get(key);
  const bytes = file && (await loadFile(key));
  if (!file || !bytes) throw new AppError(404, "This file isn't part of the project any more.");
  return { ...file, bytes: bytes as Uint8Array<ArrayBuffer> };
}

/**
 * Before the lock the leader can change anything, and everyone accepts again.
 * After it, what people agreed to can't be edited: the leader can add tasks, which wait for their owner to agree, and delete tasks nobody has handed in.
 */
function saveTask(p: Project, me: Member, body: Body, now: string) {
  const old = body.task_id ? findTask(p, String(body.task_id)) : null;
  const locked = !!p.locked_at;
  if (locked && old && !old.pending) throw new AppError(409, "Everyone agreed to this task, so it can't be changed. Add a new task or subtask instead.");
  const owner = body.owner_id ? p.members.find((m) => m.id === body.owner_id) : null;
  if (body.owner_id && !owner) throw new AppError(400, "That person isn't in the group.");
  if (!isDate(body.due_date)) throw new AppError(400, "Choose a due date.");
  if (body.due_date < today(new Date(p.created_at))) throw new AppError(400, "The due date is before the project started.");
  if (body.due_date > p.deadline) throw new AppError(400, "The due date is after the project deadline.");
  if (locked && !owner) throw new AppError(400, "Choose who this task is for.");
  if (locked && body.due_date < today()) throw new AppError(400, "That due date has already passed.");
  if (isDate(body.start_date) && body.start_date > body.due_date) throw new AppError(400, "The start date is after the due date.");
  const parent = body.parent_id ? findTask(p, String(body.parent_id)) : null;
  if (parent && (parent.parent_id || parent.id === old?.id)) throw new AppError(400, "A subtask can only belong to a main task.");
  if (parent && old && p.tasks.some((t) => t.parent_id === old.id)) throw new AppError(400, "This task has subtasks, so it can't become one.");
  if (!(Number(body.estimated_hours) > 0)) throw new AppError(400, "Enter the estimated hours.");
  // After the lock, sharing goes through a request, so the other person can say no.
  const wanted = !locked && owner && Array.isArray(body.partner_ids) ? body.partner_ids : (old?.partner_ids ?? []);
  const partner_ids = [...new Set(wanted.filter((x): x is string => p.members.some((m) => m.id === x) && x !== owner?.id))];
  if (partner_ids.length > maxPartners(p.members.length)) throw new AppError(400, "Someone has to stay off this task so they can check it.");
  const fields = {
    partner_ids: owner ? partner_ids : [],
    title: text(body.title, "The task name", LIMITS.title), description: text(body.description, "The description", LIMITS.text, false),
    estimated_hours: clampHours(body.estimated_hours), start_date: clampStart(body.start_date, body.due_date, today(new Date(p.created_at))), due_date: body.due_date,
    owner_id: owner?.id ?? null, parent_id: parent?.id ?? null, pending: locked && owner?.id !== me.id,
  };
  let task = old;
  if (task) {
    if (task.owner_id !== fields.owner_id) task.reason = owner ? BY_LEADER : "";
    Object.assign(task, fields);
  } else {
    if (p.tasks.length >= LIMITS.tasks) throw new AppError(409, `A project can have up to ${LIMITS.tasks} tasks.`);
    task = { ...blank(), ...fields, id: newId(), skill: "", reason: owner ? BY_LEADER : "" };
    p.tasks.push(task);
  }
  if (!locked) {
    planChanged(p);
    log(p, "edited", me, now);
  } else if (!old) log(p, "added", me, now, { task_id: task.id, title: task.title, owner_id: task.owner_id });
}

function deleteTask(p: Project, me: Member, taskId: string, now: string) {
  const t = findTask(p, taskId);
  const problem = deleteProblem(p, t);
  if (problem) throw new AppError(409, problem);
  const gone = p.tasks.filter((x) => x.id === t.id || x.parent_id === t.id);
  p.tasks = p.tasks.filter((x) => !gone.includes(x));
  if (p.locked_at) return log(p, "deleted", me, now, { task_id: t.id, title: t.title, owner_id: t.owner_id, count: gone.length - 1 });
  planChanged(p);
  log(p, "edited", me, now);
}

export async function act(id: string, token: string | null, body: Body): Promise<MemberView> {
  const action = body.action;
  if (action === "list_tasks" || action === "assign_tasks") {
    const { project } = await runAI(id, token, action);
    return memberView(project, whoIs(project, token));
  }
  if (action === "split_task") {
    const { project } = await runSplit(id, token, String(body.task_id));
    return memberView(project, whoIs(project, token));
  }
  if (action === "ai_review") {
    const { project } = await runReview(id, token, String(body.task_id));
    return memberView(project, whoIs(project, token));
  }
  let words: number | null = null;
  if (action === "submit_proof") {
    // Only the owner of an open task can make us open a link.
    const p = await loadProject(id);
    const [me, t] = [whoIs(p, token), findTask(p, String(body.task_id))];
    if (isOn(t, me.id) && (t.status === "todo" || canReplace(t))) words = await docWords(body.proof_link);
  }
  let files: string[] = [];
  const { project } = await updateProject(id, (p) => {
    files = [...filesOf(p).keys()];
    const me = whoIs(p, token);
    const now = new Date().toISOString();
    if (["agree_task", "accept_offer", "confirm", "return"].includes(String(action))) requireSeen(findTask(p, String(body.task_id)), body.seen);
    switch (action) {
      case "set_deadline":
        return setDeadline(p, me, body.deadline, now);
      case "vote_leader":
        return voteLeader(p, me, body.member_id, now);
      case "save_profile":
        requireUnlocked(p);
        me.profile_text = text(body.profile_text, "Your answers", LIMITS.profile);
        return;
      case "save_task":
        requireLeader(me);
        return saveTask(p, me, body, now);
      case "delete_task":
        requireLeader(me);
        return deleteTask(p, me, String(body.task_id), now);
      case "remove_member":
        return removeMember(p, me, String(body.member_id), now);
      case "agree_task":
        return answerTask(p, me, String(body.task_id), true, now);
      case "decline_task":
        return answerTask(p, me, String(body.task_id), false, now);
      case "offer_task":
        return offerTask(p, me, String(body.task_id), { to: body.to, kind: body.kind, due_date: body.due_date, reason: body.reason }, now);
      case "accept_offer":
        return answerOffer(p, me, String(body.task_id), true, now);
      case "refuse_offer":
        return answerOffer(p, me, String(body.task_id), false, now);
      case "cancel_offer":
        return cancelOffer(p, me, String(body.task_id));
      case "accept":
        return accept(p, me, Number(body.plan_version), now);
      case "submit_proof":
        return submitProof(p, me, String(body.task_id), { link: body.proof_link, note: body.proof_note, words }, now);
      case "reply_flag":
        return replyToFlag(p, me, String(body.task_id), body.text, now);
      case "confirm":
        return reviewProof(p, me, String(body.task_id), { quality: body.quality, note: body.note }, now);
      case "return":
        return reviewProof(p, me, String(body.task_id), { fix: body.note }, now);
      default:
        throw new AppError(400, "Unknown action.");
    }
  });
  await dropFiles(files.filter((k) => !filesOf(project).has(k)));
  return memberView(project, whoIs(project, token));
}
