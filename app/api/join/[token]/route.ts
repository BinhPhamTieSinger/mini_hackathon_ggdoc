import { readBody, reply } from "@/lib/http";
import { join, joinInfo } from "@/lib/service";

type Ctx = { params: Promise<{ token: string }> };

export const GET = (_req: Request, { params }: Ctx) => reply(async () => joinInfo((await params).token));
export const POST = (req: Request, { params }: Ctx) => reply(async () => join((await params).token, await readBody(req)));
