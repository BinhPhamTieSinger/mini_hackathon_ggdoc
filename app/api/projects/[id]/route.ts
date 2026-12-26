import { readBody, reply } from "@/lib/http";
import { act, view } from "@/lib/service";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

export const GET = (req: Request, { params }: Ctx) => reply(async () => view((await params).id, req.headers.get("x-member-token")));
export const POST = (req: Request, { params }: Ctx) =>
  reply(async () => act((await params).id, req.headers.get("x-member-token"), await readBody(req)));
