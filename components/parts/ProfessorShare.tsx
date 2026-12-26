"use client";
import { useEffect, useState } from "react";
import type { Ctx } from "@/components/project/ctx";
import { CopyButton, Icon } from "@/components/kit";
import { hatch, line } from "@/lib/sketch";
import css from "../Professor.module.css";

/** A person standing by, one hand on the frame. */
export function Figure({ height = 120 }: { height?: number }) {
  return (
    <svg className={css.figure} width={height * 0.5} height={height} viewBox="0 0 60 120" aria-hidden="true" fill="none" stroke="var(--line-ink)" strokeWidth="1.8" strokeLinecap="round">
      <circle cx="34" cy="14" r="11" />
      <path d="M25 30C31 26 39 26 45 31C49 45 49 57 47 68C39 70 31 70 25 68C23 55 22 42 25 30ZM26 36C18 39 9 36 2 32M45 35C51 41 53 50 51 58M33 69L27 119M36 69L46 119" />
    </svg>
  );
}

/** The ground line with its shading strokes. */
export function Ground() {
  return (
    <svg className={css.ground} viewBox="0 0 600 20" preserveAspectRatio="none" aria-hidden="true" fill="none">
      <path d={line(2, 3, 598, 3, { seed: 8, over: 0, wobble: 0.6 })} stroke="var(--line-ink)" strokeWidth="1.8" vectorEffect="non-scaling-stroke" />
      {[40, 190, 340, 500].map((x, i) => <path key={x} d={hatch(x, 8, 46, 10, { gap: 8, seed: 20 + i })} stroke="var(--line-pencil)" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

export default function ProfessorShare({ p }: Ctx) {
  const [url, setUrl] = useState("");
  useEffect(() => setUrl(`${location.origin}/v/${p.view_token}`), [p.view_token]);
  return (
    <div className={css.share}>
      <div className={css.intro}>
        <h1>A link for your professor</h1>
        <p className="lead">It shows the work. Nobody can change anything through it.</p>
      </div>
      <div className={css.linkbox}>
        <input className="input" readOnly value={url} aria-label="Professor link" onFocus={(e) => e.target.select()} />
        <div className={css.actions}>
          {url && <CopyButton url={url} label="Copy professor link" primary />}
          <a className="btn quiet" href={`/v/${p.view_token}`} target="_blank" rel="noopener"><Icon name="out" />Open it in a new tab</a>
        </div>
      </div>
    </div>
  );
}
