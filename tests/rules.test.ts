import assert from "node:assert/strict";
import { test } from "node:test";
import { checkAssignments, readJson, readParts, readProfileAnswer, readReview, readTasks, redact } from "../lib/ai.ts";
import { docId } from "../lib/doc.ts";
import { accept, answerOffer, answerTask, applyReview, balance, canReplace, cancelOffer, checkDeadline, deleteProblem, log, offerHours, requireSeen, setDeadline, versionOf, voteLeader, votesNeeded, filesOf, flagsOf, isTardy, replyToFlag, offerTask, reviewProblem, sharesOf, clampDue, clampStart, contribution, isOverdue, isWebLink, memberView, planChanged, professorView, removeMember, reviewProof, splitHours, splitProblem, statusOf, submitProof, thinness, upgrade } from "../lib/rules.ts";
import { checkFile, fileText } from "../lib/files.ts";
import { findQuote, markedLines } from "../lib/evidence.ts";
import { mapLayout, groups } from "../lib/layout.ts";
import { sampleProject } from "../lib/sample.ts";

const ids = { id: "sample-id", join: "j", view: "v", token_hash: "h" };
const NOW = "2026-12-26T08:00:00.000Z";
const open = () => {
  const p = sampleProject(ids);
  p.locked_at = null;
  for (const m of p.members) m.accepted_at = null;
  for (const t of p.tasks) Object.assign(t, { due_date: p.deadline, offer: null, status: "todo", pending: false, quality: null, proof_type: null, proof_value: null, proof_note: null, proof_words: null, checks: [], submitted_at: null, first_proof_at: null, moves: [], ai_check: null, reply: null, confirmed_by: null, confirmed_at: null });
  return p;
};
/** A shared Google Doc with this many words. */
const work = (words = 900) => ({ link: "https://docs.google.com/document/d/x", words });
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
  fails(() => submitProof(p, owner, t.id, work(), NOW), 409);
  p.locked_at = NOW;
  fails(() => submitProof(p, other, t.id, work(), NOW), 403);
  fails(() => submitProof(p, owner, t.id, { link: " ", note: "I wrote the whole thing" }, NOW), 400);
  fails(() => submitProof(p, owner, t.id, { link: "javascript:alert(1)" }, NOW), 400);
  fails(() => reviewProof(p, other, t.id, good, NOW), 409);
  submitProof(p, owner, t.id, work(5), NOW);
  assert.equal(t.proof_type, "link");
  fails(() => reviewProof(p, owner, t.id, good, NOW), 403);
  fails(() => reviewProof(p, other, t.id, { fix: " " }, NOW), 400);
  reviewProof(p, other, t.id, { fix: "The table is missing" }, NOW);
  assert.deepEqual([t.status, t.proof_value, t.review_note], ["todo", null, "The table is missing"]);
  submitProof(p, owner, t.id, work(), NOW);
  assert.equal(t.review_note, null);
  for (const quality of [0, 4, "x", undefined]) fails(() => reviewProof(p, other, t.id, { quality }, NOW), 400);
  fails(() => reviewProof(p, other, t.id, { quality: 3 }, NOW), 400); // strong needs an explanation too
  reviewProof(p, other, t.id, good, NOW);
  assert.deepEqual([t.status, t.confirmed_by, t.quality], ["done", other.id, 2]);
  assert.deepEqual(p.events.slice(-4).map((e) => e.type), ["proof", "returned", "proof", "confirmed"]);
});

test("strong proof is a link with an explanation", () => {
  const p = open();
  p.locked_at = NOW;
  const t = p.tasks[0];
  submitProof(p, p.members.find((m) => m.id === t.owner_id)!, t.id, { link: "https://example.com/a", note: "Topics and sources" }, NOW);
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
  fails(() => submitProof(p, owner, t.id, work(), NOW), 409);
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
  assert.deepEqual(c.map((x) => x.flags.filter((f) => f.kind === "thin").length), [0, 0, 0, 1]);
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
  const python = { name: "Python", quote: "Python 3.12" };
  assert.deepEqual(readProfileAnswer({ skills: [python, python, 4, null, "Python", { name: " ", quote: "An" }], summary: 9 }, out), { skills: ["Python"], evidence: [{ skill: "Python", quote: "Python 3.12" }], summary: "" });
  assert.deepEqual(readProfileAnswer(null, out), { skills: [], evidence: [], summary: "" });
  // A skill without real words behind it never reaches the student.
  assert.deepEqual(readProfileAnswer({ skills: [{ name: "Java", quote: "5 years of Java" }, { name: "C", quote: "" }], summary: "" }, out).skills, []);
});

test("evidence has to be the person's own whole words", () => {
  const cv = "Canva posters\nRan a 120-person\n  survey in C++ and C (2 years)";
  assert.equal(cv.slice(...findQuote(cv, "“ran a 120-person survey”")!), "Ran a 120-person\n  survey");
  assert.equal(cv.slice(...findQuote(cv, "C++")!), "C++");
  assert.equal(findQuote(cv, "C")![0], cv.indexOf("C++")); // whole words only, so never the C of Canva
  for (const no of ["", " . ", "Can", "posters for Canva", "surveys", ".*"]) assert.equal(findQuote(cv, no), null, no);
  assert.equal(findQuote("Viết báo cáo", "viết báo")![0], 0);
  const lines = markedLines(cv, [{ skill: "Surveys", quote: "ran a 120-person survey" }, { skill: "Design", quote: "Canva" }, { skill: "Nope", quote: "Java" }]);
  assert.deepEqual(lines.map((l) => l.map((x) => (x.skills.length ? `[${x.text}]` : x.text)).join("")), ["[Canva] posters", "[Ran a 120-person]", "[  survey] in C++ and C (2 years)"]);
  assert.ok(markedLines(`${"x ".repeat(400)}Excel ${"y ".repeat(400)}`, [{ skill: "Excel", quote: "Excel" }])[0].map((x) => x.text).join("").length < 200);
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
  // The words behind a task come from someone's answers, so only that person gets them, and only while it's their task.
  const [t, lan, huy] = [p.tasks[0], p.members[1], p.members[2]];
  Object.assign(t, { owner_id: lan.id, because: { by: lan.id, quote: "MY-OWN-WORDS" } });
  assert.ok(JSON.stringify(memberView(p, lan)).includes("MY-OWN-WORDS"));
  assert.ok(!JSON.stringify(memberView(p, huy)).includes("MY-OWN-WORDS") && !JSON.stringify(professorView(p)).includes("MY-OWN-WORDS"));
  t.owner_id = huy.id;
  for (const m of [lan, huy]) assert.ok(!JSON.stringify(memberView(p, m)).includes("MY-OWN-WORDS"));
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
  p.members[1].profile_text = "I made charts in Excel";
  const quoted = checkAssignments(p, { assignments: good.map((a) => ({ ...a, quote: "charts in excel" })) }).list;
  assert.ok(quoted.every((a) => (a.member_id === p.members[1].id ? a.quote === "charts in excel" : a.quote === "")));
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
  submitProof(p, huy, t.id, work(14), NOW);
  fails(() => reviewProof(p, lan, t.id, { quality: 3 }, NOW), 400);
  fails(() => reviewProof(p, lan, t.id, { quality: 3, note: "ok" }, NOW), 400);
  fails(() => reviewProof(p, huy, t.id, { quality: 1, note: "I checked it myself" }, NOW), 403);
  reviewProof(p, lan, t.id, { quality: 3, note: "Read the results section" }, NOW);
  assert.equal(t.status, "submitted");
  fails(() => reviewProof(p, lan, t.id, { quality: 3, note: "Read it once more" }, NOW), 409);
  reviewProof(p, trang, t.id, { fix: "Only one paragraph is there" }, NOW);
  assert.deepEqual([t.status, t.checks.length], ["todo", 0]);
  submitProof(p, huy, t.id, work(14), NOW);
  reviewProof(p, lan, t.id, { quality: 3, note: "Read the results section" }, NOW);
  reviewProof(p, minh, t.id, { quality: 3, note: "Opened the report too" }, NOW);
  assert.deepEqual([t.status, t.quality, t.confirmed_by], ["done", 1, "minh"]);
  assert.equal(professorView(p).tasks.find((x) => x.id === t.id)!.checks.length, 2);
});

test("a group of two needs only the other person for thin proof", () => {
  const p = sampleProject(ids);
  p.members = p.members.filter((m) => m.id === "huy" || m.id === "lan");
  const t = p.tasks.find((x) => x.status === "todo" && x.owner_id === "huy")!;
  submitProof(p, p.members.find((m) => m.id === "huy")!, t.id, work(1), NOW);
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
  fails(() => offerTask(p, huy, t.id, { to: "lan", kind: "move", reason: "x" }, NOW), 409); // one request at a time
  answerOffer(p, trang, t.id, false, NOW);
  assert.deepEqual([t.owner_id, t.offer], ["huy", null]);
  fails(() => offerTask(p, lan, t.id, { to: "lan", kind: "move" }, NOW), 403); // nobody can just take it
  fails(() => offerTask(p, huy, t.id, { to: "huy", kind: "move" }, NOW), 400);
  fails(() => offerTask(p, huy, t.id, { to: "nobody", kind: "move" }, NOW), 400);
  fails(() => offerTask(p, huy, t.id, { to: "trang", kind: "move", due_date: "2001-01-01", reason: "Exams" }, NOW), 400);
  offerTask(p, minh, t.id, { to: "trang", kind: "move", due_date: due, reason: "Exams" }, NOW);
  cancelOffer(p, huy, t.id);
  fails(() => answerOffer(p, trang, t.id, true, NOW), 409);
  offerTask(p, huy, t.id, { to: "trang", kind: "move", due_date: due, reason: "Exams" }, NOW);
  assert.equal(hours().get("huy"), before.huy);
  answerOffer(p, trang, t.id, true, NOW);
  assert.deepEqual([t.owner_id, t.due_date], ["trang", due]);
  assert.deepEqual([hours().get("huy"), hours().get("trang")], [before.huy - 1, before.trang + 1]);
  assert.deepEqual(p.events.slice(-2).map((e) => [e.type, e.other]), [["offered", "Trang"], ["moved", "Huy"]]);
  fails(() => offerTask(p, lan, task(p, "Fill in the slides").id, { to: "huy", kind: "move" }, NOW), 400); // the professor sees why
  fails(() => offerTask(p, huy, task(p, "Write the introduction").id, { to: "lan", kind: "move", reason: "x" }, NOW), 409); // only the leader can move handed-in work
});

test("a shared task splits its hours, and nobody on it can confirm it", () => {
  const p = sampleProject(ids);
  const [minh, lan, huy, trang] = p.members;
  const t = task(p, "Fill in the slides");
  assert.deepEqual([sharesOf([t], "lan")[0].estimated_hours, sharesOf([t], "minh")[0].estimated_hours, sharesOf([t], "huy").length], [1, 1, 0]);
  fails(() => offerTask(p, minh, t.id, { to: "trang", kind: "move", reason: "x" }, NOW) ?? offerTask(p, minh, t.id, { to: "huy", kind: "join" }, NOW), 409);
  t.offer = null;
  offerTask(p, lan, t.id, { to: "trang", kind: "join" }, NOW);
  answerOffer(p, trang, t.id, true, NOW);
  assert.deepEqual(t.partner_ids, ["minh", "trang"]);
  fails(() => offerTask(p, lan, t.id, { to: "huy", kind: "join" }, NOW), 409); // then nobody could check it
  fails(() => submitProof(p, huy, t.id, work(), NOW), 403);
  submitProof(p, trang, t.id, work(), NOW);
  for (const m of [lan, minh, trang]) fails(() => reviewProof(p, m, t.id, { quality: 2 }, NOW), 403);
  reviewProof(p, huy, t.id, { quality: 2 }, NOW);
  assert.equal(t.status, "done");
  const total = contribution(p.members, p.tasks).reduce((n, r) => n + r.hours, 0);
  const done = p.tasks.filter((x) => x.status === "done").reduce((n, x) => n + x.estimated_hours, 0);
  assert.ok(Math.abs(total - done) < 1e-9);
});

test("late work still counts, and is judged by the first proof", () => {
  const p = sampleProject(ids);
  const [minh, , huy] = p.members;
  assert.equal(isTardy(task(p, "Find 5 credible sources")), true);
  assert.equal(isTardy(task(p, "Write the introduction")), false);
  assert.deepEqual(flagsOf(task(p, "Find 5 credible sources") as never).map((f) => f.text), ["Handed in 2 days late"]);
  const t = task(p, "Pick one shop to recommend");
  assert.equal(isOverdue(t), true);
  submitProof(p, huy, t.id, work(), new Date().toISOString());
  assert.deepEqual([t.status, isOverdue(t), isTardy(t), p.events.at(-1)!.late], ["submitted", false, true, true]);
  // On time, sent back, then handed in again weeks later: the owner isn't late because the check was slow.
  const cite = task(p, "Check all citations");
  submitProof(p, p.members[3], cite.id, work(), NOW);
  cite.due_date = "2026-12-26";
  reviewProof(p, minh, cite.id, { fix: "Two are missing" }, NOW);
  submitProof(p, p.members[3], cite.id, work(), "2027-01-20T08:00:00.000Z");
  assert.deepEqual([isTardy(cite), cite.first_proof_at], [false, NOW]);
  // Late is decided by the date on campus, not in London.
  assert.equal(isTardy({ due_date: "2026-12-26", first_proof_at: "2026-12-26T16:59:00.000Z" }), false);
  assert.equal(isTardy({ due_date: "2026-12-26", first_proof_at: "2026-12-26T17:00:00.000Z" }), true);
});

test("AI can only check work it can read, once, and never thin proof", () => {
  const p = sampleProject(ids);
  const t = task(p, READABLE);
  assert.equal(reviewProblem(t), null);
  assert.ok(reviewProblem({ ...t, proof_value: "All done." }));
  assert.ok(reviewProblem({ ...t, status: "done" }));
  assert.ok(reviewProblem({ ...t, ai_check: { at: NOW, result: "unsure", note: "" } }));
  assert.equal(reviewProblem({ ...t, ai_check: { at: NOW, result: "failed", note: "" } }), null); // a failed try can be repeated
  assert.ok(reviewProblem(task(p, "Make 3 charts from the results"))); // a link to charts
  const doc = { ...t, proof_type: "link" as const, proof_value: "https://docs.google.com/document/d/x", proof_note: "The text" };
  assert.ok(reviewProblem({ ...doc, proof_words: null }));
  assert.equal(reviewProblem({ ...doc, proof_words: 500 }), null);
});

test("AI's answer is only trusted when it is complete", () => {
  assert.deepEqual(readReview({ verdict: "pass", note: " Six slides. " }), { result: "ok", note: "Six slides." });
  assert.equal(readReview({ verdict: "flag", note: "Slide 6 is missing." }).result, "flag");
  for (const bad of [null, "pass", {}, { verdict: "pass" }, { verdict: "done", note: "x" }, { verdict: "flag", note: "" }, { verdict: "pass", note: 3 }]) assert.equal(readReview(bad).result, "unsure", JSON.stringify(bad));
});

test("AI confirms or flags, never sends back, and a teammate can overrule it", () => {
  const p = sampleProject(ids);
  const [minh, lan, huy] = p.members;
  const t = task(p, READABLE);
  for (const result of ["unsure", "failed", "flag"] as const) {
    applyReview(p, t, { result, note: "Slide 6 is missing." }, NOW);
    assert.deepEqual([t.status, t.ai_check?.result], ["submitted", result]);
  }
  assert.deepEqual(flagsOf(t as never).map((f) => f.kind), ["ai"]);
  assert.ok(!JSON.stringify(professorView(p)).includes("Slide 6 is missing")); // the professor gets the flag, not AI's opinion
  reviewProof(p, huy, t.id, { quality: 2 }, NOW);
  assert.deepEqual([t.status, flagsOf(t as never).map((f) => f.kind)], ["done", ["ai"]]); // a friend's confirmation doesn't remove it
  applyReview(p, t, { result: "ok", note: "x" }, NOW);
  assert.equal(t.confirmed_by, "huy"); // AI answered after a teammate did
  Object.assign(t, { status: "submitted", confirmed_by: null, quality: null });
  applyReview(p, t, { result: "ok", note: "Six slides." }, NOW);
  assert.deepEqual([t.status, t.confirmed_by, t.quality, p.events.at(-1)!.by_name], ["done", "ai", null, "AI"]);
  fails(() => reviewProof(p, lan, t.id, { fix: "x" }, NOW), 403);
  reviewProof(p, minh, t.id, { fix: "Slide 4 is wrong" }, NOW);
  assert.deepEqual([t.status, t.ai_check, t.confirmed_by], ["todo", null, null]);
  fails(() => reviewProof(p, lan, task(p, "Write the introduction").id, { fix: "x" }, NOW), 409); // not another teammate, though
});

test("flagged work can be handed in again, and its hours wait for a new check", () => {
  const p = sampleProject(ids);
  const [, lan, huy] = p.members;
  const t = task(p, "Write the introduction");
  const mine = () => contribution(p.members, p.tasks as never).find((r) => r.id === "huy")!;
  const before = mine();
  assert.deepEqual([before.flagged, before.moved.map((x) => x.to), before.flags.map((f) => f.kind).sort()], [1.5, ["trang"], ["ai", "late", "overdue"]]);
  assert.equal(canReplace(t as never), true);
  fails(() => submitProof(p, lan, t.id, work(), NOW), 403);
  submitProof(p, huy, t.id, work(), NOW);
  assert.deepEqual([t.status, t.ai_check, p.events.at(-1)!.type, mine().hours], ["submitted", null, "replaced", before.hours - 1.5]);
  const good = task(p, "Clean the responses");
  fails(() => submitProof(p, p.members[0], good.id, work(), NOW), 409); // nothing is flagged, so it stays as it was checked
});

test("only someone on the task can reply to a flag, once per task, and the flag stays", () => {
  const p = sampleProject(ids);
  const [, lan, huy] = p.members;
  const t = task(p, "Write the introduction");
  fails(() => replyToFlag(p, lan, t.id, "x", NOW), 403);
  fails(() => replyToFlag(p, huy, t.id, " ", NOW), 400);
  fails(() => replyToFlag(p, huy, t.id, "x".repeat(301), NOW), 400);
  fails(() => replyToFlag(p, p.members[0], task(p, "Clean the responses").id, "x", NOW), 409);
  replyToFlag(p, huy, t.id, "I'll add it tonight.", NOW);
  assert.deepEqual([t.reply?.text, flagsOf(t as never).length, p.events.at(-1)!.type], ["I'll add it tonight.", 1, "replied"]);
});

test("moving work someone only claimed keeps their proof on record and clears it for the new owner", () => {
  const p = sampleProject(ids);
  const [minh, lan, huy] = p.members;
  const t = task(p, "Write the introduction");
  fails(() => offerTask(p, minh, t.id, { to: "lan", kind: "move", reason: "Lan rewrote it" }, NOW), 400); // its date has passed
  offerTask(p, minh, t.id, { to: "lan", kind: "move", reason: "Lan rewrote it", due_date: p.deadline }, NOW);
  fails(() => answerOffer(p, huy, t.id, true, NOW), 403); // Huy's yes isn't needed, but Lan's is
  const agreed = contribution(p.members, p.tasks as never).find((r) => r.id === "huy")!.agreed;
  answerOffer(p, lan, t.id, true, NOW);
  assert.deepEqual([t.owner_id, t.status, t.proof_value, t.first_proof_at, t.reply, t.ai_check], ["lan", "todo", null, null, null, null]);
  assert.deepEqual([t.moves[0].from, t.moves[0].reason, t.moves[0].old_proof?.confirmed, t.moves[0].held], ["huy", "Lan rewrote it", true, 1.5]);
  const after = contribution(p.members, p.tasks as never).find((r) => r.id === "huy")!;
  assert.deepEqual([after.agreed, after.moved.length], [agreed, 2]); // he still agreed to those hours
  fails(() => offerTask(p, minh, t.id, { to: "trang", kind: "move", reason: "x" }, "2030-01-01T00:00:00.000Z"), 409); // after the deadline
  // Adding proof first cancels a request that's still open.
  const shop = task(p, "Pick one shop to recommend");
  submitProof(p, huy, shop.id, work(), NOW);
  assert.equal(shop.offer, null);
});

test("a photo needs a teammate, and clears its label once one has looked", () => {
  const p = sampleProject(ids);
  const [minh, , , trang] = p.members;
  const t = task(p, "Check all citations");
  const file = { key: "sample-id.abc", name: "notes.jpg", type: "image/jpeg", size: 10 };
  submitProof(p, trang, t.id, { file, note: "Page 1 to 3", words: null }, NOW);
  assert.deepEqual([t.proof_type, t.proof_value, t.proof_file?.name, "key" in t.proof_file!], ["file", "sample-id.abc", "notes.jpg", false]);
  assert.deepEqual(flagsOf(t as never).map((f) => f.kind), ["review"]);
  assert.ok(reviewProblem(t));
  assert.deepEqual([...filesOf(p).keys()], ["sample-id.abc"]);
  reviewProof(p, minh, t.id, { quality: 3 }, NOW);
  assert.deepEqual(flagsOf(t as never), []);
  offerTask(p, minh, t.id, { to: "minh", kind: "move", reason: "x" }, NOW);
  assert.deepEqual([t.proof_value, [...filesOf(p).keys()]], [null, ["sample-id.abc"]]); // the old photo stays on record
});

test("uploads are judged by what's inside, not by their name", async () => {
  const b = (x: string) => new Uint8Array(Buffer.from(x, "latin1"));
  assert.deepEqual(checkFile("C:\\Users\\an\\report.pdf", b("%PDF-1.7 x")), { name: "report.pdf", type: "application/pdf", size: 10 });
  assert.equal(checkFile("a.JPG", b("\xff\xd8\xff\xe0")).type, "image/jpeg");
  for (const [name, bytes] of [["a.pdf", "<html>"], ["a.png", "%PDF-"], ["a.html", "<b>"], ["a.svg", "<svg>"], ["a.docx", "hello"], ["a", "x"], ["a.txt", "a\0b"], ["a.exe", "MZ"]]) fails(() => checkFile(name, b(bytes)), 400);
  fails(() => checkFile("a.txt", new Uint8Array(0)), 400);
  fails(() => checkFile("a.txt", new Uint8Array(4_000_001)), 413);
  assert.equal(await fileText("text/plain", new Uint8Array(Buffer.from("Xin chào các bạn"))), "Xin chào các bạn");
  assert.equal(await fileText("image/png", b("x")), null);
  assert.equal(await fileText("application/pdf", b("%PDF-broken")), null);
  assert.equal(await fileText("application/vnd.openxmlformats-officedocument.wordprocessingml.document", b("PK\x03\x04broken")), null);
});

test("projects saved before these features still open", () => {
  const p = JSON.parse(JSON.stringify(sampleProject(ids)));
  delete p.review_calls;
  for (const t of p.tasks) for (const k of ["partner_ids", "offer", "ai_check", "moves", "proof_file", "first_proof_at", "reply"]) delete t[k];
  p.tasks[0].ai_check = { at: NOW, verdict: "pass", summary: "Fine." };
  delete p.uploads;
  const q = upgrade(p);
  assert.deepEqual([q.uploads, q.tasks[0].ai_check, q.tasks[0].first_proof_at === q.tasks[0].submitted_at, q.tasks[1].moves], [0, { at: NOW, result: "ok", note: "Fine." }, true, []]);
  assert.equal(q.review_calls, 0);
  assert.deepEqual([q.tasks[1].partner_ids, q.tasks[1].offer, q.tasks[1].ai_check], [[], null, null]);
});

test("everyone who shares a task is connected to it, in every view", () => {
  const p = sampleProject(ids);
  const t = task(p, "Fill in the slides");
  const wide = mapLayout(p.members, p.tasks as never, 1100);
  assert.equal(wide.edges.filter((e) => e.key === `${t.id}+minh`).length, 1);
  assert.equal(wide.nodes.filter((n) => n.row?.task.id === t.id).length, 1); // one box, two lines
  assert.ok(wide.edges.every((e) => !/NaN|undefined/.test(e.d)));
  // Any two people can share, wherever they sit on the map.
  for (const one of p.members) for (const two of p.members) if (one !== two) {
    const all = p.tasks.map((x) => ({ ...x, owner_id: one.id, partner_ids: [two.id] }));
    const lines = mapLayout(p.members, all as never, 1100).edges.filter((e) => e.look.endsWith("shared"));
    assert.equal(lines.length, all.length);
    assert.ok(lines.every((e) => !/NaN|undefined/.test(e.d)));
  }
  const phone = mapLayout(p.members, p.tasks as never, 360);
  assert.equal(phone.nodes.filter((n) => n.row?.task.id === t.id).length, 2); // no room for lines, so it's listed under both
  assert.equal(new Set(phone.nodes.map((n) => n.key)).size, phone.nodes.length);
  assert.deepEqual(groups(p.members, p.tasks as never, true).filter((g) => g.rows.some((x) => x.task.id === t.id)).map((g) => g.person.id), ["minh", "lan"]);
});

test("nobody can say yes to something that changed while they looked", () => {
  const p = sampleProject(ids);
  const t = task(p, "Check all citations");
  submitProof(p, p.members[3], t.id, { link: "https://example.com/a", note: "All 5" }, NOW);
  const seen = versionOf(t);
  requireSeen(t, seen);
  requireSeen(t, undefined); // pages opened before this rule existed
  submitProof(p, p.members[3], t.id, { link: "https://example.com/b", note: "All 5" }, "2026-12-26T09:00:00.000Z");
  fails(() => requireSeen(t, seen), 409);
});

test("nobody starts out late: not at the lock, not on a new task, not on a handover", () => {
  const p = open();
  const [minh, , huy, trang] = p.members;
  p.tasks[0].due_date = "2026-12-25";
  fails(() => accept(p, minh, p.plan_version, NOW), 409);
  p.locked_at = NOW;
  const late = p.tasks.find((t) => t.owner_id === "huy")!;
  late.due_date = "2020-01-01";
  fails(() => offerTask(p, huy, late.id, { to: "trang", kind: "move", reason: "x" }, NOW), 400);
  late.pending = true;
  fails(() => answerTask(p, huy, late.id, true, NOW), 409);
  late.pending = false;
  offerTask(p, huy, late.id, { to: "trang", kind: "move", reason: "x", due_date: p.deadline }, NOW);
  fails(() => answerOffer(p, trang, late.id, true, "2030-01-01T00:00:00.000Z"), 409); // answered after the deadline
  answerOffer(p, trang, late.id, true, NOW);
  assert.equal(late.owner_id, "trang");
});

test("someone sharing a task can hand over their own part, and nobody's hours grow unasked", () => {
  const p = sampleProject(ids);
  const [minh, lan, huy, trang] = p.members;
  minh.is_leader = false;
  const t = task(p, "Fill in the slides");
  fails(() => offerTask(p, minh, t.id, { to: "lan", kind: "move", reason: "x" }, NOW), 400);
  offerTask(p, minh, t.id, { to: "huy", kind: "move", reason: "Too busy" }, NOW);
  assert.equal(offerHours(t, "huy", "move", t.offer!.from), 1);
  answerOffer(p, huy, t.id, true, NOW);
  assert.deepEqual([t.owner_id, t.partner_ids, t.moves[0].from, t.moves[0].held], ["lan", ["huy"], "minh", 1]);
  t.partner_ids = ["huy", "trang"];
  fails(() => offerTask(p, lan, t.id, { to: "huy", kind: "move", reason: "x" }, NOW), 409); // Trang's part would grow
  assert.ok(trang);
});

test("an overdue task can't be deleted, and work that was handed in can't be split to look new", () => {
  const p = sampleProject(ids);
  assert.match(deleteProblem(p, task(p, "Pick one shop to recommend"))!, /overdue/);
  assert.match(deleteProblem(p, task(p, "Write the results and recommendations"))!, /Pick one shop/); // it would take its subtask with it
  assert.equal(deleteProblem(p, task(p, "Check all citations")), null);
  const t = task(p, "Check all citations");
  submitProof(p, p.members[3], t.id, work(), NOW);
  reviewProof(p, p.members[0], t.id, { fix: "Two are missing" }, NOW);
  assert.ok(splitProblem(p, p.members[3], t));
});

test("an extension moves the deadline later, never earlier once everyone agreed", () => {
  const p = sampleProject(ids);
  const [minh, lan] = p.members;
  const later = `${Number(p.deadline.slice(0, 4)) + 1}${p.deadline.slice(4)}`;
  fails(() => setDeadline(p, lan, later, NOW), 403);
  fails(() => setDeadline(p, minh, p.tasks[18].due_date, NOW), 409);
  fails(() => checkDeadline("9999-01-01"), 400); // would draw three million days
  fails(() => checkDeadline("2020-01-01"), 400);
  setDeadline(p, minh, later, NOW);
  assert.deepEqual([p.deadline, p.events.at(-1)!.type, p.events.at(-1)!.title], [later, "deadline", later]);
});

test("the history can't be flooded to hide something", () => {
  const p = sampleProject(ids);
  const huy = p.members[2];
  const before = p.events.length;
  const [a, b] = ["Write the introduction", "Find 5 credible sources"].map((x) => task(p, x).id);
  for (let i = 0; i < 50; i++) replyToFlag(p, huy, a, `Reply ${i}`, NOW);
  assert.equal(p.events.length, before + 1);
  for (let i = 0; i < 600; i++) replyToFlag(p, huy, i % 2 ? a : b, `Reply ${i}`, NOW);
  assert.ok(p.events.length <= 500);
  assert.equal(p.events.filter((e) => e.type !== "replied" && e.type !== "offered" && e.type !== "edited").length, sampleProject(ids).events.filter((e) => e.type !== "replied" && e.type !== "offered" && e.type !== "edited").length);
  assert.ok(log);
});

test("Vietnamese spreadsheets and odd file names are accepted", async () => {
  const old = new Uint8Array([0x47, 0x69, 0xe1, 0x3b, 0x31]); // "Giá;1" the way Excel on Windows saves it
  assert.equal(checkFile("Giá.csv", old).type, "text/csv");
  assert.equal(await fileText("text/csv", old), "Giá;1");
  assert.equal(await fileText("text/plain", new Uint8Array(Buffer.from("\ufeffXin chào", "utf16le"))), "Xin chào");
  const name = checkFile(`${"😀".repeat(130)}.txt`, new Uint8Array([65])).name;
  assert.doesNotThrow(() => encodeURIComponent(name));
  assert.doesNotThrow(() => encodeURIComponent(checkFile("a\ud83d.txt", new Uint8Array([65])).name));
});

test("the group can vote in a new leader, who has to agree", () => {
  assert.deepEqual([2, 3, 4, 5, 12].map(votesNeeded), [2, 2, 3, 3, 7]); // always more than half
  const p = sampleProject(ids);
  const [minh, lan, huy, trang] = p.members;
  const leads = () => p.members.filter((m) => m.is_leader).map((m) => m.id);
  fails(() => voteLeader(p, huy, "nobody", NOW), 404);
  fails(() => voteLeader(p, huy, "minh", NOW), 409);
  for (const m of [huy, trang, huy, huy]) voteLeader(p, m, "lan", NOW); // voting again doesn't count twice
  assert.deepEqual([leads(), memberView(p, minh).leader_votes.length], [["minh"], 2]);
  voteLeader(p, minh, "lan", NOW);
  assert.deepEqual(leads(), ["minh"]); // enough votes, but Lan hasn't said yes
  voteLeader(p, minh, null, NOW);
  voteLeader(p, lan, "trang", NOW);
  assert.deepEqual(leads(), ["minh"]); // votes for different people don't add up
  voteLeader(p, lan, "lan", NOW);
  assert.deepEqual([leads(), p.leader_votes], [["lan"], {}]);
  const e = p.events.at(-1)!;
  assert.deepEqual([e.type, e.by_name, e.title, e.other], ["leader", "Lan", "Minh", "Lan, Huy, Trang"]);
  assert.equal(professorView(p).events.at(-1)!.type, "leader");
  fails(() => voteLeader(p, trang, "lan", NOW), 409); // a click that came too late
  fails(() => setDeadline(p, minh, "2027-06-01", NOW), 403); // the old leader is a normal member now
  setDeadline(p, lan, "2027-06-01", NOW);
});

test("no vote before the lock, no takeover in a pair, and older projects still open", () => {
  const p = sampleProject(ids);
  const lock = p.locked_at;
  p.locked_at = null;
  fails(() => voteLeader(p, p.members[1], "lan", NOW), 409);
  p.locked_at = lock;
  p.members = p.members.slice(0, 2);
  voteLeader(p, p.members[1], "lan", NOW);
  assert.equal(p.members[1].is_leader, false);
  voteLeader(p, p.members[0], "lan", NOW); // the leader steps down
  assert.equal(p.members[1].is_leader, true);
  delete (p as Partial<typeof p>).leader_votes;
  assert.deepEqual(memberView(upgrade(p), p.members[0]).leader_votes, []);
});
