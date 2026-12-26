import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { getStore } from "@netlify/blobs";
import { AppError, today, upgrade } from "./rules.ts";
import type { Project } from "./types.ts";

type Loaded = { project: Project; etag: string };
type Store = {
  load(id: string): Promise<Loaded | null>;
  /** Saves only if nobody else saved since `etag`. Null means the project is new. */
  save(p: Project, etag: string | null): Promise<boolean>;
};

/**
 * Next.js clones every GET response. When a blob doesn't exist, the Blobs library cancels the body and waits,
 * which never finishes on a clone. Handing it an empty body for errors keeps a mistyped link from hanging until the request times out.
 */
const quickFetch: typeof fetch = async (input, init) => {
  const res = await fetch(input, init);
  return res.ok || res.status === 304 ? res : new Response(null, { status: res.status, statusText: res.statusText, headers: res.headers });
};
const blobStore = () => getStore({ name: "projects", consistency: "strong", fetch: quickFetch });

const blobs = (): Store => {
  const store = blobStore();
  return {
    async load(id) {
      const r = await store.getWithMetadata(id, { type: "json" });
      return r?.etag ? { project: r.data as Project, etag: r.etag } : null;
    },
    async save(p, etag) {
      const r = await store.setJSON(p.id, p, etag ? { onlyIfMatch: etag } : { onlyIfNew: true });
      return r.modified;
    },
  };
};

/** Local development only: one JSON file per project, writes queued in this process. */
const files = (dir: string): Store => {
  const g = globalThis as { __writes?: Promise<unknown> };
  const file = (id: string) => path.join(dir, `${id}.json`);
  const load = async (id: string): Promise<Loaded | null> => {
    try {
      const raw = JSON.parse(await readFile(file(id), "utf8")) as { rev: number; project: Project };
      return { project: raw.project, etag: String(raw.rev) };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw e;
    }
  };
  return {
    load,
    save(p, etag) {
      const run = async () => {
        const now = await load(p.id);
        if ((now?.etag ?? null) !== etag) return false;
        await mkdir(dir, { recursive: true });
        const tmp = `${file(p.id)}.tmp`;
        await writeFile(tmp, JSON.stringify({ rev: Number(etag ?? 0) + 1, project: p }));
        await rename(tmp, file(p.id));
        return true;
      };
      const result = (g.__writes ?? Promise.resolve()).then(run, run);
      g.__writes = result;
      return result;
    },
  };
};

const store = (): Store => {
  const dir = process.env.DATA_DIR ?? (process.env.NODE_ENV === "production" ? "" : ".data");
  return dir ? files(path.resolve(/* turbopackIgnore: true */ dir)) : blobs();
};

const ID = /^[A-Za-z0-9_-]{8,24}$/;

export async function loadProject(id: string): Promise<Project> {
  const r = ID.test(id) ? await store().load(id) : null;
  if (!r) throw new AppError(404, "This project doesn't exist. Check the link.");
  return upgrade(r.project);
}

export async function createProject(p: Project) {
  if (!(await store().save(p, null))) throw new AppError(500, "Couldn't create the project. Try again.");
}

/** Reads, applies `change`, and saves. If someone else saved first, it starts over on their version. */
export async function updateProject<T>(id: string, change: (p: Project) => T): Promise<{ project: Project; result: T }> {
  if (!ID.test(id)) throw new AppError(404, "This project doesn't exist. Check the link.");
  for (let attempt = 0; attempt < 12; attempt++) {
    const r = await store().load(id);
    if (!r) throw new AppError(404, "This project doesn't exist. Check the link.");
    const result = change(upgrade(r.project));
    if (await store().save(r.project, r.etag)) return { project: r.project, result };
    await new Promise((ok) => setTimeout(ok, 30 + Math.random() * 60 * (attempt + 1)));
  }
  throw new AppError(503, "Lots of people are saving at once. Try again.");
}

/**
 * Counts one AI call against today's limit for the whole site. The per-project limits don't stop someone making many projects,
 * and every call is paid for by whoever runs the site.
 */
export async function spendToday(limit = Number(process.env.AI_DAILY_LIMIT) || 400) {
  const day = today();
  const full = () => new AppError(429, "The free AI calls for today are used up. Try again tomorrow, or do this step by hand.");
  const dir = process.env.DATA_DIR ?? (process.env.NODE_ENV === "production" ? "" : ".data");
  if (dir) {
    const g = globalThis as { __ai?: { day: string; n: number } };
    if (g.__ai?.day !== day) g.__ai = { day, n: 0 };
    if (g.__ai.n >= limit) throw full();
    g.__ai.n += 1;
    return;
  }
  // Long enough that it can never be opened as a project ID.
  const key = `ai-calls-on-day-${day}`;
  const count = async () => {
    const usage = blobStore();
    for (let attempt = 0; attempt < 6; attempt++) {
      const r = await usage.getWithMetadata(key, { type: "json" });
      const n = Number((r?.data as { n?: number } | undefined)?.n ?? 0);
      if (n >= limit) return "full";
      if ((await usage.setJSON(key, { n: n + 1 }, r?.etag ? { onlyIfMatch: r.etag } : { onlyIfNew: true })).modified) return "ok";
      await new Promise((ok) => setTimeout(ok, 30 + Math.random() * 60 * (attempt + 1)));
    }
    return "busy";
  };
  // A counter that is down must not take every AI step with it. Each project still has its own limits.
  const result = await Promise.race([
    count().catch((e) => `failed: ${e instanceof Error ? e.message.slice(0, 200) : e}`),
    new Promise<string>((ok) => setTimeout(() => ok("too slow"), 2500)),
  ]);
  if (result === "full") throw full();
  if (result !== "ok") console.error("Daily AI counter:", result);
}
