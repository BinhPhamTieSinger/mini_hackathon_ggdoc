import { PARTS } from "@/lib/parts";
import { box, line, ring } from "@/lib/sketch";
import { FIGURE, PLANTS, type Plant } from "../shell/plants";
import css from "./home.module.css";

const floors = [[0,0,170,58],[44,58,200,66],[10,124,146,54],[0,178,228,78],[58,256,176,60],[22,316,214,72]];
const suns = [[288,345],[310,246],[279,140],[265,59],[300,192],[278,71]];

export function Greenery({ kind, x, y }: { kind: Plant; x: number; y: number }) {
  const plant = PLANTS[kind];
  return <g transform={`translate(${x} ${y})`} fill="none" stroke="var(--leaf-deep)" strokeWidth="1.6">
    <path d={plant.trunk} stroke="var(--line-ink)" /><path d={plant.leaf} stroke="none" fill="var(--leaf)" /><path d={plant.lines} />
  </g>;
}

export function People({ count }: { count: number }) {
  return <svg aria-hidden="true" width={count*18} height="32" viewBox={`0 0 ${count*18} 32`}>
    {Array.from({ length: count }, (_, i) => <g key={i} transform={`translate(${i*18+9} 31)`} data-person={i+1}>
      <path d="M-3 -19L3 -19L4 -9L-4 -9Z" fill="var(--person)" /><path d={FIGURE} stroke="var(--line-ink)" strokeWidth="1.2" fill="none" />
    </g>)}
  </svg>;
}

export function Towers() {
  return <div className={css.steps}>
    <p className="hand">Swipe to see all six steps</p>
    <ol aria-label="Six parts of a project">
      {PARTS.map(({ key, name }, stage) => {
        const [cx, cy] = suns[stage];
        return <li key={key}>
          <svg viewBox="0 0 340 548" role="img" aria-label={`${stage+1}. ${name}`}>

            <path d={stage === 5 ? "M287 45C240 50 246 120 304 91Q270 84 287 45Z" : ring(cx,cy,26,stage+2)} fill="var(--light)" stroke="var(--line-ink)" strokeWidth="2" />
            <g transform="translate(32 140)" strokeWidth="1.8" stroke="var(--line-ink)">
              {floors.map(([x,y,w,h], i) => {
                const current = stage === i;
                const planned = i > stage;
                return <g key={i} transform={`translate(${x} ${y})`} strokeDasharray={planned ? "8 6" : undefined} opacity={planned ? .56 : 1}>
                  <path d={`M0 0l18 -13h${w}v${h}l-18 13Z`} fill={current ? "var(--ink-hover)" : "var(--shade)"} />
                  <path d={`M${w} 0l18 -13`} />
                  <rect width={w} height={h} stroke="none" fill={current ? "var(--ink)" : "var(--paper)"} />
                  <path d={box(0,0,w,h,{seed:i,over:3})} fill="none" />
                  {current && <text x="14" y={h/2+8} fill="var(--on-ink)" fontSize="22" stroke="none">{i+1} {name}</text>}
                  {i === 5 && current && <g><rect x="144" y="14" width="58" height="44" fill="var(--light)" /><path d={box(144,14,58,44)+"M163 14V58M182 14V58M144 32H202"} fill="none" /></g>}
                </g>;
              }).reverse()}
              <Greenery kind="sapling" x={145} y={-9} /><Greenery kind="bush" x={119} y={-9} />
              {stage > 0 && <Greenery kind="tree" x={218} y={51} />}
              {stage > 1 && <Greenery kind="pine" x={32} y={119} />}
              {stage > 2 && <Greenery kind="bush" x={194} y={172} />}
              <Greenery kind="cypress" x={-14} y={388} />
              <path d={line(-31,388,307,388)} />
              {Array.from({ length: stage && stage < 5 ? 4 : 1 }, (_, i) =>
                <g key={i} transform={`translate(${stage === 5 ? 264 : 70+i*34} 388) scale(1.3)`} data-person={i+1}>
                  <path d="M-3 -19L3 -19L4 -9L-4 -9Z" fill="var(--person)" stroke="none" /><path d={FIGURE} fill="none" />
                </g>)}
            </g>
          </svg>
          <i style={{ backgroundColor: `var(--sky-${key})` }} />
        </li>;
      })}
    </ol>
  </div>;
}
