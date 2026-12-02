import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/access";
import { getOverview, type Overview } from "@/lib/admin/control";
import { demoOverview } from "@/lib/admin/demo";

/*
 * GET /admin/export/overview?p=7|30|90 — relatório da visão geral em CSV (Excel / Google Sheets).
 * Só números agregados por dia (nenhum dado pessoal). Exige a área "Visão geral e retenção".
 */

export async function GET(request: Request) {
  const access = await requireAdmin();
  if (access.status !== "ok" || !access.areas.includes("analytics")) notFound();
  const p = Number(new URL(request.url).searchParams.get("p"));
  const days = [7, 30, 90].includes(p) ? p : 30;

  let o: Overview;
  if (access.preview) o = demoOverview(new Date(), days);
  else {
    const res = await getOverview(days);
    if (!res.data) return new Response("O relatório precisa do SQL 18.", { status: 503 });
    o = res.data;
  }

  const lines = [
    `Relatório AULORA;últimos ${days} dias;gerado em ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
    "",
    "Indicador;Período;Período anterior",
    `Novos registos;${o.signups};${o.signups_prev}`,
    `Utilizadores ativos;${o.active};${o.active_prev}`,
    `Pedidos à AI com sucesso;${o.ai_ok};${o.ai_ok_prev}`,
    `Pedidos à AI falhados;${o.ai_failed};`,
    `Utilizadores registados (total);${o.users_total};`,
    `DAU / WAU / MAU;${o.dau} / ${o.wau} / ${o.mau};`,
    "",
    "Dia;Registos;Utilizadores (acumulado);Ativos;AI com sucesso;AI falhados",
    ...o.series.map((d) => [d.day, d.signups, d.users, d.active, d.ai_ok, d.ai_failed].join(";")),
    "",
    "Instituição;Utilizadores",
    ...o.institutions.map((i) => `${i.name.replace(/[;\n\r]/g, " ").replace(/^[=+\-@]/, "'")};${i.value}`),
  ];
  // BOM para o Excel reconhecer UTF-8 (acentos).
  return new Response("﻿" + lines.join("\r\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aulora-relatorio-${days}d.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
