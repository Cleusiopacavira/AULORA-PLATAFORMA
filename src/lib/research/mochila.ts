import "server-only";
import { createClient } from "@/lib/supabase/server";

/** Ficheiros da Mochila (só nome), para associar a uma fonte. Sem a tabela, devolve []. */
export async function getMochilaList(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("materials").select("id, name").eq("uploaded", true).order("created_at", { ascending: false }).limit(300);
  return (data ?? []).map((m) => ({ id: m.id as string, name: m.name as string }));
}
