"use client";

import { useState } from "react";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

function niceMax(max: number) {
  if (max <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((v) => v >= max) ?? max;
  return nice;
}

/**
 * Série temporal única em linha (2px, Azul Eléctrico) com área suave, eixo Y a começar em 0,
 * grelha recessiva, mira + tooltip ao passar/focar e tabela equivalente para leitores de ecrã.
 */
export function TrendChart({
  data,
  unit,
  caption,
  height = 192,
}: {
  data: { day: string; value: number }[];
  unit: [string, string];
  caption: string;
  height?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const u = (n: number) => (n === 1 ? unit[0] : unit[1]);
  const W = 600;
  const H = height;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const x = (i: number) => (data.length <= 1 ? W / 2 : (i / (data.length - 1)) * W);
  const y = (v: number) => H - (max > 0 ? (v / max) * (H - 8) : 0) - 1;
  const line = data.map((d, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(" ");
  const area = data.length ? `${line} L${x(data.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z` : "";
  const active = hover !== null ? data[hover] : null;
  const ticks = [max, max / 2, 0];

  function pick(clientX: number, rect: DOMRect) {
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    setHover(Math.round(ratio * (data.length - 1)));
  }

  return (
    <div className="relative min-w-0">
      <div className="flex gap-3">
        <div className="flex flex-col justify-between text-right text-[11px] tabular-nums text-slate-400" style={{ height: H }} aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="leading-none">
              {Number.isInteger(t) ? t.toLocaleString("pt-PT") : t.toFixed(1)}
            </span>
          ))}
        </div>
        <div
          className="relative flex-1 outline-none"
          style={{ height: H }}
          tabIndex={0}
          role="img"
          aria-label={`${caption}. Use as setas para percorrer os dias.`}
          onMouseMove={(e) => pick(e.clientX, e.currentTarget.getBoundingClientRect())}
          onMouseLeave={() => setHover(null)}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") setHover((h) => Math.min(data.length - 1, (h ?? -1) + 1));
            if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? data.length) - 1));
          }}
          onBlur={() => setHover(null)}
        >
          {ticks.map((t, i) => (
            <div key={t} aria-hidden className={`absolute inset-x-0 border-t ${i === ticks.length - 1 ? "border-slate-300" : "border-dashed border-slate-200"}`} style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
          ))}
          <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            <path d={area} className="fill-eletrico/10" />
            <path d={line} fill="none" className="stroke-eletrico" strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
          </svg>
          {active && hover !== null && (
            <>
              <div aria-hidden className="pointer-events-none absolute bottom-0 top-0 w-px bg-slate-300" style={{ left: `${(x(hover) / W) * 100}%` }} />
              <div
                aria-hidden
                className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-noite"
                style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(active.value) / H) * 100}%` }}
              />
              <div
                role="status"
                className="pointer-events-none absolute -top-2 z-10 -translate-y-full whitespace-nowrap rounded-lg bg-noite px-2.5 py-1.5 text-xs text-white shadow-lg"
                style={{ left: `${(x(hover) / W) * 100}%`, transform: `translate(${hover > data.length / 2 ? "-100%" : "0"}, -100%)` }}
              >
                <span className="font-semibold tabular-nums">{active.value.toLocaleString("pt-PT")}</span> {u(active.value)} · {label(active.day)}
              </div>
            </>
          )}
        </div>
      </div>
      <div className="mt-2 flex justify-between pl-8 text-[11px] text-slate-400" aria-hidden>
        <span>{data[0] && label(data[0].day)}</span>
        <span>{data.length > 2 && label(data[Math.floor(data.length / 2)].day)}</span>
        <span>{data.length > 1 && label(data[data.length - 1].day)}</span>
      </div>
      <div className="sr-only">
        <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th>Dia</th>
            <th>{unit[1]}</th>
          </tr>
        </thead>
        <tbody>
          {data.map((d) => (
            <tr key={d.day}>
              <td>{label(d.day)}</td>
              <td>{d.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}
