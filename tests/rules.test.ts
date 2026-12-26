import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAssignments, readJson, readProfileAnswer, readTasks, redact } from "../lib/ai.ts";
import { accept, answerTask, balance, clampDue, clampStart, contribution, isOverdue, isWebLink, memberView, planChanged, professorView, removeMember, reviewProof, statusOf, submitProof, upgrade } from "../lib/rules.ts";
import { sampleProject } from "../lib/sample.ts";

const ids = { id: "sample-id", join: "j", view: "v", token_hash: "h" };
const NOW = "2026-12-26T08:00:00.000Z";
const open = () => {
  const p = sampleProject(ids);
  p.locked_at = null;
  for (const m of p.members) m.accepted_at = null;
  for (const t of p.tasks) Object.assign(t, { status: "todo", pending: false, quality: null, proof_type: null, proof_value: null, proof_note: null, submitted_at: null, confirmed_by: null, confirmed_at: null });
  return p;
};
const fails = (run: () => unknown, status: number) => assert.throws(run, (e: { status?: number }) => e.status === status);

test("the sample plan is fair and uses real owners", () => {
  const p = sampleProject(ids);
  const b = balance(p.members, p.tasks);
  assert.equal(b.fair, true, JSON.stringify([...b.hours]));
  assert.equal(checkAssignments(p, { assignments: p.tasks.map((t) => ({ task_id: t.id, member_id: t.owner_id, reason: "x" })) }).broken.length, 0);
  for (const t of p.tasks) if (t.confirmed_by) assert.notEqual(t.confirmed_by, t.owner_id);
});

test("balance: exactly 20% off is fine, more is not, and no task counts as uneven", () => {
  const m = [{ id: "a" }, { id: "b" }];
  const t = (owner_id: string, estimated_hours: number) => ({ owner_id, estimated_hours });
  assert.equal(balance(m, [t("a", 6), t("b", 4)]).fair, true);
  assert.deepEqual(balance(m, [t("a", 6.5), t("b", 4)]).off, ["a", "b"]);
  assert.deepEqual(balance(m, [t("a", 3)]).off, ["a", "b"]);
});

test("the plan locks only when everyone accepts the version they saw", () => {
  const p = open();
  fails(() => accept(p, p.members[0], p.plan_version - 1, NOW), 409);
  p.members.slice(0, 3).forEach((m) => accept(p, m, p.plan_version, NOW));
  assert.equal(p.locked_at, null);
  planChanged(p);
  assert.ok(p.members.every((m) => m.accepted_at === null));
  p.members.forEach((m) => accept(p, m, p.plan_version, NOW));
  assert.equal(statusOf(p), "locked");
  fails(() => accept(p, p.members[0], p.plan_version, NOW), 409);
});

test("a plan with an unowned task can't be accepted", () => {
  const p = open();
  p.tasks[0].owner_id = null;
  fails(() => accept(p, p.members[0], p.plan_version, NOW), 409);
});

test("done needs proof from the owner and a check by someone else", () => {
  const p = open();
  const t = p.tasks[0];
  const owner = p.members.find((m) => m.id === t.owner_id)!;
  const other = p.members.find((m) => m.id !== t.owner_id)!;
  const good = { quality: 2 };
  fails(() => submitProof(p, owner, t.id, "", "x", NOW), 409);
  p.locked_at = NOW;
  fails(() => submitProof(p, other, t.id, "", "x", NOW), 403);
  fails(() => submitProof(p, owner, t.id, " ", "  ", NOW), 400);
  fails(() => submitProof(p, owner, t.id, "javascript:alert(1)", "", NOW), 400);
  fails(() => reviewProof(p, other, t.id, good, NOW), 409);
  submitProof(p, owner, t.id, "", "notes", NOW);
  assert.equal(t.proof_type, "text");
  fails(() => reviewProof(p, owner, t.id, good, NOW), 403);
  fails(() => reviewProof(p, other, t.id, { fix: " " }, NOW), 400);
  reviewProof(p, other, t.id, { fix: "The table is missing" }, NOW);
  assert.deepEqual([t.status, t.proof_value, t.review_note], ["todo", null, "The table is missing"]);
  submitProof(p, owner, t.id, "https://example.com/a", "", NOW);
  assert.equal(t.review_note, null);
  for (const quality of [0, 4, "x", undefined]) fails(() => reviewProof(p, other, t.id, { quality }, NOW), 400);
  fails(() => reviewProof(p, other, t.id, { quality: 3 }, NOW), 400); // a bare link can't be strong
  reviewProof(p, other, t.id, good, NOW);
  assert.deepEqual([t.status, t.confirmed_by, t.quality], ["done", other.id, 2]);
  assert.deepEqual(p.events.slice(-4).map((e) => e.type), ["proof", "returned", "proof", "confirmed"]);
});

test("strong proof is a link with an explanation", () => {
  const p = open();
  p.locked_at = NOW;
  const t = p.tasks[0];
  submitProof(p, p.members.find((m) => m.id === t.owner_id)!, t.id, "https://example.com/a", "Topics and sources", NOW);
  reviewProof(p, p.members.find((m) => m.id !== t.owner_id)!, t.id, { quality: 3 }, NOW);
  assert.deepEqual([t.quality, t.proof_note], [3, "Topics and sources"]);
});

test("the leader can remove a silent member before the lock, and nobody else can", () => {
  const p = open();
  const [lead, lan, huy] = p.members;
  const count = p.tasks.filter((t) => t.owner_id === huy.id).length;
  accept(p, lead, p.plan_version, NOW);
  fails(() => removeMember(p, lan, huy.id, NOW), 403);
  fails(() => removeMember(p, lead, lead.id, NOW), 409);
  fails(() => removeMember(p, lead, "ghost", NOW), 404);
  removeMember(p, lead, huy.id, NOW);
  assert.equal(p.members.length, 3);
  assert.equal(p.tasks.filter((t) => t.owner_id === null).length, count);
  assert.equal(statusOf(p), "collecting");
  assert.ok(p.members.every((m) => !m.accepted_at));
  assert.equal(p.events.at(-1)!.title, "Huy");
  p.locked_at = NOW;
  fails(() => removeMember(p, lead, lan.id, NOW), 409);
});

test("a task added after the lock waits for its owner, who can say no", () => {
  const p = open();
  p.locked_at = NOW;
  const t = p.tasks[0];
  const owner = p.members.find((m) => m.id === t.owner_id)!;
  const other = p.members.find((m) => m.id !== t.owner_id)!;
  fails(() => answerTask(p, owner, t.id, true, NOW), 409);
  t.pending = true;
  assert.equal(isOverdue({ ...t, due_date: "2020-01-01" }), false);
  fails(() => submitProof(p, owner, t.id, "", "x", NOW), 409);
  fails(() => answerTask(p, other, t.id, true, NOW), 403);
  answerTask(p, owner, t.id, false, NOW);
  assert.deepEqual([t.owner_id, t.pending], [null, true]);
  t.owner_id = owner.id;
  answerTask(p, owner, t.id, true, NOW);
  assert.equal(t.pending, false);
});

test("contribution counts only confirmed work and adds up to the whole", () => {
  const p = sampleProject(ids);
  const c = contribution(p.members, p.tasks);
  assert.deepEqual(c.map((x) => x.id), p.members.map((m) => m.id));
  assert.ok(Math.abs(c.reduce((a, x) => a + x.share, 0) - 1) < 1e-9);
  assert.equal(c.reduce((a, x) => a + x.checks, 0), p.tasks.filter((t) => t.status === "done").length);
  assert.ok(contribution(p.members, []).every((x) => x.share === 0 && x.quality === null));
});

test("projects saved before this version still open", () => {
  const p = JSON.parse(JSON.stringify(sampleProject(ids)));
  delete p.events;
  delete p.profile_calls;
  for (const t of p.tasks) for (const k of ["parent_id", "pending", "proof_note", "quality", "review_note", "start_date"]) delete t[k];
  upgrade(p);
  assert.ok(p.events.length > 5 && p.profile_calls === 0);
  for (const t of p.tasks) assert.ok(t.start_date <= t.due_date && t.pending === false && t.parent_id === null);
});

test("start dates never fall after the due date", () => {
  assert.equal(clampStart("2027-01-05", "2027-01-03", "2026-12-26"), "2027-01-01");
  assert.equal(clampStart(undefined, "2026-12-26", "2026-12-26"), "2026-12-26");
  assert.equal(clampStart("2020-01-01", "2027-01-03", "2026-12-26"), "2026-12-26");
});

test("contact details are removed before a CV reaches the AI, and its answer is cleaned", () => {
  const out = redact("An, an.nguyen@example.com, +84 912 345 678, 0912.345.678. Python 3.12, 2021 - 2024");
  assert.ok(!/example|912|345/.test(out), out);
  assert.ok(out.includes("Python 3.12") && out.includes("2021 - 2024"));
  assert.deepEqual(readProfileAnswer({ skills: ["Python", "Python", 4, " "], summary: 9 }), { skills: ["Python"], summary: "" });
  assert.deepEqual(readProfileAnswer(null), { skills: [], summary: "" });
});

test("nobody receives other people's answers or any secret they shouldn't", () => {
  const p = sampleProject(ids);
  p.members[1].profile_text = "PRIVATE-ANSWER";
  p.members[1].token_hash = "PRIVATE-HASH";
  p.tasks[0].reason = "PRIVATE-REASON";
  const prof = JSON.stringify(professorView(p));
  for (const s of ["PRIVATE", "join_", "view_", "brief_text", "Wants to practice"]) assert.ok(!prof.includes(s), s);
  const mine = JSON.stringify(memberView(p, p.members[0]));
  assert.ok(!mine.includes("PRIVATE-ANSWER") && !mine.includes("PRIVATE-HASH"));
});

test("AI plans are rejected when IDs are wrong, repeated or missing", () => {
  const p = open();
  const good = p.tasks.map((t) => ({ task_id: t.id, member_id: t.owner_id!, reason: "ok" }));
  assert.deepEqual(checkAssignments(p, { assignments: good }).broken, []);
  assert.ok(checkAssignments(p, { assignments: good.slice(1) }).broken.length);
  assert.ok(checkAssignments(p, { assignments: [...good, good[0]] }).broken.length);
  assert.ok(checkAssignments(p, { assignments: [{ ...good[0], member_id: "ghost" }, ...good.slice(1)] }).broken.length);
  assert.ok(checkAssignments(p, { assignments: good.map((a) => ({ ...a, member_id: "minh" })) }).broken.length);
  for (const junk of [null, {}, { assignments: "x" }, { assignments: [null] }]) assert.ok(checkAssignments(p, junk).broken.length);
  const skewed = good.map((a, i) => ({ ...a, member_id: i < 3 ? ["lan", "huy", "trang"][i] : "minh" }));
  const r = checkAssignments(p, { assignments: skewed });
  assert.equal(r.broken.length, 0);
  assert.ok(r.uneven.length);
});

test("AI tasks are cleaned: dates stay inside the project and hours stay sensible", () => {
  const list = readTasks({ tasks: [{ title: "A", estimated_hours: 900, due_date: "2030-01-01" }, { title: " " }, { title: "B", estimated_hours: "x", due_date: "2020-01-01" }] }, "2027-01-10", "2026-12-26");
  assert.deepEqual(list.map((t) => [t.title, t.estimated_hours, t.due_date]), [["A", 40, "2027-01-10"], ["B", 1, "2026-12-26"]]);
  assert.deepEqual(readTasks("junk", "2027-01-10"), []);
  assert.equal(clampDue("2027-02-31", "2027-03-10"), "2027-03-10");
});

test("only web links count as links", () => {
  assert.ok(isWebLink("https://docs.google.com/document/d/1"));
  for (const bad of ["javascript:alert(1)", "data:text/html,x", "docs.google.com", "https://localhost", ""]) assert.ok(!isWebLink(bad), bad);
});

test("overdue means past due with no proof, and never on the due day itself", () => {
  const t = (status: "todo" | "submitted" | "done", due_date: string) => isOverdue({ status, due_date }, "2026-12-26");
  assert.equal(t("todo", "2026-12-25"), true);
  assert.equal(t("todo", "2026-12-26"), false);
  assert.equal(t("submitted", "2026-12-01"), false);
  assert.equal(t("done", "2026-12-01"), false);
});

test("AI answers wrapped in a code fence are still read", () => {
  assert.deepEqual(readJson('Here you go:\n```json\n{"tasks":[]}\n```'), { tasks: [] });
  assert.throws(() => readJson("sorry, no"));
});
