import { countWords } from "./rules.ts";

const DOC = /^https:\/\/docs\.google\.com\/document\/(?:u\/\d+\/)?d\/([\w-]{20,100})(?:[/?#]|$)/;
export const docId = (link: unknown) => (typeof link === "string" ? (DOC.exec(link.trim())?.[1] ?? null) : null);

/**
 * Reads a Google Doc that anyone with the link can open. Free, with no AI and no sign-in.
 * Returns null for private docs, other links and anything slow, so it never stops someone adding proof.
 */
export async function docText(link: unknown): Promise<string | null> {
  const id = docId(link);
  if (!id) return null;
  try {
    const res = await fetch(`https://docs.google.com/document/d/${id}/export?format=txt`, { signal: AbortSignal.timeout(6000) });
    // A private doc sends us to Google's sign-in page, which is HTML.
    if (!res.ok || !res.headers.get("content-type")?.startsWith("text/plain") || !new URL(res.url).hostname.endsWith(".googleusercontent.com")) return null;
    return (await res.text()).slice(0, 500_000);
  } catch {
    return null;
  }
}

export async function docWords(link: unknown): Promise<number | null> {
  const text = await docText(link);
  return text === null ? null : countWords(text);
}
