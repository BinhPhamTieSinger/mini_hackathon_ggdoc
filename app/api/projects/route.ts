import { readBody, reply } from "@/lib/http";
import { create } from "@/lib/service";

export const POST = (req: Request) => reply(async () => create(await readBody(req)));
