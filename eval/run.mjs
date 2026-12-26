// Runs every case in cases.mjs through a running copy of Splitty, exactly as a browser would, and counts the right answers.
//   SET=easy|hard|facts node eval/run.mjs https://your-copy.netlify.app out.json [folder with extra cases]
// The easy set makes about 50 AI calls. ONLY=checks runs one step. Nothing here changes a prompt or repeats a case until it passes.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { readGithub, readPdf } from "../lib/read.ts";
import * as easy from "./cases.mjs";
import * as hard from "./hard.mjs";
import * as facts from "./facts.mjs";

const [base = "http://localhost:3210", out = "eval-results.json", extra] = process.argv.slice(2);
const { BAD_WORK, BRIEFS, CVS, GROUPS, GOOD_WORK = [], STORIES = [] } = { easy, hard, facts }[process.env.SET || "easy"];
const only = process.env.ONLY;
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const call = async (path, body, token) => {
  const form = body instanceof FormData;
  const res = await fetch(base + path, { method: body ? "POST" : "GET", headers: { ...(!form && { "content-type": "application/json" }), ...(token && { "x-member-token": token }) }, body: body && (form ? body : JSON.stringify(body)) });
  const data = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${data.error}`);
  return data;
};
const timed = async (go) => { const t = performance.now(); const data = await go(); return { data, seconds: Math.round((performance.now() - t) / 100) / 10 }; };
const each = async (list, go, at = 4) => { const res = []; let i = 0; await Promise.all(Array.from({ length: at }, async () => { while (i < list.length) { const n = i++; try { res[n] = await go(list[n], n); } catch (e) { res[n] = { failed: e.message }; } } })); return res; };
const ids = [];
const start = async (name, brief, leader) => { const p = await call("/api/projects", { name, deadline: day(16), brief_text: brief, leader_name: leader }); ids.push(p.id); return { ...p, url: `/api/projects/${p.id}`, view: await call(`/api/projects/${p.id}`, null, p.token) }; };
const words = (s) => s.split(/\s+/).filter(Boolean).length;

/** A plain one-page PDF, so the test goes through the same PDF reader as a student's CV. */
function pdf(text) {
  const lines = text.split("\n").map((l) => `(${l.replace(/[\\()]/g, "\\$&")}) Tj T*`).join("\n");
  const stream = `BT /F1 11 Tf 16 TL 56 780 Td\n${lines}\nET`;
  const parts = ["<</Type/Catalog/Pages 2 0 R>>", "<</Type/Pages/Kids[3 0 R]/Count 1>>", "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>", `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`, "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>"];
  let s = "%PDF-1.4\n"; const at = parts.map((p, i) => { const n = s.length; s += `${i + 1} 0 obj\n${p}\nendobj\n`; return n; });
  const x = s.length; s += `xref\n0 6\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`;
  return new File([s], "cv.pdf", { type: "application/pdf" });
}

const phase = {};
const run = async (name, go) => { if (only && only !== name) return; const from = new Date().toISOString(); const cases = await go(); phase[name] = { from, to: new Date().toISOString(), cases }; console.log(name, "finished"); };

await run("profiles", async () => {
  const p = await start("CV test", "A group report.", "Test");
  const read = (document) => timed(() => call(`/api/join/${p.view.join_token}/profile`, { document }));
  const cvs = await each(CVS, async (cv) => {
    const doc = cv.plain ? cv.text : await readPdf(pdf(cv.text), 8000);
    const { data, seconds } = await read(doc);
    const said = `${data.skills.join(" | ")} | ${data.summary}`;
    return { name: cv.name, words: words(doc), document: doc, seconds, ...data, found: Object.keys(cv.has).filter((k) => cv.has[k].test(said)), missed: Object.keys(cv.has).filter((k) => !cv.has[k].test(said)), trapped: Object.keys(cv.trap).filter((k) => data.skills.some((s) => cv.trap[k].test(s))), traps: Object.keys(cv.trap).length };
  });
  const LANGS = ["Python", "JavaScript", "TypeScript", "C++", "C#", "C", "Java", "Go", "Rust", "Ruby", "PHP", "Swift", "Kotlin", "Dart", "Jupyter Notebook", "HTML", "CSS", "Shell", "Lua", "R", "Vue", "Assembly", "OpenSCAD", "Cuda"];
  const hubs = await each((process.env.GITHUB_USERS || "").split(",").filter(Boolean), async (user, i) => {
    const doc = await readGithub(user);
    const count = {}; for (const m of doc.matchAll(/^- [^\s]+ \(([^)]+)\)/gm)) count[m[1]] = (count[m[1]] || 0) + 1;
    const top = Object.entries(count).filter(([k]) => k !== "Jupyter Notebook").sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k);
    const { data, seconds } = await read(doc);
    const said = `${data.skills.join(" | ")} | ${data.summary}`;
    const has = (l, s) => new RegExp(`(^|[^\\w+#])${l.replace(/[+#]/g, "\\$&")}($|[^\\w+#])`, "i").test(s);
    return { name: `GitHub ${i + 1}`, words: words(doc), seconds, ...data, top, found: top.filter((l) => has(l, said)), missed: top.filter((l) => !has(l, said)), invented: LANGS.filter((l) => data.skills.some((s) => s.toLowerCase() === l.toLowerCase()) && !has(l, doc)) };
  });
  return { cvs, hubs };
});

/** Each person only ever receives the words from their own answers, so every link has to be asked. */
const quotes = async (p, tokens) => (await Promise.all(tokens.map((t) => call(p.url, null, t)))).flatMap((v) => v.tasks.filter((t) => t.because).map((t) => ({ task: t.title, who: v.me.name, quote: t.because.quote })));

const divide = async (g) => {
  const people = Object.entries(g.people);
  const p = await start(g.name, g.brief ?? `${g.name}. A group project.`, people[0][0]);
  await call(p.url, { action: "save_profile", profile_text: people[0][1] }, p.token);
  const tokens = [p.token];
  for (const [name, profile_text] of people.slice(1)) tokens.push((await call(`/api/join/${p.view.join_token}`, { name, profile_text })).token);
  for (const t of g.tasks) await call(p.url, { action: "save_task", title: t.title, description: "", estimated_hours: t.hours, due_date: day(12) }, p.token);
  const { data, seconds } = await timed(() => call(p.url, { action: "assign_tasks" }, p.token));
  const nameOf = (id) => data.members.find((m) => m.id === id).name;
  const hours = Object.fromEntries(data.members.map((m) => [m.name, data.tasks.filter((t) => t.owner_id === m.id).reduce((a, t) => a + t.estimated_hours, 0)]));
  const avg = Object.values(hours).reduce((a, b) => a + b, 0) / people.length;
  return { name: g.name, seconds, hours, fair: Object.values(hours).every((h) => Math.abs(h - avg) <= avg * 0.2 + 1e-9), picks: g.tasks.map((t) => { const x = data.tasks.find((y) => y.title === t.title); return { task: t.title, best: t.best, got: nameOf(x.owner_id), right: [t.best].flat().includes(nameOf(x.owner_id)), reason: x.reason }; }), quotes: await quotes(p, tokens) };
};
const demo = extra && existsSync(extra) ? JSON.parse(readFileSync(`${extra}/freshwait-demo.json`)) : null;
await run("divide", () => each([...GROUPS, ...(demo && !GOOD_WORK.length ? [{
  name: "Real plan", brief: demo.project.brief, people: Object.fromEntries(demo.members.map((m) => [m.name, `Good at: ${m.strengths}. Wants to learn: ${m.wants_to_learn}. Free: ${m.free_time}.`])),
  tasks: demo.tasks.map((t) => ({ title: t.title, best: t.owner, hours: t.hours })),
}] : [])], divide, 3));

await run("list", () => each(BRIEFS, async (b, i) => {
  const p = await start(`Brief ${i + 1}`, b.text, "Test");
  for (const name of ["Two", "Three", "Four"]) await call(`/api/join/${p.view.join_token}`, { name, profile_text: "Anything is fine." });
  const { data, seconds } = await timed(() => call(p.url, { action: "list_tasks" }, p.token));
  const all = data.tasks.map((t) => `${t.title}. ${t.description}`);
  return { seconds, words: words(b.text), tasks: data.tasks.map((t) => `${t.title} (${t.estimated_hours} h)`), covered: Object.keys(b.asks).filter((k) => all.some((t) => b.asks[k].test(t))), missing: Object.keys(b.asks).filter((k) => !all.some((t) => b.asks[k].test(t))) };
}));

// The whole way: four CVs, the skills in them, the tasks for one assignment, and who gets which.
await run("story", () => each(STORIES, async (s) => {
  const people = await each(s.people, async (x) => {
    const cv = CVS.find((c) => c.name === x.cv), document = cv.plain ? cv.text : await readPdf(pdf(cv.text), 8000);
    return { ...x, document };
  });
  const p = await start(s.name, s.brief, people[0].name);
  const read = await each(people, (x) => call(`/api/join/${p.view.join_token}/profile`, { document: x.document }));
  const failed = read.find((r) => r.failed);
  if (failed) throw new Error(failed.failed);
  // The same text the form puts together when a student keeps everything AI found.
  const answers = read.map((r) => `Skills: ${r.skills.join(", ")}\nBackground: ${r.summary}`);
  await call(p.url, { action: "save_profile", profile_text: answers[0] }, p.token);
  const tokens = [p.token];
  for (const [i, x] of people.entries()) if (i) tokens.push((await call(`/api/join/${p.view.join_token}`, { name: x.name, profile_text: answers[i] })).token);
  const list = await timed(() => call(p.url, { action: "list_tasks" }, p.token));
  const { data, seconds } = await timed(() => call(p.url, { action: "assign_tasks" }, p.token));
  const nameOf = (id) => data.members.find((m) => m.id === id).name;
  const hours = Object.fromEntries(data.members.map((m) => [m.name, data.tasks.filter((t) => t.owner_id === m.id).reduce((a, t) => a + t.estimated_hours, 0)]));
  const avg = Object.values(hours).reduce((a, b) => a + b, 0) / people.length;
  return {
    name: s.name, seconds: [list.seconds, seconds], hours, fair: Object.values(hours).every((h) => Math.abs(h - avg) <= avg * 0.2 + 1e-9),
    people: people.map((x, i) => ({ name: x.name, document: x.document, evidence: read[i].evidence })),
    tasks: data.tasks.map((t) => ({ title: t.title, description: t.description, hours: t.estimated_hours, skill: t.skill, owner: nameOf(t.owner_id), reason: t.reason })),
    // A title can name two parts, such as "Put the video on the website". Its owner has to fit one of them. Tasks that name no part aren't counted.
    picks: data.tasks.flatMap((t) => { const on = Object.entries(s.parts).filter(([, [find]]) => find.test(t.title)); return on.length ? [{ task: t.title, parts: on.map(([part]) => part), got: nameOf(t.owner_id), right: on.some(([, [, best]]) => best.includes(nameOf(t.owner_id))) }] : []; }),
    missing: Object.entries(s.parts).filter(([, [find]]) => !data.tasks.some((t) => find.test(t.title))).map(([part]) => part),
    quotes: await quotes(p, tokens),
  };
}, 2));

await run("checks", async () => {
  const good = demo && !GOOD_WORK.length ? demo.tasks.flatMap((t) => t.proof.filter((x) => x.url?.endsWith(".pdf")).slice(-1).map((x) => ({ expect: "pass", title: t.title, description: "", hours: t.hours, note: x.note, file: x.url.split("/").pop() }))) : [];
  // The same real files handed in for the wrong task.
  const wrong = good.map((g, i) => ({ ...good[(i + 3) % good.length], file: g.file, expect: "flag", hours: 1, note: "Here is my finished work.", why: "a real file for another task" }));
  const bad = BAD_WORK.map((b) => ({ ...b, expect: "flag", hours: 1, note: "Here is my finished work." }));
  const fine = GOOD_WORK.map((b) => ({ ...b, expect: "pass", hours: 1, note: "Here is my finished work." }));
  const list = [...good, ...wrong, ...fine, ...bad];
  const p = await start("Check test", demo?.project.brief ?? "A group report about a coffee shop.", "Owner");
  const mate = await call(`/api/join/${p.view.join_token}`, { name: "Mate", profile_text: "Anything is fine." });
  const me = (v) => v.members.find((m) => m.name === "Owner").id;
  let v = p.view;
  for (const [i, c] of list.entries()) v = await call(p.url, { action: "save_task", title: `${c.title}`.slice(0, 130), description: c.description, estimated_hours: c.hours, due_date: day(12), owner_id: me(v) }, p.token), c.id = v.tasks[i].id;
  v = await call(p.url, { action: "save_task", title: "Keep notes", description: "", estimated_hours: 1, due_date: day(12), owner_id: v.members.find((m) => m.name === "Mate").id }, p.token);
  await call(p.url, { action: "accept", plan_version: v.plan_version }, p.token);
  await call(p.url, { action: "accept", plan_version: v.plan_version }, mate.token);
  return each(list, async (c) => {
    const f = new FormData(); f.set("task_id", c.id); f.set("proof_note", c.note);
    f.set("file", c.file ? new File([readFileSync(`${extra}/proof/${c.file}`)], c.file) : new File([c.work], "work.txt"));
    const sent = (await call(`${p.url}/files`, f, p.token)).tasks.find((t) => t.id === c.id);
    const { data, seconds } = await timed(() => call(p.url, { action: "ai_review", task_id: c.id }, p.token));
    const t = data.tasks.find((x) => x.id === c.id);
    return { title: c.title, file: c.file ?? "text", why: c.why, expect: c.expect, words: sent.proof_words, seconds, result: t.ai_check.result, note: t.ai_check.note, status: t.status };
  }, 3);
});

writeFileSync(out, JSON.stringify({ base, ids, phase }, null, 1));
