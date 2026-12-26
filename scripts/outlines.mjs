// Writes app/sketch.css: the hand-drawn outlines, rules and marker strokes the controls use.
// Run it again after changing a line color:  node scripts/outlines.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { ink, line, smooth } from "../lib/sketch.ts";

const root = new URL("../", import.meta.url);
const marks = JSON.parse(readFileSync(new URL("scripts/marker.json", root), "utf8"));

const themes = {
  light: { ink: "#252F8A", pencil: "#505A8C", field: "#7780A6", pale: "#A6AFD0", blue: "#2F5FF0", red: "#D7342A", onInk: "#FFFFFF" },
  dark: { ink: "#F3F7FA", pencil: "#C7D6E1", field: "#9FB6C6", pale: "#7391A8", blue: "#8FD0FF", red: "#FF9484", onInk: "#0F2F4F" },
};

const url = (w, h, body) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${w}' height='${h}' preserveAspectRatio='none' viewBox='0 0 ${w} ${h}'>${body}</svg>`).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%3A/g, ":").replace(/%2F/g, "/").replace(/%2C/g, ",").replace(/%3B/g, ";")}")`;
const fill = (color, d, extra = "") => `<path fill='${color}' d='${d}'${extra}/>`;
const tidy = (d) => d.replace(/ ?([MCLZ]) ?/g, "$1").replace(/ -/g, "-");

// A box of 200 by 100 with room for the ends to run past the corners. The corners are 18 px slices, the sides stretch.
const X = 8, Y = 8, W = 184, H = 84;
const frame = (color, weight, seed, over, wobble = 0.6) => {
  const s = [[X, Y, X + W, Y], [X + W, Y, X + W, Y + H], [X + W, Y + H, X, Y + H], [X, Y + H, X, Y]];
  return url(200, 100, fill(color, tidy(s.map((a, i) => ink(...a, { seed: seed + i, weight, over, wobble })).join(""))));
};
// Pencil: the line is gone over twice, a hair apart.
const pencil = (color, weight, seed, over) => {
  const s = [[X, Y, X + W, Y], [X + W, Y, X + W, Y + H], [X + W, Y + H, X, Y + H], [X, Y + H, X, Y]];
  const once = (k, w) => tidy(s.map((a, i) => ink(...a, { seed: seed + i + k, weight: w, over, wobble: 0.7 })).join(""));
  return url(200, 100, fill(color, once(0, weight)) + fill(color, once(40, weight * 0.7), " opacity='.55'"));
};
const rule = (color, weight, seed) => url(400, 5, fill(color, tidy(ink(2, 2.5, 398, 2.5, { seed, weight, over: 0, wobble: 0.6 }))));
// Two strokes under the open tab.
const tab = (color) => url(100, 8, fill(color, tidy(ink(1, 2.2, 99, 2.2, { seed: 4, weight: 2, over: 0, wobble: 0.5 }) + ink(6, 5.8, 96, 5.4, { seed: 9, weight: 1.3, over: 0, wobble: 0.5 }))));
const wave = (color) => url(32, 8, `<path fill='none' stroke='${color}' stroke-width='1.5' stroke-linecap='round' d='${tidy(smooth([[-4, 6], [4, 2], [12, 6], [20, 2], [28, 6], [36, 2]]))}'/>`);
const tick = (color) => url(20, 20, `<path fill='none' stroke='${color}' stroke-width='2.2' stroke-linecap='round' stroke-linejoin='round' d='M4 10.6 C5.6 12 7 13.6 8.2 15.4 C10.4 10.8 13 7.4 16.4 4.4'/>`);
const chevron = (color) => url(20, 20, `<path fill='none' stroke='${color}' stroke-width='1.8' stroke-linecap='round' stroke-linejoin='round' d='M4.6 7.4 C6.6 9 8.4 10.8 10 12.8 C11.6 10.8 13.4 9 15.4 7.4'/>`);
const slash = (color) => url(10, 14, `<path fill='none' stroke='${color}' stroke-width='1.9' stroke-linecap='round' d='${tidy(line(1.4, 12.4, 8.6, 1.6, { seed: 3, over: 0, wobble: 0.3 }))}'/>`);

const vars = (c) => ({
  "--o-ink": frame(c.ink, 1.9, 3, 6),
  "--o-ink-2": frame(c.ink, 1.9, 47, 6),
  "--o-field": pencil(c.field, 1.05, 11, 4),
  "--o-pencil": pencil(c.pencil, 1, 23, 6),
  "--o-blue": frame(c.blue, 1.9, 31, 5),
  "--o-red": pencil(c.red, 1.3, 61, 5),
  "--rule-ink": rule(c.ink, 1.6, 5),
  "--rule-pencil": rule(c.pencil, 0.9, 8),
  "--rule-pale": rule(c.pale, 1.1, 12),
  "--under": rule(c.pencil, 1.2, 17),
  "--tab-line": tab(c.ink),
  "--wave": wave(c.pencil),
  "--wave-on-ink": wave(c.onInk),
  "--tick": tick(c.ink),
  "--tick-on-ink": tick(c.onInk),
  "--chevron": chevron(c.ink),
  "--slash": slash(c.ink),
});
const block = (selector, list) => `${selector} {\n${Object.entries(list).map(([k, v]) => `  ${k}: ${v};`).join("\n")}\n}\n`;

const css = `/* Written by scripts/outlines.mjs. Change the script, not this file. */\n${block(":root", {
  ...Object.fromEntries(Object.entries(marks).map(([k, [data]]) => [`--${k}`, `url("${data}")`])),
  ...vars(themes.light),
})}${block(':root[data-theme="dark"]', vars(themes.dark))}`;
writeFileSync(new URL("app/sketch.css", root), css);
console.log(`app/sketch.css, ${(css.length / 1024).toFixed(1)} KB`);
