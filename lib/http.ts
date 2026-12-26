import { AppError } from "./rules.ts";

export async function reply(run: () => Promise<unknown>): Promise<Response> {
  const headers = { "Cache-Control": "no-store" };
  try {
    return Response.json(await run(), { headers });
  } catch (e) {
    if (e instanceof AppError) return Response.json({ error: e.message }, { status: e.status, headers });
    console.error(e);
    return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500, headers });
  }
}

export async function readBody(req: Request): Promise<Record<string, unknown>> {
  const raw = await req.text();
  if (raw.length > 100_000) throw new AppError(413, "That's too much text.");
  try {
    const v = JSON.parse(raw);
    if (v && typeof v === "object" && !Array.isArray(v)) return v;
  } catch {}
  throw new AppError(400, "The request wasn't valid.");
}
