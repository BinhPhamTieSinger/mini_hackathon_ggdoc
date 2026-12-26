import { FIGURE } from "../shell/plants";

/** Small figures in the colors of the group. */
export function People({ count }: { count: number }) {
  return <svg aria-hidden="true" width={count*18} height="32" viewBox={`0 0 ${count*18} 32`}>
    {Array.from({ length: count }, (_, i) => <g key={i} transform={`translate(${i*18+9} 31)`} data-person={i+1}>
      <path d="M-3 -19L3 -19L4 -9L-4 -9Z" fill="var(--person)" /><path d={FIGURE} stroke="var(--line-ink)" strokeWidth="1.2" fill="none" />
    </g>)}
  </svg>;
}
