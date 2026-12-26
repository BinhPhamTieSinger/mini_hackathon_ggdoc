const COLORS = 7;

/** A person's marker color, 1 to 7, in the order people joined. After seven people the colors start again, which is why the name always stands next to it. 0 means nobody. */
export function colorIn(members: { id: string }[]): (id: string | null | undefined) => number {
  const at = new Map(members.map((m, i) => [m.id, (i % COLORS) + 1]));
  return (id) => at.get(id ?? "") ?? 0;
}

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** Small numbers read better as words in a sentence: "all four of you". */
export const word = (n: number) => WORDS[n] ?? String(n);
export const Word = (n: number) => { const w = word(n); return w[0].toUpperCase() + w.slice(1); };
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
