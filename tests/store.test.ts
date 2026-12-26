import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { BlobsServer } from "@netlify/blobs/server";
import { sampleProject } from "../lib/sample.ts";
import { createProject, loadProject, updateProject } from "../lib/store.ts";

// The same storage the live site uses, running here, with a connection that can be cut after a save arrives.
const dir = mkdtempSync(path.join(tmpdir(), "splitty-"));
const server = new BlobsServer({ directory: dir, token: "t" });
const real = globalThis.fetch;
let cut = 0;
let queue: Promise<unknown> = Promise.resolve();
before(async () => {
  const { port } = await server.start();
  const url = `http://localhost:${port}`;
  process.env.DATA_DIR = "";
  process.env.NETLIFY_BLOBS_CONTEXT = Buffer.from(JSON.stringify({ edgeURL: url, uncachedEdgeURL: url, siteID: "s", token: "t" })).toString("base64");
  globalThis.fetch = async (input, init) => {
    if (init?.method?.toUpperCase() !== "PUT") return real(input, init);
    // The real storage checks and writes in one step. This local copy doesn't, so its writes go one at a time.
    const sent = queue.then(() => real(input, init));
    queue = sent.catch(() => {});
    const res = await sent;
    if (cut > 0) { cut--; throw new TypeError("fetch failed"); }
    return res;
  };
});
after(async () => {
  globalThis.fetch = real;
  await server.stop();
  rmSync(dir, { recursive: true, force: true });
});
const make = async (id: string) => createProject(sampleProject({ id, sample_token: "s", join_token: "j", view_token: "v" } as never));

test("a save whose answer got lost is not done twice", async () => {
  await make("lostsave1");
  cut = 1;
  await updateProject("lostsave1", (p) => { p.uploads += 1; });
  assert.equal((await loadProject("lostsave1")).uploads, 1);
});

test("people saving at the same moment all count", async () => {
  await make("together1");
  await Promise.all(Array.from({ length: 5 }, () => updateProject("together1", (p) => { p.uploads += 1; })));
  assert.equal((await loadProject("together1")).uploads, 5);
});

test("a wrong address answers at once", async () => {
  await assert.rejects(loadProject("nothere12"), { status: 404 });
  await assert.rejects(loadProject("../../etc"), { status: 404 });
});
