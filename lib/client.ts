import { daysBetween, today } from "./rules.ts";
export { daysBetween, hoursText, shortDate } from "./rules.ts";

export async function api<T>(url: string, opts: { token?: string | null; body?: unknown } = {}): Promise<T> {
  let res: Response;
  const form = opts.body instanceof FormData;
  try {
    res = await fetch(url, {
      method: opts.body === undefined ? "GET" : "POST",
      headers: { ...(opts.body !== undefined && !form && { "Content-Type": "application/json" }), ...(opts.token && { "x-member-token": opts.token }) },
      body: opts.body === undefined ? undefined : form ? (opts.body as FormData) : JSON.stringify(opts.body),
    });
  } catch {
    throw Object.assign(new Error("You're offline. Check your connection and try again."), { status: 0 });
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw Object.assign(new Error(data?.error ?? "Something went wrong. Try again."), { status: res.status });
  return data as T;
}

// The old name stays here: changing it would lock out everyone already in a project.
const key = (id: string) => `chia-deu:${id}`;
export const getToken = (id: string) => localStorage.getItem(key(id));
/** Opening your own private link signs this browser in as you. The key sits after #, so it's never sent to a server or saved in its logs. */
export function claimKey(id: string): "taken" | null {
  const found = /^#me=([\w-]{20,60})$/.exec(location.hash)?.[1];
  if (!found) return null;
  // Out of the address bar first, so nobody copies it by accident.
  history.replaceState(null, "", location.pathname);
  const mine = getToken(id);
  // Never replaces someone who is already signed in here. Otherwise a link from a teammate could lock you out.
  if (mine && mine !== found) return "taken";
  setToken(id, found);
  return null;
}
export const setToken = (id: string, token: string) => localStorage.setItem(key(id), token);
export const forgetToken = (id: string) => localStorage.removeItem(key(id));

const parse = (d: string) => new Date(`${d}T00:00:00Z`);
export const longDate = (d: string) => parse(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
export const stamp = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
export const clock = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
export const dayOf = (iso: string) => today(new Date(iso));
export const addDays = (d: string, n: number) => new Date(parse(d).getTime() + n * 86400000).toISOString().slice(0, 10);

export function timeLeft(deadline: string): string {
  const n = daysBetween(today(), deadline);
  if (n < 0) return "Deadline passed";
  return n === 0 ? "Due today" : n === 1 ? "1 day left" : `${n} days left`;
}
export const names = (list: string[]) => (list.length < 2 ? (list[0] ?? "") : `${list.slice(0, -1).join(", ")} and ${list.at(-1)}`);
