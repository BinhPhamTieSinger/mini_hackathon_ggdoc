import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAssignments, readJson, readTasks } from "../lib/ai.ts";
import { accept, balance, clampDue, isOverdue, isWebLink, memberView, planChanged, professorView, reviewProof, statusOf, submitProof } from "../lib/rules.ts";
import { sampleProject } from "../lib/sample.ts";

const ids = { id: "sample-id", join: "j", view: "v", token_hash: "h" };
const NOW = "2026-12-26T08:00:00.000Z";
const open = () => {
  const p = sampleProject(ids);
  p.locked_at = null;
  for (const m of p.members) m.accepted_at = null;
  for (const t of p.tasks) Object.assign(t, { status: "todo", proof_type: null, proof_value: null, submitted_at: null, confirmed_by: null, confirmed_at: null });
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
  fails(() => submitProof(p, owner, t.id, "text", "x", NOW), 409);
  p.locked_at = NOW;
  fails(() => submitProof(p, other, t.id, "text", "x", NOW), 403);
  fails(() => submitProof(p, owner, t.id, "text", "  ", NOW), 400);
  fails(() => submitProof(p, owner, t.id, "link", "javascript:alert(1)", NOW), 400);
  fails(() => reviewProof(p, other, t.id, true, NOW), 409);
  submitProof(p, owner, t.id, "text", "notes", NOW);
  fails(() => reviewProof(p, owner, t.id, true, NOW), 403);
  reviewProof(p, other, t.id, false, NOW);
  assert.equal(t.status, "todo");
  assert.equal(t.proof_value, null);
  submitProof(p, owner, t.id, "link", "https://example.com/a", NOW);
  reviewProof(p, other, t.id, true, NOW);
  assert.equal(t.status, "done");
  assert.equal(t.confirmed_by, other.id);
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
