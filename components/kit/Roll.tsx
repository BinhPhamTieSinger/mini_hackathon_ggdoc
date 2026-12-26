"use client";
import type { CSSProperties } from "react";
import css from "./kit.module.css";

const DIGITS = "0123456789";

/** Text whose digits turn like an odometer when they change. Everything that isn't a digit stays put. */
export function Roll({ children }: { children: string | number }) {
  const text = String(children);
  return (
    <span className={css.roll}>
      <span className="sr">{text}</span>
      <span aria-hidden="true" className={css.wheels}>
        {[...text].map((c, i) => {
          // Counted from the right, so the ones stay the ones when a number gets longer.
          const key = text.length - i;
          return DIGITS.includes(c)
            ? <span key={`d${key}`} className={css.wheel}><span style={{ "--n": Number(c) } as CSSProperties}>{[...DIGITS].map((d) => <i key={d}>{d}</i>)}</span></span>
            : <span key={`c${key}${c}`} className={css.still}>{c}</span>;
        })}
      </span>
    </span>
  );
}
