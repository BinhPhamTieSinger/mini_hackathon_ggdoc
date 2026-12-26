/** Speeds up, then slows down, for something that is already on screen. */
export const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2);

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

type Spot = { x: number; y: number };

/**
 * Moves an element along an arc instead of a straight line. At the top of the arc it is 1.3 times as big and its shadow is longest,
 * as if it were lifted off the paper. `from` and `to` are offsets in px from where the element sits now.
 */
export function arc(el: Element, from: Spot, to: Spot, { duration = 280, lift, shadow = true, peak = 1.3 }: { duration?: number; lift?: number; shadow?: boolean; peak?: number } = {}): Animation | null {
  if (still()) return null;
  const far = Math.hypot(to.x - from.x, to.y - from.y);
  if (far < 1) return null;
  const up = lift ?? Math.min(140, 24 + far * 0.22);
  const frames = Array.from({ length: 21 }, (_, i): Keyframe => {
    const t = inOut(i / 20), hill = Math.sin(Math.PI * t);
    const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t - up * hill;
    return {
      transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1 + (peak - 1) * hill).toFixed(3)})`,
      ...(shadow && { filter: `drop-shadow(0 ${(2 + 16 * hill).toFixed(1)}px ${(3 + 14 * hill).toFixed(1)}px rgb(26 32 80 / ${(0.1 + 0.16 * hill).toFixed(2)}))` }),
      offset: i / 20,
    };
  });
  return el.animate(frames, { duration, easing: "linear", fill: "none" });
}

/** Sends a copy of a small label from one place on the screen to another, for example when a task changes hands. */
export function fly(label: string, start: DOMRect, end: DOMRect, { person = 0, duration = 280 }: { person?: number; duration?: number } = {}): Promise<void> {
  if (still()) return Promise.resolve();
  const slip = document.createElement("div");
  slip.textContent = label;
  slip.className = "slip";
  slip.dataset.person = String(person);
  slip.setAttribute("aria-hidden", "true");
  document.body.append(slip);
  const w = slip.offsetWidth, h = slip.offsetHeight;
  const at = (r: DOMRect): Spot => ({ x: r.left + r.width / 2 - w / 2, y: r.top + r.height / 2 - h / 2 });
  const move = arc(slip, at(start), at(end), { duration });
  if (!move) { slip.remove(); return Promise.resolve(); }
  return move.finished.then(() => slip.remove(), () => slip.remove());
}
