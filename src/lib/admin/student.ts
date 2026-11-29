import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Announcement } from "./types";

export type StudentNotices = {
  isAdmin: boolean;
  /** null = conta ativa; texto (pode ser vazio) = conta suspensa com esse motivo. */
  suspension: string | null;
  announcements: Pick<Announcement, "id" | "title" | "body" | "level">[];
};

const EMPTY: StudentNotices = { isAdmin: false, suspension: null, announcements: [] };

/**
 * Avisos para a área do estudante: papel de admin, suspensão e anúncios ativos.
 * Se o SQL do painel ainda não foi executado, devolve "nada" sem falhar.
 */
export async function getStudentNotices(): Promise<StudentNotices> {
  try {
    const supabase = await createClient();
    const now = Date.now();
    const [admin, suspension, announcements] = await Promise.all([
      supabase.rpc("is_admin"),
      supabase.rpc("my_suspension"),
      supabase
        .from("announcements")
        .select("id, title, body, level, starts_at, ends_at")
        .eq("active", true)
        .order("created_at", { ascending: false })
        .limit(10),
    ]);
    return {
      isAdmin: admin.data === true,
      suspension: typeof suspension.data === "string" ? suspension.data : null,
      // A janela de datas filtra-se aqui (os admins recebem todos os anúncios pelo RLS).
      announcements: ((announcements.data ?? []) as (StudentNotices["announcements"][number] & { starts_at: string | null; ends_at: string | null })[])
        .filter((a) => (!a.starts_at || Date.parse(a.starts_at) <= now) && (!a.ends_at || Date.parse(a.ends_at) > now))
        .slice(0, 3)
        .map(({ id, title, body, level }) => ({ id, title, body, level })),
    };
  } catch {
    return EMPTY;
  }
}

/** Só a suspensão (para as rotas da AI e as ações de gravar). */
export async function isSuspended(): Promise<boolean> {
  try {
    const supabase = await createClient();
    const { data } = await supabase.rpc("my_suspension");
    return typeof data === "string";
  } catch {
    return false;
  }
}
