import { reply } from "@/lib/http";
import { professor } from "@/lib/service";

type Ctx = { params: Promise<{ token: string }> };

export const GET = (_req: Request, { params }: Ctx) => reply(async () => professor((await params).token));
