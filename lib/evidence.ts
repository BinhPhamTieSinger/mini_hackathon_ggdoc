/** A skill, and the exact words it was found in. */
export type Evidence = { skill: string; quote: string };

/**
 * Where `quote` stands in `text`, or null when those words aren't there. Only spaces, capitals and the marks around
 * the quote may differ, and it has to be whole words, so "C" is never found inside "Canva". Plain code, no AI.
 */
export function findQuote(text: string, quote: string): [number, number] | null {
  const words = quote.replace(/^[\s"'“”‘’.,;:•*-]+|[\s"'“”‘’.,;:]+$/g, "").split(/\s+/).filter(Boolean);
  if (!words.length) return null;
  const spot = new RegExp(`(?<![\\p{L}\\p{N}])${words.map((w) => w.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")).join("\\s+")}(?![\\p{L}\\p{N}])`, "iu").exec(text);
  return spot && [spot.index, spot.index + spot[0].length];
}

export type Piece = { text: string; skills: string[] };

/** The lines that hold evidence, cut into plain and marked pieces. Long lines are shortened around the marks. */
export function markedLines(text: string, evidence: Evidence[], around = 70): Piece[][] {
  const spots = evidence.flatMap(({ skill, quote }) => { const at = findQuote(text, quote); return at ? [{ skill, from: at[0], to: at[1] }] : []; });
  const lines: Piece[][] = [];
  let start = 0;
  for (const line of text.split("\n")) {
    const end = start + line.length;
    const here = spots.filter((s) => s.from < end && s.to > start).map((s) => ({ ...s, from: Math.max(s.from, start), to: Math.min(s.to, end) }));
    if (here.length) {
      const cuts = [...new Set([start, end, ...here.flatMap((s) => [s.from, s.to])])].sort((a, b) => a - b);
      const pieces = cuts.slice(1).map((to, i) => ({ text: text.slice(cuts[i], to), skills: here.filter((s) => s.from <= cuts[i] && s.to >= to).map((s) => s.skill) })).filter((x) => x.text);
      lines.push(pieces.map((x, i) => {
        if (x.skills.length || x.text.length <= around * 2) return x;
        const [head, tail] = [x.text.slice(0, around), x.text.slice(-around)];
        return { ...x, text: i === 0 ? `… ${tail}` : i === pieces.length - 1 ? `${head} …` : `${head} … ${tail}` };
      }));
    }
    start = end + 1;
  }
  return lines;
}
