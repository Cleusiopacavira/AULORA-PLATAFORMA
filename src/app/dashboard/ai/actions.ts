"use server";

import { createClient } from "@/lib/supabase/server";
import { UUID_RE } from "@/lib/ai/history";
import type { ActionResult } from "@/app/dashboard/actions";

/* Ações do histórico da AULORA AI. O RLS garante de novo que só se mexe nas próprias conversas. */

async function authed() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const { data: suspension } = await supabase.rpc("my_suspension");
  if (typeof suspension === "string") return null;
  return { supabase, userId: data.user.id };
}

export async function deleteAiConversation(id: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "Precisas de ter sessão iniciada." };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { ok: false, error: "Conversa inválida." };

  const { error } = await ctx.supabase.from("ai_conversations").delete().eq("id", id).eq("user_id", ctx.userId);
  if (error) return { ok: false, error: "Não foi possível apagar a conversa." };
  return { ok: true };
}

export async function renameAiConversation(id: string, title: string): Promise<ActionResult> {
  const ctx = await authed();
  if (!ctx) return { ok: false, error: "Precisas de ter sessão iniciada." };
  if (typeof id !== "string" || !UUID_RE.test(id)) return { ok: false, error: "Conversa inválida." };
  const clean = typeof title === "string" ? title.trim().replace(/\s+/g, " ").slice(0, 120) : "";
  if (!clean) return { ok: false, error: "Indica um nome." };

  const { error } = await ctx.supabase
    .from("ai_conversations")
    .update({ title: clean })
    .eq("id", id)
    .eq("user_id", ctx.userId);
  if (error) return { ok: false, error: "Não foi possível mudar o nome." };
  return { ok: true };
}
