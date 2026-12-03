"use client";

import { useState } from "react";
import type { DayCount } from "@/lib/admin/types";

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const label = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1]}`;

/** Escala "bonita" para o eixo: 0, metade e máximo arredondado. */
function niceMax(max: number) {
  if (max <= 4) return 4;
  const step = Math.pow(10, Math.floor(Math.log10(max)));
  const nice = [1, 2, 2.5, 5, 10].map((m) => m * step).find((v) => v >= max) ?? max;
  return nice % 2 === 0 ? nice : nice + step;
}

/**
 * Contagem por dia — série única: uma cor (Azul Eléctrico), sem legenda (o título nomeia-a),
 * barras finas com topo arredondado 4px e 2px de intervalo, grelha recessiva,
 * tooltip ao passar/focar e tabela equivalente para leitores de ecrã.
 */
export function DailyBarChart({
  data,
  unit,
  caption,
}: {
  data: DayCount[];
  /** Singular e plural da unidade, ex.: ["registo", "registos"]. */
  unit: [string, string];
  /** Título da tabela acessível. */
  caption: string;
}) {
  const u = (n: number) => (n === 1 ? unit[0] : unit[1]);
  const [hover, setHover] = useState<number | null>(null);
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const ticks = [max, max / 2, 0];
  const active = hover !== null ? data[hover] : null;

  return (
    <div className="relative min-w-0">
      <div className="flex gap-3">
        {/* Eixo Y */}
        <div className="flex h-48 flex-col justify-between py-0 text-right text-[11px] tabular-nums text-slate-400" aria-hidden>
          {ticks.map((t) => (
            <span key={t} className="-translate-y-1/2 leading-none first:translate-y-0 last:translate-y-0">
              {Number.isInteger(t) ? t : t.toFixed(1)}
            </span>
          ))}
        </div>

        <div className="relative h-48 flex-1">
          {/* Grelha recessiva */}
          {ticks.map((t, i) => (
            <div key={t} aria-hidden className={`absolute inset-x-0 border-t ${i === ticks.length - 1 ? "border-slate-300" : "border-dashed border-slate-200"}`} style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
          ))}

          {/* Barras */}
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)}>
            {data.map((d, i) => {
              const h = max > 0 ? (d.value / max) * 100 : 0;
              return (
                <button
                  key={d.day}
                  type="button"
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  aria-label={`${label(d.day)}: ${d.value} ${u(d.value)}`}
                  className="group relative flex h-full flex-1 items-end focus:outline-none"
                >
                  <span
                    className={`block w-full rounded-t-[4px] transition-colors ${hover === i ? "bg-noite" : "bg-eletrico group-focus-visible:bg-noite"}`}
                    style={{ height: `${Math.max(h, d.value > 0 ? 2 : 0)}%` }}
                  />
                </button>
              );
            })}
          </div>

          {/* Tooltip */}
          {active && hover !== null && (
            <div
              role="status"
              className="pointer-events-none absolute -top-2 z-10 -translate-x-1/2 -translate-y-full whitespace-nowrap rounded-lg bg-noite px-2.5 py-1.5 text-xs text-white shadow-lg"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%` }}
            >
              <span className="font-semibold tabular-nums">{active.value}</span> {u(active.value)}
              <span className="text-slate-300"> · {label(active.day)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Eixo X: só primeiro, meio e último dia */}
      <div className="ml-8 mt-2 flex justify-between text-[11px] text-slate-400" aria-hidden>
        <span>{data[0] && label(data[0].day)}</span>
        <span>{data[Math.floor(data.length / 2)] && label(data[Math.floor(data.length / 2)].day)}</span>
        <span>{data.at(-1) && label(data.at(-1)!.day)}</span>
      </div>

      <div className="sr-only">
        <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">Dia</th>
            <th scope="col">{unit[1]}</th>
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
