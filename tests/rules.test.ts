import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAssignments, readJson, readParts, readProfileAnswer, readReview, readTasks, redact } from "../lib/ai.ts";
import { docId } from "../lib/doc.ts";
import { accept, answerOffer, answerTask, applyReview, balance, cancelOffer, isTardy, offerTask, reviewProblem, sharesOf, clampDue, clampStart, contribution, isOverdue, isWebLink, memberView, planChanged, professorView, removeMember, reviewProof, splitHours, splitProblem, statusOf, submitProof, thinness, upgrade } from "../lib/rules.ts";
import { sampleProject } from "../lib/sample.ts";

const ids = { id: "sample-id", join: "j", view: "v", token_hash: "h" };
const NOW = "2026-12-26T08:00:00.000Z";
const open = () => {
  const p = sampleProject(ids);
  p.locked_at = null;
  for (const m of p.members) m.accepted_at = null;
  for (const t of p.tasks) Object.assign(t, { status: "todo", pending: false, quality: null, proof_type: null, proof_value: null, proof_note: null, proof_words: null, checks: [], submitted_at: null, confirmed_by: null, confirmed_at: null });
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
  submitProof(p, owner, t.id, "", "word ".repeat(40), NOW);
  assert.equal(t.review_note, null);
  for (const quality of [0, 4, "x", undefined]) fails(() => reviewProof(p, other, t.id, { quality }, NOW), 400);
  fails(() => reviewProof(p, other, t.id, { quality: 3 }, NOW), 400); // strong needs a link too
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
  // The one thin proof was checked by two people, every other task by one.
  assert.equal(c.reduce((a, x) => a + x.checks, 0), p.tasks.filter((t) => t.status === "done").length + 1);
  assert.deepEqual(c.map((x) => x.thin), [0, 0, 0, 1]);
  assert.ok(contribution(p.members, []).every((x) => x.share === 0 && x.quality === null));
});

test("projects saved before this version still open", () => {
  const p = JSON.parse(JSON.stringify(sampleProject(ids)));
  delete p.events;
  delete p.profile_calls;
  for (const t of p.tasks) for (const k of ["parent_id", "pending", "proof_note", "quality", "review_note", "start_date", "proof_words", "checks"]) delete t[k];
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
  assert.equal(redact("An Nguyen\n12 Example Street, District 1\nPython").replace(/\s+/g, " "), "An Nguyen Python");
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

const TWO_SENTENCES = "I wrote the whole results section last night. It covers price, distance and taste.";
const proof = (estimated_hours: number, link: string | null, note: string | null, proof_words: number | null = null) =>
  thinness({ estimated_hours, proof_type: link ? "link" : "text", proof_value: link ?? note, proof_note: link ? note : null, proof_words });

test("two sentences for four hours of work is thin, and so is a nearly empty doc", () => {
  assert.deepEqual(proof(4, null, TWO_SENTENCES), { kind: "text", have: 14, need: 60 });
  assert.equal(proof(0.5, null, TWO_SENTENCES), null);
  assert.equal(proof(4, null, "word ".repeat(60)), null);
  assert.equal(proof(4, "https://example.com", null)?.kind, "link");
  assert.equal(proof(4, "https://example.com", "Charts are on page 2"), null);
  assert.deepEqual(proof(4, "https://docs.google.com/x", "All done", 20), { kind: "doc", have: 22, need: 200 });
  assert.equal(proof(4, "https://docs.google.com/x", null, 900), null);
  assert.equal(proof(1, null, "Tôi đã viết xong phần kết quả, gồm giá, khoảng cách, vị và quảng cáo."), null);
});

test("one friend can't wave thin proof through", () => {
  const p = sampleProject(ids);
  const t = p.tasks.find((x) => x.status === "todo" && x.owner_id === "huy" && x.estimated_hours === 3)!;
  const [minh, lan, huy, trang] = p.members;
  submitProof(p, huy, t.id, "", TWO_SENTENCES, NOW);
  fails(() => reviewProof(p, lan, t.id, { quality: 3 }, NOW), 400);
  fails(() => reviewProof(p, lan, t.id, { quality: 3, note: "ok" }, NOW), 400);
  fails(() => reviewProof(p, huy, t.id, { quality: 1, note: "I checked it myself" }, NOW), 403);
  reviewProof(p, lan, t.id, { quality: 3, note: "Read the results section" }, NOW);
  assert.equal(t.status, "submitted");
  fails(() => reviewProof(p, lan, t.id, { quality: 3, note: "Read it once more" }, NOW), 409);
  reviewProof(p, trang, t.id, { fix: "Only one paragraph is there" }, NOW);
  assert.deepEqual([t.status, t.checks.length], ["todo", 0]);
  submitProof(p, huy, t.id, "", TWO_SENTENCES, NOW);
  reviewProof(p, lan, t.id, { quality: 3, note: "Read the results section" }, NOW);
  reviewProof(p, minh, t.id, { quality: 3, note: "Opened the report too" }, NOW);
  assert.deepEqual([t.status, t.quality, t.confirmed_by], ["done", 1, "minh"]);
  assert.equal(professorView(p).tasks.find((x) => x.id === t.id)!.checks.length, 2);
});

test("a group of two needs only the other person for thin proof", () => {
  const p = sampleProject(ids);
  p.members = p.members.filter((m) => m.id === "huy" || m.id === "lan");
  const t = p.tasks.find((x) => x.status === "todo" && x.owner_id === "huy")!;
  submitProof(p, p.members.find((m) => m.id === "huy")!, t.id, "", "Done", NOW);
  reviewProof(p, p.members.find((m) => m.id === "lan")!, t.id, { quality: 2, note: "Looked at the slides" }, NOW);
  assert.deepEqual([t.status, t.quality], ["done", 1]);
});

test("splitting a task never changes its total hours", () => {
  for (const total of [1.5, 2, 3.5, 4, 40]) for (const w of [[1, 1], [9, 1, 1], [0, -3, 2, 5], [40, 40, 40, 40]]) {
    const h = splitHours(total, w);
    assert.equal(h.reduce((a, b) => a + b, 0) + 0.5, total, `${total} ${w} ${h}`);
    assert.ok(h.every((x) => x >= 0.5 && Number.isInteger(x * 2)));
  }
  const p = sampleProject(ids);
  const t = p.tasks.find((x) => x.title === "Write the results and recommendations")!;
  const parts = readParts({ tasks: [{ title: "A", estimated_hours: 9, due_date: "2099-01-01" }, { title: "B", estimated_hours: 1, due_date: "2000-01-01" }, { title: "" }] }, t);
  assert.equal(parts.length, 2);
  assert.ok(parts.every((x) => x.due_date <= t.due_date && x.start_date <= x.due_date));
  assert.deepEqual(readParts("junk", t), []);
});

test("only the right person can split, and only an open main task of a useful size", () => {
  const p = sampleProject(ids);
  const [minh, , huy, trang] = p.members;
  const free = p.tasks.find((x) => x.title === "Check all citations")!;
  assert.equal(splitProblem(p, trang, free), null);
  assert.equal(splitProblem(p, minh, free), null); // so can the leader: the owner and total hours stay the same
  assert.ok(splitProblem(p, huy, free));
  assert.ok(splitProblem(p, huy, p.tasks.find((x) => x.title === "Write the results and recommendations")!)); // already has a subtask
  assert.ok(splitProblem(p, trang, p.tasks.find((x) => x.id === "t20")!)); // not agreed yet
  p.locked_at = null;
  assert.equal(splitProblem(p, minh, free), null);
  assert.ok(splitProblem(p, trang, free));
});

test("AI subtasks attach only to a real main task", () => {
  const list = readTasks({ tasks: [{ title: "Report" }, { title: "Intro", part_of: "Report" }, { title: "Deep", part_of: "Intro" }, { title: "Lost", part_of: "Nothing" }, { title: "Self", part_of: "Self" }] }, "2027-01-10", "2026-12-26");
  assert.deepEqual(list.map((t) => t.part_of), ["", "Report", "", "", ""]);
});

test("only Google Docs links are ever opened by the server", () => {
  const id = "195j9eDD3ccgjQRttHhJPymLJUCOUjs-jmwTrekvdjFE";
  assert.equal(docId(`https://docs.google.com/document/d/${id}/edit?tab=t.0`), id);
  assert.equal(docId(`https://docs.google.com/document/u/1/d/${id}`), id);
  for (const bad of [`http://169.254.169.254/document/d/${id}`, `https://docs.google.com.evil.com/document/d/${id}/`, `https://docs.google.com@evil.com/document/d/${id}/`, `https://docs.google.com/spreadsheets/d/${id}/`, "", null]) assert.equal(docId(bad), null, String(bad));
});

test("a subtask can be split again, and its steps add up to its own hours", () => {
  const p = sampleProject(ids);
  const sub = p.tasks.find((x) => x.title === "Pick one shop to recommend")!;
  assert.ok(splitProblem(p, p.members[0], sub)); // Trang was asked to take it over
  sub.offer = null;
  assert.equal(splitProblem(p, p.members[0], sub), null);
  const parts = readParts({ tasks: [{ title: "A", estimated_hours: 1 }, { title: "B", estimated_hours: 1 }] }, sub);
  assert.equal(parts.reduce((n, x) => n + x.estimated_hours, 0), sub.estimated_hours);
});

const READABLE = "Write the text for the slides";
const task = (p: ReturnType<typeof sampleProject>, title: string) => p.tasks.find((t) => t.title === title)!;

test("handing a task over moves its hours, but only when the other person says yes", () => {
  const p = sampleProject(ids);
  const [minh, lan, huy, trang] = p.members;
  const t = task(p, "Pick one shop to recommend");
  const due = t.offer!.due_date!;
  const hours = () => balance(p.members, p.tasks).hours;
  const before = { huy: hours().get("huy")!, trang: hours().get("trang")! };
  fails(() => answerOffer(p, lan, t.id, true, NOW), 403);
  fails(() => offerTask(p, huy, t.id, { to: "lan", kind: "move" }, NOW), 409); // one request at a time
  answerOffer(p, trang, t.id, false, NOW);
  assert.deepEqual([t.owner_id, t.offer], ["huy", null]);
  fails(() => offerTask(p, lan, t.id, { to: "lan", kind: "move" }, NOW), 403); // nobody can just take it
  fails(() => offerTask(p, huy, t.id, { to: "huy", kind: "move" }, NOW), 400);
  fails(() => offerTask(p, huy, t.id, { to: "nobody", kind: "move" }, NOW), 400);
  fails(() => offerTask(p, huy, t.id, { to: "trang", kind: "move", due_date: "2001-01-01" }, NOW), 400);
  offerTask(p, minh, t.id, { to: "trang", kind: "move", due_date: due }, NOW);
  cancelOffer(p, huy, t.id);
  fails(() => answerOffer(p, trang, t.id, true, NOW), 409);
  offerTask(p, huy, t.id, { to: "trang", kind: "move", due_date: due }, NOW);
  assert.equal(hours().get("huy"), before.huy);
  answerOffer(p, trang, t.id, true, NOW);
  assert.deepEqual([t.owner_id, t.due_date], ["trang", due]);
  assert.deepEqual([hours().get("huy"), hours().get("trang")], [before.huy - 1, before.trang + 1]);
  assert.deepEqual(p.events.slice(-2).map((e) => [e.type, e.other]), [["offered", "Trang"], ["moved", "Huy"]]);
  fails(() => offerTask(p, minh, task(p, "Write the introduction").id, { to: "lan", kind: "move" }, NOW), 409); // finished work never changes hands
});

test("a shared task splits its hours, and nobody on it can confirm it", () => {
  const p = sampleProject(ids);
  const [minh, lan, huy, trang] = p.members;
  const t = task(p, "Fill in the slides");
  assert.deepEqual([sharesOf([t], "lan")[0].estimated_hours, sharesOf([t], "minh")[0].estimated_hours, sharesOf([t], "huy").length], [1, 1, 0]);
  fails(() => offerTask(p, minh, t.id, { to: "trang", kind: "move" }, NOW) ?? offerTask(p, minh, t.id, { to: "huy", kind: "join" }, NOW), 409);
  t.offer = null;
  offerTask(p, lan, t.id, { to: "trang", kind: "join" }, NOW);
  answerOffer(p, trang, t.id, true, NOW);
  assert.deepEqual(t.partner_ids, ["minh", "trang"]);
  fails(() => offerTask(p, lan, t.id, { to: "huy", kind: "join" }, NOW), 409); // then nobody could check it
  fails(() => submitProof(p, huy, t.id, "", "word ".repeat(40), NOW), 403);
  submitProof(p, trang, t.id, "", "word ".repeat(40), NOW);
  for (const m of [lan, minh, trang]) fails(() => reviewProof(p, m, t.id, { quality: 2 }, NOW), 403);
  reviewProof(p, huy, t.id, { quality: 2 }, NOW);
  assert.equal(t.status, "done");
  const total = contribution(p.members, p.tasks).reduce((n, r) => n + r.hours, 0);
  const done = p.tasks.filter((x) => x.status === "done").reduce((n, x) => n + x.estimated_hours, 0);
  assert.ok(Math.abs(total - done) < 1e-9);
});

test("late work still counts, and says it was late", () => {
  const p = sampleProject(ids);
  assert.equal(isTardy(task(p, "Write the method section")), true);
  assert.equal(isTardy(task(p, "Write the introduction")), false);
  assert.equal(contribution(p.members, p.tasks).find((r) => r.id === "huy")!.late, 1);
  const t = task(p, "Pick one shop to recommend");
  assert.equal(isOverdue(t), true);
  submitProof(p, p.members[2], t.id, "", "word ".repeat(40), new Date().toISOString());
  assert.deepEqual([t.status, isOverdue(t), isTardy(t), p.events.at(-1)!.late], ["submitted", false, true, true]);
  // Late is decided by the date on campus, not in London.
  assert.equal(isTardy({ due_date: "2026-12-26", submitted_at: "2026-12-26T16:59:00.000Z" }), false);
  assert.equal(isTardy({ due_date: "2026-12-26", submitted_at: "2026-12-26T17:00:00.000Z" }), true);
});

test("AI can only check work it can read, once, and never thin proof", () => {
  const p = sampleProject(ids);
  const t = task(p, READABLE);
  assert.equal(reviewProblem(t), null);
  assert.ok(reviewProblem({ ...t, proof_value: "All done." }));
  assert.ok(reviewProblem({ ...t, status: "done" }));
  assert.ok(reviewProblem({ ...t, ai_check: { at: NOW, verdict: "unsure", summary: "" } }));
  assert.ok(reviewProblem(task(p, "Make 3 charts from the results"))); // a link to charts
  const doc = { ...t, proof_type: "link" as const, proof_value: "https://docs.google.com/document/d/x", proof_note: "The text" };
  assert.ok(reviewProblem({ ...doc, proof_words: null }));
  assert.equal(reviewProblem({ ...doc, proof_words: 500 }), null);
});

test("AI's answer is only trusted when it is complete", () => {
  const note = { proof_type: "text" as const, proof_note: null };
  assert.equal(readReview({ verdict: "pass", quality: 3, summary: "Six slides.", fixes: [] }, note).quality, 2); // strong needs a link and a note
  assert.equal(readReview({ verdict: "pass", quality: 3, summary: "Six slides.", fixes: [] }, { proof_type: "link", proof_note: "Text" }).quality, 3);
  for (const bad of [null, "pass", {}, { verdict: "done" }, { verdict: "pass", quality: 9 }, { verdict: "pass", quality: 2, summary: "" }, { verdict: "pass", quality: "x", summary: "ok" }, { verdict: "fix", quality: 1, summary: "x", fixes: [] }])
    assert.equal(readReview(bad, note).verdict, "unsure", JSON.stringify(bad));
});

test("AI finishes a task, sends it back, or leaves it to a teammate, who can overrule it", () => {
  const p = sampleProject(ids);
  const [minh, lan] = p.members;
  const t = task(p, READABLE);
  const review = { quality: 2 as const, summary: "Six slides, one message each.", fixes: [] };
  applyReview(p, t, { ...review, verdict: "unsure" }, NOW);
  assert.deepEqual([t.status, t.ai_check?.verdict], ["submitted", "unsure"]);
  t.ai_check = null;
  applyReview(p, t, { ...review, verdict: "pass" }, NOW);
  assert.deepEqual([t.status, t.confirmed_by, t.quality, p.events.at(-1)!.by_name], ["done", "ai", 2, "AI"]);
  assert.equal(contribution(p.members, p.tasks).reduce((n, r) => n + r.checks, 0), contribution(p.members, sampleProject(ids).tasks).reduce((n, r) => n + r.checks, 0)); // nobody gets credit for AI's check
  fails(() => reviewProof(p, lan, t.id, { fix: "x" }, NOW), 403);
  fails(() => reviewProof(p, minh, t.id, { quality: 2 }, NOW), 409);
  reviewProof(p, minh, t.id, { fix: "Slide 4 is wrong" }, NOW);
  assert.deepEqual([t.status, t.ai_check, t.confirmed_by, t.quality], ["todo", null, null, null]);
  fails(() => reviewProof(p, lan, task(p, "Write the introduction").id, { fix: "x" }, NOW), 409); // not another teammate, though
  submitProof(p, lan, t.id, "", "word ".repeat(40), NOW);
  applyReview(p, t, { ...review, verdict: "fix", fixes: ["Slide 6 is missing."] }, NOW);
  assert.deepEqual([t.status, t.review_note], ["todo", "AI found: Slide 6 is missing."]);
  const seen = JSON.stringify(professorView(p));
  for (const hidden of ["Slide 6 is missing", "\"offer\""]) assert.ok(!seen.includes(hidden), hidden);
});

test("projects saved before these features still open", () => {
  const p = JSON.parse(JSON.stringify(sampleProject(ids)));
  delete p.review_calls;
  for (const t of p.tasks) for (const k of ["partner_ids", "offer", "ai_check"]) delete t[k];
  const q = upgrade(p);
  assert.equal(q.review_calls, 0);
  assert.deepEqual([q.tasks[0].partner_ids, q.tasks[0].offer, q.tasks[0].ai_check], [[], null, null]);
});
