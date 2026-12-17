import type { CSSProperties } from "react";
import { CORE, MODULES, type ModuleKey } from "@/content/engine";

const R = 122;

/** Mini Connected diagram: the six core modules round one database, the ones this solution uses lit in lime. */
export function ModuleDiagram({ lit }: { lit: readonly ModuleKey[] }) {
  const used = MODULES.filter((m) => lit.includes(m.key));
  return (
    <figure className="mdiag" data-inview="">
      <svg viewBox="-190 -165 380 330" role="img" aria-label={`Core modules used: ${used.map((m) => m.label).join(", ")}. All share one database.`}>
        {MODULES.map((m, i) => {
          const a = ((-90 + i * 60) * Math.PI) / 180;
          const x = R * Math.cos(a) * 1.12;
          const y = R * Math.sin(a);
          const on = lit.includes(m.key);
          return (
            <g key={m.key} className={on ? "on" : undefined} style={{ "--i": i } as CSSProperties}>
              <line x1={0} y1={0} x2={x.toFixed(1)} y2={y.toFixed(1)} pathLength={1} />
              <rect x={(x - 60).toFixed(1)} y={(y - 19).toFixed(1)} width={120} height={38} rx={10} />
              <text x={x.toFixed(1)} y={(y + 5).toFixed(1)} textAnchor="middle">
                {m.label}
              </text>
            </g>
          );
        })}
        <g className="mdiag-hub">
          <circle r={50} />
          <text y={-3} textAnchor="middle">
            {CORE.label.split(" ")[0]}
          </text>
          <text y={15} textAnchor="middle">
            {CORE.label.split(" ").slice(1).join(" ")}
          </text>
        </g>
      </svg>
    </figure>
  );
}
