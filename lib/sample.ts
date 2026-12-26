import { pastEvents, today } from "./rules.ts";
import type { HistoryEvent, Project, Quality, Task } from "./types.ts";

export const SAMPLE_NAME = "Bubble tea habits on campus";
export const SAMPLE_BRIEF = `Marketing Research, group project (4 students)

Study how students on our campus choose where to buy bubble tea.

You must hand in:
1. A survey of at least 60 students, with the questionnaire in the appendix.
2. A written report of 2,000 to 2,500 words: introduction, method, results with at least 3 charts, and recommendations for one real shop.
3. A 10-minute presentation in class with slides. At least two members must speak.

Use at least 5 credible sources, cited in APA style.`;

const PEOPLE = [
  { id: "minh", name: "Minh", profile: "Good at: data analysis (Excel).\nTime: 4 hours a week, on weekends." },
  { id: "lan", name: "Lan", profile: "Good at: design and slides.\nWants to practice: presenting." },
  { id: "huy", name: "Huy", profile: "Good at: writing.\nPrefers to avoid: presenting." },
  { id: "trang", name: "Trang", profile: "Good at: organizing, research." },
];

const INTRO = "Bubble tea was invented in Taiwan in the 1980s. It usually has tea, milk and tapioca pearls. Many countries sell it now, and there are flavors like taro, matcha and brown sugar. Some shops also sell fruit tea and cheese foam tea. People of all ages enjoy it, especially when the weather is hot.";

/** title, owner, hours, due day, day proof was added, confirmed by, proof, skill, reason. Day 0 is the start. */
type Row = [string, string, number, number, number | null, string | null, string, string, string];
const ROWS: Row[] = [
  ["Plan the survey topics", "trang", 1.5, 2, 1, "minh", "We agreed on four topics: price, distance from class, taste, and ads. Each one gets three questions, and Huy will test the wording first.", "research", "Good at organizing and research."],
  ["Find 5 credible sources", "huy", 2, 4, 6, "trang", "Five sources listed in APA style in our shared notes.", "research", "Reading sources first helps with writing the report."],
  ["Write 12 survey questions", "trang", 2, 4, 4, "huy", "Final questionnaire has 12 questions. Huy and Lan tested it.", "research", "Good at research."],
  ["Build the online survey form", "minh", 1.5, 5, 5, "trang", "Form is live and answers go into one sheet.", "data analysis", "Sets up the data in the format needed later."],
  ["Design the survey poster", "lan", 1.5, 6, 5, "huy", "Poster printed with the QR code.", "design", "Good at design."],
  ["Put up posters in the library and canteen", "lan", 1, 7, 7, "minh", "Six posters up: three in the library by the main stairs, and three in the canteen next to the tills.", "organizing", "Knows the poster and where it reads best."],
  ["Collect the first 30 responses", "trang", 1.5, 9, 8, "lan", "34 responses so far.", "organizing", "Good at organizing people and schedules."],
  ["Write the introduction", "huy", 1.5, 9, 9, "minh", INTRO, "writing", "Good at writing."],
  ["Collect the last 30 responses", "trang", 1.5, 12, 11, "lan", "64 responses in total, after a second round in the canteen at lunch on Thursday and Friday. Answers cover all four years, so the sample is balanced.", "organizing", "Good at organizing people and schedules."],
  ["Write the method section", "trang", 1.5, 14, 14, "minh", "How we picked 61 students, what we asked and how we cleaned the answers.", "writing", ""],
  ["Clean the responses", "minh", 2, 13, 13, "huy", "Removed 3 incomplete answers. 61 remain.", "data analysis", "Comfortable with Excel."],
  ["Write the text for the slides", "lan", 1.5, 14, 14, null, "Slide 1: Why do students pick one bubble tea shop over another? Slide 2: We asked 61 students in one week. Slide 3: Price matters most. 62% won't pay over 45,000 VND. Slide 4: Half never walk more than 10 minutes. Slide 5: Taste decides who comes back. Slide 6: Our advice is a student price before 5 pm.", "design", "Good at slides."],
  ["Make 3 charts from the results", "minh", 3, 15, 15, null, "Three charts: price, distance and taste.", "data analysis", "Comfortable with Excel and free on weekends."],
  ["Pick one shop to recommend", "huy", 1, 14, null, null, "", "research", "Links the sources to the recommendations."],
  ["Fill in the slides", "lan", 2, 20, null, null, "", "design", "Good at slides."],
  ["Write the results and recommendations", "huy", 3, 20, null, null, "", "writing", "Good at writing."],
  ["Check all citations", "trang", 1.5, 22, null, null, "", "organizing", "Good at organizing."],
  ["Present the method and results", "minh", 1.5, 25, null, null, "", "presenting", "Knows the data best after analyzing it."],
  ["Present the recommendations", "lan", 2, 25, null, null, "", "presenting", "Wants to practice presenting."],
];

/** What the short rows above leave out. `start` is the first day of work, `under` makes it a subtask. */
const MORE: Record<string, { start?: number; under?: string; link?: string; quality?: Quality; about?: string; partner?: string }> = {
  "Plan the survey topics": { start: 1, quality: 2 },
  "Find 5 credible sources": { start: 1, quality: 2, about: "Five sources in APA style, with one line on why each one helps.", link: "https://example.com/sources" },
  "Write 12 survey questions": { start: 2, quality: 3, link: "https://example.com/questionnaire" },
  "Build the online survey form": { start: 4, quality: 3, link: "https://example.com/survey" },
  "Design the survey poster": { start: 3, quality: 3, link: "https://example.com/poster" },
  "Put up posters in the library and canteen": { start: 6, under: "Design the survey poster", quality: 2 },
  "Collect the first 30 responses": { start: 6, quality: 1 },
  "Write the introduction": { start: 5, quality: 1, about: "Say what we want to find out on our campus, why it matters, and what each part of the report covers." },
  "Collect the last 30 responses": { start: 9, under: "Collect the first 30 responses", quality: 2 },
  "Write the method section": { start: 13, quality: 3, about: "How we chose students, what we asked and how we cleaned the answers.", link: "https://example.com/report" },
  "Clean the responses": { start: 11, quality: 3, link: "https://example.com/clean-data" },
  "Write the text for the slides": { start: 12, under: "Fill in the slides", about: "The main message of each of the 6 slides, in one or two sentences." },
  "Make 3 charts from the results": { start: 13, link: "https://example.com/charts" },
  "Pick one shop to recommend": { start: 12, about: "Name one real shop near campus and say why it fits our results.", under: "Write the results and recommendations" },
  "Fill in the slides": { start: 15, partner: "minh" },
  "Write the results and recommendations": { start: 15 },
  "Check all citations": { start: 19 },
  "Present the method and results": { start: 22 },
  "Present the recommendations": { start: 22 },
};
const MOVED = "Write the method section";
const STUCK = "Pick one shop to recommend";
const THIN = "Collect the first 30 responses";
const idOf = (title: string) => `t${ROWS.findIndex((r) => r[0] === title) + 1}`;

const START = 16; // the sample project started this many days ago
const LENGTH = 26;

export function sampleProject(ids: { id: string; join: string; view: string; token_hash: string }, now = new Date()): Project {
  const day = (n: number) => new Date(now.getTime() + (n - START) * 86400000);
  const at = (n: number, hour: number) => `${today(day(n))}T${String(hour).padStart(2, "0")}:15:00+07:00`;
  const tasks: Task[] = ROWS.map(([title, owner_id, estimated_hours, due, sent, by, proof, skill, reason], i) => {
    const { start = due, under, link, quality = null, about = "", partner } = MORE[title] ?? {};
    const has = sent !== null;
    return {
      id: `t${i + 1}`, parent_id: under ? idOf(under) : null, title, description: about, skill, estimated_hours,
      start_date: today(day(start)), due_date: today(day(due)), owner_id, partner_ids: partner ? [partner] : [], pending: false, reason,
      // Huy can't get to this one, so he asked Trang. Switch to Trang to answer.
      offer: title === STUCK ? { to: "trang", by: "huy", from: "huy", kind: "move", due_date: today(day(18)), reason: "I have two exams this week." } : null,
      moves: title !== MOVED ? [] : [{
        kind: "move", from: "huy", to: "trang", by: "minh", at: at(13, 12), reason: "The proof was two words and nobody could find a draft.", held: 1.5, old_due_date: today(day(12)),
        old_proof: { type: "text", value: "Method done.", note: null, file: null, submitted_at: at(12, 22), confirmed: false },
      }],
      status: !has ? "todo" : by ? "done" : "submitted",
      proof_type: !has ? null : link ? "link" : "text",
      proof_value: !has ? null : (link ?? proof),
      proof_note: has && link ? proof : null,
      proof_file: null, proof_words: null, first_proof_at: has ? at(sent, 6 + (i % 3)) : null,
      ai_check: title === "Write the introduction" ? { at: at(9, 9), result: "flag", note: "It covers the history of bubble tea, but not our campus, our question or the report." }
        : has && link && !by ? { at: at(sent, 6 + (i % 3)), result: "unread", note: "" } : null,
      reply: title === "Write the introduction" ? { text: "I wanted to start with the history. I can add the part about our campus.", at: at(10, 20) } : null,
      // Four words for 1.5 hours of work: thin, so two teammates had to look and say what they saw.
      checks: title !== THIN ? [] : [
        { by: "minh", at: at(sent!, 8), note: "Opened the answer sheet and counted 34 rows." },
        { by: "lan", at: at(sent!, 11), note: "Checked the dates. All 34 came in this week." },
      ],
      submitted_at: has ? at(sent, 6 + (i % 3)) : null,
      confirmed_by: by,
      confirmed_at: by && has ? at(sent, 9 + (i % 3)) : null,
      quality, review_note: null,
    };
  });
  // Found out halfway through: a task added after everyone agreed, still waiting for its owner.
  tasks.push({
    id: "t20", parent_id: idOf("Present the recommendations"), title: "Print handouts for the class", description: "One page with the 3 charts, 40 copies.", skill: "organizing",
    estimated_hours: 0.5, start_date: today(day(23)), due_date: today(day(24)), owner_id: "trang", partner_ids: [], offer: null, moves: [], ai_check: null, reply: null, proof_file: null, first_proof_at: null, pending: true, reason: "Assigned by the leader.",
    status: "todo", proof_type: null, proof_value: null, proof_note: null, proof_words: null, submitted_at: null, checks: [], confirmed_by: null, confirmed_at: null, quality: null, review_note: null,
  });
  const project: Omit<Project, "events"> = {
    id: ids.id, name: SAMPLE_NAME, brief_text: SAMPLE_BRIEF, deadline: today(day(LENGTH)), created_at: at(0, 9), locked_at: at(1, 10),
    join_secret: ids.join, view_secret: ids.view, plan_version: 1, ai_calls: 0, profile_calls: 0, review_calls: 0, uploads: 0, leader_votes: {}, is_sample: true, tasks,
    members: PEOPLE.map((m, i) => ({ id: m.id, name: m.name, is_leader: i === 0, token_hash: i === 0 ? ids.token_hash : "", profile_text: m.profile, accepted_at: at(1, 10) })),
  };
  const extra: HistoryEvent[] = [
    ...PEOPLE.slice(1).map((m, i): HistoryEvent => ({ at: at(0, 11 + i), type: "joined", by: m.id, by_name: m.name })),
    { at: at(0, 15), type: "listed", by: "minh", by_name: "Minh", count: ROWS.length },
    { at: at(0, 16), type: "divided", by: "minh", by_name: "Minh", count: ROWS.length },
    { at: at(12, 20), type: "proof", by: "minh", by_name: "Minh", task_id: "t11", title: "Clean the responses", owner_id: "minh" },
    { at: at(12, 21), type: "returned", by: "huy", by_name: "Huy", task_id: "t11", title: "Clean the responses", owner_id: "minh" },
    { at: at(12, 22), type: "proof", by: "huy", by_name: "Huy", task_id: idOf(MOVED), title: MOVED, owner_id: "huy" },
    { at: at(13, 10), type: "offered", by: "minh", by_name: "Minh", task_id: idOf(MOVED), title: MOVED, owner_id: "huy", other: "Trang", kind: "move" },
    { at: at(13, 12), type: "moved", by: "trang", by_name: "Trang", task_id: idOf(MOVED), title: MOVED, owner_id: "trang", other: "Huy" },
    { at: at(10, 20), type: "replied", by: "huy", by_name: "Huy", task_id: idOf("Write the introduction"), title: "Write the introduction", owner_id: "huy" },
    { at: at(8, 8), type: "checked", by: "minh", by_name: "Minh", task_id: idOf(THIN), title: THIN, owner_id: "trang" },
    { at: at(15, 21), type: "offered", by: "huy", by_name: "Huy", task_id: idOf(STUCK), title: STUCK, owner_id: "huy", other: "Trang", kind: "move" },
    { at: at(15, 20), type: "added", by: "minh", by_name: "Minh", task_id: "t20", title: "Print handouts for the class", owner_id: "trang" },
  ];
  return { ...project, events: [...pastEvents(project), ...extra].sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) };
}
