import { reply } from "@/lib/http";
import { openFile } from "@/lib/service";

type Ctx = { params: Promise<{ key: string }> };

export const GET = async (_req: Request, { params }: Ctx) => {
  let file: Awaited<ReturnType<typeof openFile>> | null = null;
  const problem = await reply(async () => { file = await openFile((await params).key); return {}; });
  if (!file) return problem;
  const { name, type, bytes } = file as Awaited<ReturnType<typeof openFile>>;
  // Photos and PDFs open in the browser. Everything else is only ever downloaded.
  const show = type.startsWith("image/") || type === "application/pdf";
  return new Response(bytes, {
    headers: {
      "Content-Type": type.startsWith("text/") ? `${type}; charset=utf-8` : type,
      "Content-Disposition": `${show ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      "Cache-Control": "private, max-age=300",
      ...(type !== "application/pdf" && { "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; img-src 'self'; sandbox" }),
    },
  });
};
