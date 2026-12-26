import { LIMITS } from "./rules.ts";

/** Runs in the browser, so the file itself never leaves the student's device. Only its text does. */
export async function readPdf(file: File, max: number): Promise<string> {
  if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) throw new Error("Choose a PDF file.");
  if (file.size > 15_000_000) throw new Error("That PDF is over 15 MB. Try a smaller one.");
  const { extractText, getDocumentProxy } = await import("unpdf");
  let text = "";
  try {
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    text = (await extractText(pdf, { mergePages: false })).text.join("\n\n").trim();
  } catch {
    throw new Error("We couldn't open that PDF. It may be damaged or have a password.");
  }
  if (text.length < 20) throw new Error("That PDF has no text we can read. It may be a scan. Paste the text instead.");
  return text.slice(0, max);
}

type Repo = { name: string; description: string | null; language: string | null; topics?: string[]; fork: boolean };

/** Accepts "name", "@name" or any github.com link to a person or repository. */
export function githubName(input: string): string | null {
  const name = input.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//i, "").replace(/^@/, "").split(/[/?#]/)[0];
  return /^[a-z\d](?:[a-z\d-]{0,38})$/i.test(name) ? name : null;
}

/** Reads the public profile straight from GitHub, which allows 60 requests an hour per network. */
export async function readGithub(input: string): Promise<string> {
  const name = githubName(input);
  if (!name) throw new Error("Enter a GitHub username, such as octocat.");
  const get = async (path: string) => {
    const r = await fetch(`https://api.github.com/users/${name}${path}`, { headers: { Accept: "application/vnd.github+json" } }).catch(() => null);
    if (!r) throw new Error("We couldn't reach GitHub. Check your connection and try again.");
    if (r.status === 404) throw new Error(`GitHub has no user called ${name}.`);
    if (!r.ok) throw new Error("GitHub is limiting requests from this network. Try again later, or upload a PDF.");
    return r.json();
  };
  const [user, repos] = (await Promise.all([get(""), get("/repos?sort=pushed&per_page=60")])) as [{ bio: string | null }, Repo[]];
  const own = repos.filter((r) => !r.fork).slice(0, 30);
  if (!own.length && !user.bio) throw new Error("That GitHub profile has no public projects to read.");
  const lines = own.map((r) => `- ${r.name}${r.language ? ` (${r.language})` : ""}${r.description ? `: ${r.description}` : ""}${r.topics?.length ? ` [${r.topics.join(", ")}]` : ""}`);
  return `GitHub profile\n${user.bio ? `Bio: ${user.bio}\n` : ""}Public projects:\n${lines.join("\n")}`.slice(0, LIMITS.document);
}
