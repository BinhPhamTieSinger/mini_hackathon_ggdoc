import { inflateRawSync } from "node:zlib";
import { AppError, LIMITS, countWords } from "./rules.ts";

/** What can be uploaded. Web pages and SVG are left out, because a browser would run scripts inside them on our own address. */
const TYPES: Record<string, string> = {
  pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", txt: "text/plain", csv: "text/csv",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

/** Excel and Notepad on Windows don't always save as UTF-8, and Vietnamese text is where that shows. */
const decode = (b: Uint8Array): string | null => {
  const utf16 = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : null;
  if (utf16) return new TextDecoder(utf16).decode(b);
  if (b.includes(0)) return null; // a program or a picture, not text
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1258").decode(b);
  }
};

/** Looks at the first bytes, because a name can say anything. */
function looksLike(type: string, b: Uint8Array): boolean {
  const head = String.fromCharCode(...b.subarray(0, 12));
  if (type === TYPES.pdf) return head.startsWith("%PDF-");
  if (type === TYPES.jpg) return head.startsWith("\xff\xd8\xff");
  if (type === TYPES.png) return head.startsWith("\x89PNG\r\n\x1a\n");
  if (type === TYPES.webp) return head.startsWith("RIFF") && head.slice(8) === "WEBP";
  if (type.startsWith("text/")) return decode(b) !== null;
  return head.startsWith("PK\x03\x04");
}

export function checkFile(name: string, bytes: Uint8Array) {
  if (!bytes.length) throw new AppError(400, "That file is empty.");
  if (bytes.length > LIMITS.file) throw new AppError(413, "That file is over 4 MB. Make it smaller, or put it in Google Drive and add the link.");
  // Names come from the student's computer, so drop folders and invisible characters.
  // Counted in whole characters: half an emoji would break the download later.
  const whole = (name.split(/[\\/]/).at(-1) ?? "").replace(/[\p{C}"]/gu, "").trim();
  const clean = [...whole].slice(-120).join("") || "file";
  const type = TYPES[clean.split(".").at(-1)!.toLowerCase()];
  if (!type) throw new AppError(400, "Choose a photo, PDF, Word, PowerPoint, Excel or text file.");
  if (!looksLike(type, bytes)) throw new AppError(400, "That file is damaged, or its name doesn't match what's inside.");
  return { name: clean, type, size: bytes.length };
}

/** A .docx is a zip. This finds the one part that holds the text, and stops at 5 MB so a tiny file can't unpack into a huge one. */
function wordText(b: Uint8Array): string | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  let end = b.length - 22;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
  let at = v.getUint32(end + 16, true);
  for (let n = v.getUint16(end + 10, true); n > 0 && v.getUint32(at, true) === 0x02014b50; n--) {
    const [method, size, nameLen] = [v.getUint16(at + 10, true), v.getUint32(at + 20, true), v.getUint16(at + 28, true)];
    if (new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameLen)) === "word/document.xml") {
      const local = v.getUint32(at + 42, true);
      const from = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
      const raw = b.subarray(from, from + size);
      const xml = new TextDecoder().decode(method ? inflateRawSync(raw, { maxOutputLength: 5_000_000 }) : raw);
      return xml.replace(/<\/w:p>/g, "\n").replace(/<w:(?:tab|br)\b[^>]*>/g, " ").replace(/<[^>]+>/g, "")
        .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
    }
    at += 46 + nameLen + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
  }
  return null;
}

async function pdfText(b: Uint8Array): Promise<string> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  // The reader takes over the bytes it's given, so it gets a copy.
  return (await extractText(await getDocumentProxy(b.slice()), { mergePages: false })).text.join("\n\n");
}

/** The words inside a file, or null for photos, scans, slides, sheets and anything we can't open. Never saved. */
export async function fileText(type: string, bytes: Uint8Array): Promise<string | null> {
  try {
    const text = type === TYPES.pdf
      ? await Promise.race([pdfText(bytes), new Promise<null>((ok) => setTimeout(() => ok(null), 8000))])
      : type === TYPES.docx ? wordText(bytes) : type.startsWith("text/") ? decode(bytes) : null;
    // A scan or a file full of pictures has no words of its own.
    return text && countWords(text.slice(0, 2000)) ? text.slice(0, 500_000) : null;
  } catch {
    return null;
  }
}
