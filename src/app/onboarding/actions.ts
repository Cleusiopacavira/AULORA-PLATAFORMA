"use server";

import { createClient } from "@/lib/supabase/server";
import { SUBJECT_COLORS } from "@/lib/academic/constants";
import type { ActionResult } from "@/app/dashboard/actions";
import { EDUCATION_LEVELS } from "./constants";


export type OnboardingInput = {
  institution: string;
  course: string;
  level: string;
  year: string;
  subjects: string[];
};

const clean = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "");

/**
 * Conclui a configuração inicial: guarda instituição/curso no perfil e cria as disciplinas.
 * Só aceita estes campos (lista fixa); papel, plano ou outros nunca vêm do cliente.
 */
export async function completeOnboarding(input: OnboardingInput): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { ok: false, error: "Precisas de ter sessão iniciada. No modo de pré-visualização nada é gravado." };
  const userId = auth.user.id;

  const institution = clean(input.institution, 160);
  const course = clean(input.course, 120);
  const level = (EDUCATION_LEVELS as readonly string[]).includes(input.level) ? input.level : "";
  const year = /^[1-6]$/.test(String(input.year ?? "")) ? String(input.year) : "";
  if (institution.length < 2) return { ok: false, error: "Indica a tua instituição de ensino." };

  // Disciplinas: 1 a 20, sem repetidas (maiúsculas/minúsculas não contam).
  const seen = new Set<string>();
  const names: string[] = [];
  for (const raw of Array.isArray(input.subjects) ? input.subjects : []) {
    const name = clean(raw, 80);
    const key = name.toLocaleLowerCase("pt");
    if (name.length < 2 || seen.has(key)) continue;
    seen.add(key);
    names.push(name);
    if (names.length >= 20) break;
  }
  if (names.length === 0) return { ok: false, error: "Adiciona pelo menos uma disciplina." };

  // Não duplica disciplinas que o estudante já tenha.
  const { data: existing } = await supabase.from("subjects").select("name").eq("user_id", userId);
  const already = new Set((existing ?? []).map((s) => String(s.name).toLocaleLowerCase("pt")));
  const offset = existing?.length ?? 0;
  const rows = names
    .filter((n) => !already.has(n.toLocaleLowerCase("pt")))
    .map((name, i) => ({ user_id: userId, name, color: SUBJECT_COLORS[(offset + i) % SUBJECT_COLORS.length] }));
  if (rows.length) {
    const { error } = await supabase.from("subjects").insert(rows);
    if (error) {
      console.error("[AULORA onboarding] disciplinas:", error.message);
      return { ok: false, error: "Não foi possível guardar as disciplinas. Tenta novamente." };
    }
  }

  // Perfil (instituição e nível alimentam as estatísticas do painel de admin).
  const fullName = typeof auth.user.user_metadata?.full_name === "string" ? auth.user.user_metadata.full_name : null;
  const { error: profileError } = await supabase
    .from("profiles")
    .upsert({ id: userId, institution, education_level: level || null, ...(fullName ? { full_name: fullName } : {}) }, { onConflict: "id" });
  if (profileError) console.error("[AULORA onboarding] perfil:", profileError.message);

  // Marca a configuração como concluída (metadados da conta; sem alterar a base de dados).
  const { error: metaError } = await supabase.auth.updateUser({ data: { onboarded: true, course: course || null, study_year: year || null } });
  if (metaError) {
    console.error("[AULORA onboarding] metadados:", metaError.message);
    return { ok: false, error: "Não foi possível concluir. Tenta novamente." };
  }
  return { ok: true };
}
