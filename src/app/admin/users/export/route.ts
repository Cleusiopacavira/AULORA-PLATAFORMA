import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/admin/access";
import { createClient } from "@/lib/supabase/server";
import { demoUsers } from "@/lib/admin/demo";

/*
 * GET /admin/users/export — lista de utilizadores em CSV (abre no Excel / Google Sheets).
 * Só admins; a função admin_export_users regista a exportação na auditoria.
 */

type Row = {
  email: string;
  full_name: string | null;
  institution: string | null;
  country: string | null;
  created_at: string;
  last_sign_in_at: string | null;
  email_confirmed: boolean;
  role: string | null;
  suspended: boolean;
};

/** Escapa um valor CSV e neutraliza fórmulas (=, +, -, @) que o Excel executaria. */
function cell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

const date = (iso: string | null) => (iso ? iso.slice(0, 19).replace("T", " ") : "");

export async function GET() {
  const access = await requireAdmin();
  if (access.status !== "ok" || !access.areas.includes("users")) notFound();

  let rows: Row[];
  if (access.preview) {
    rows = demoUsers(new Date()).map((u) => ({
      email: u.email,
      full_name: u.full_name,
      institution: u.institution,
      country: "Angola",
      created_at: u.created_at,
      last_sign_in_at: u.last_sign_in_at,
      email_confirmed: Boolean(u.email_confirmed_at),
      role: u.role,
      suspended: u.suspended,
    }));
  } else {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("admin_export_users");
    if (error) {
      console.error("[AULORA admin] exportação:", error.message);
      return new Response("Não foi possível exportar. Confirma que o SQL 05 foi executado.", { status: 500 });
    }
    rows = (data ?? []) as Row[];
  }

  const header = ["Email", "Nome", "Instituição", "País", "Registo (UTC)", "Último acesso (UTC)", "Email confirmado", "Papel", "Suspenso"];
  const lines = rows.map((r) =>
    [
      r.email,
      r.full_name,
      r.institution,
      r.country,
      date(r.created_at),
      date(r.last_sign_in_at),
      r.email_confirmed ? "Sim" : "Não",
      r.role === "super_admin" ? "Super admin" : r.role === "admin" ? "Admin" : "Estudante",
      r.suspended ? "Sim" : "Não",
    ]
      .map(cell)
      .join(";")
  );
  // ";" e BOM UTF-8: o Excel em português abre com colunas e acentos certos.
  const csv = "﻿" + [header.join(";"), ...lines].join("\r\n");
  const stamp = new Date().toISOString().slice(0, 10);

  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="aulora-utilizadores-${stamp}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
