import { reply } from "@/lib/http";
import { AppError, LIMITS } from "@/lib/rules";
import { submitFile } from "@/lib/service";

export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

export const POST = (req: Request, { params }: Ctx) =>
  reply(async () => {
    if (Number(req.headers.get("content-length")) > LIMITS.file + 100_000) throw new AppError(413, "That file is over 4 MB. Make it smaller, or put it in Google Drive and add the link.");
    const form = await req.formData().catch(() => { throw new AppError(400, "The upload didn't arrive in one piece. Try again."); });
    return submitFile((await params).id, req.headers.get("x-member-token"), form);
  });
