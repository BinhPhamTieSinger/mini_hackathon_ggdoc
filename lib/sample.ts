import { today } from "./rules.ts";
import type { Project, Task } from "./types.ts";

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

/** title, owner, hours, due day, day proof was added, confirmed by, proof, skill, reason. Day 0 is the start. */
type Row = [string, string, number, number, number | null, string | null, string, string, string];
const ROWS: Row[] = [
  ["Plan the survey topics", "trang", 1.5, 2, 1, "minh", "Topics agreed: price, distance, taste, ads.", "research", "Good at organizing and research."],
  ["Find 5 credible sources", "huy", 2, 4, 3, "trang", "Five sources listed in APA style in our shared notes.", "research", "Reading sources first helps with writing the report."],
  ["Write 12 survey questions", "trang", 2, 4, 4, "huy", "Final questionnaire has 12 questions. Huy and Lan tested it.", "research", "Good at research."],
  ["Build the online survey form", "minh", 1.5, 5, 5, "trang", "Form is live and answers go into one sheet.", "data analysis", "Sets up the data in the format needed later."],
  ["Design the survey poster", "lan", 1.5, 6, 5, "huy", "Poster printed with the QR code.", "design", "Good at design."],
  ["Put up posters in the library and canteen", "lan", 1, 7, 7, "minh", "Six posters up: three in the library, three in the canteen.", "organizing", "Knows the poster and where it reads best."],
  ["Collect the first 30 responses", "trang", 1.5, 9, 8, "lan", "34 responses so far.", "organizing", "Good at organizing people and schedules."],
  ["Write the introduction", "huy", 1.5, 9, 9, "minh", "Introduction finished, 410 words.", "writing", "Good at writing."],
  ["Collect the last 30 responses", "trang", 1.5, 12, 11, "lan", "64 responses in total.", "organizing", "Good at organizing people and schedules."],
  ["Write the method section", "huy", 1.5, 12, 11, "trang", "Method finished, 370 words.", "writing", "Good at writing."],
  ["Clean the responses", "minh", 2, 13, 13, "huy", "Removed 3 incomplete answers. 61 remain.", "data analysis", "Comfortable with Excel."],
  ["Design the slide template", "lan", 1.5, 14, 14, null, "Template ready with title, chart and quote slides.", "design", "Good at slides."],
  ["Make 3 charts from the results", "minh", 3, 15, 15, null, "Three charts: price, distance and taste.", "data analysis", "Comfortable with Excel and free on weekends."],
  ["Pick one shop to recommend", "huy", 1, 14, null, null, "", "research", "Links the sources to the recommendations."],
  ["Fill in the slides", "lan", 2, 20, null, null, "", "design", "Good at slides."],
  ["Write the results and recommendations", "huy", 3, 20, null, null, "", "writing", "Good at writing."],
  ["Check all citations", "trang", 1.5, 22, null, null, "", "organizing", "Good at organizing."],
  ["Present the method and results", "minh", 1.5, 25, null, null, "", "presenting", "Knows the data best after analyzing it."],
  ["Present the recommendations", "lan", 2, 25, null, null, "", "presenting", "Wants to practice presenting."],
];

const START = 16; // the sample project started this many days ago
const LENGTH = 26;

export function sampleProject(ids: { id: string; join: string; view: string; token_hash: string }, now = new Date()): Project {
  const day = (n: number) => new Date(now.getTime() + (n - START) * 86400000);
  const at = (n: number, hour: number) => `${today(day(n))}T${String(hour).padStart(2, "0")}:15:00+07:00`;
  const tasks: Task[] = ROWS.map(([title, owner_id, estimated_hours, due, sent, by, proof, skill, reason], i) => ({
    id: `t${i + 1}`, title, description: "", skill, estimated_hours, due_date: today(day(due)), owner_id, reason,
    status: sent === null ? "todo" : by ? "done" : "submitted",
    proof_type: sent === null ? null : "text",
    proof_value: sent === null ? null : proof,
    submitted_at: sent === null ? null : at(sent, 6 + (i % 3)),
    confirmed_by: by,
    confirmed_at: by && sent !== null ? at(sent, 9 + (i % 3)) : null,
  }));
  return {
    id: ids.id, name: SAMPLE_NAME, brief_text: SAMPLE_BRIEF, deadline: today(day(LENGTH)), created_at: at(0, 9), locked_at: at(1, 10),
    join_secret: ids.join, view_secret: ids.view, plan_version: 1, ai_calls: 0, is_sample: true, tasks,
    members: PEOPLE.map((m, i) => ({ id: m.id, name: m.name, is_leader: i === 0, token_hash: i === 0 ? ids.token_hash : "", profile_text: m.profile, accepted_at: at(1, 10) })),
  };
}
