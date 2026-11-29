"use server";

import { refresh } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ActionResult } from "@/app/dashboard/actions";

const CATEGORIES = ["ajuda", "erro", "sugestao", "conta", "outro"] as const;
const MAX_PER_HOUR = 5;

/** O estudante envia um pedido de suporte. O RLS garante que só cria pedidos seus e "abertos". */
export async function createTicket(input: { category: string; subject: string; message: string }): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado." };

  const category = (CATEGORIES as readonly string[]).includes(input.category) ? input.category : "outro";
  const subject = (input.subject ?? "").trim().replace(/\s+/g, " ").slice(0, 120);
  const message = (input.message ?? "").trim().slice(0, 4000);
  if (subject.length < 3) return { ok: false, error: "Escreve um assunto (pelo menos 3 caracteres)." };
  if (message.length < 10) return { ok: false, error: "Descreve o pedido com mais detalhe (pelo menos 10 caracteres)." };

  // Contra spam: no máximo 5 pedidos por hora.
  const since = new Date(Date.now() - 3_600_000).toISOString();
  const { count } = await supabase
    .from("support_tickets")
    .select("id", { count: "exact", head: true })
    .eq("user_id", auth.user.id)
    .gte("created_at", since);
  if ((count ?? 0) >= MAX_PER_HOUR) return { ok: false, error: "Enviaste vários pedidos na última hora. Aguarda um pouco antes de enviar outro." };

  const { error } = await supabase.from("support_tickets").insert({ user_id: auth.user.id, category, subject, message });
  if (error) {
    // O trigger da base de dados (SQL 06) garante o limite mesmo com pedidos em paralelo.
    if (/rate_limited/.test(error.message)) return { ok: false, error: "Enviaste vários pedidos na última hora. Aguarda um pouco antes de enviar outro." };
    console.error("[AULORA suporte]", error.message);
    return { ok: false, error: "Não foi possível enviar o pedido. Tenta novamente." };
  }
  refresh();
  return { ok: true };
}
