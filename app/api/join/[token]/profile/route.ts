import { readBody, reply } from "@/lib/http";
import { draftProfile } from "@/lib/service";

export const maxDuration = 60;
type Ctx = { params: Promise<{ token: string }> };

export const POST = (req: Request, { params }: Ctx) => reply(async () => draftProfile((await params).token, await readBody(req)));
