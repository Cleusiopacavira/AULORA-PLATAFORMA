import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Files } from "./exercises";

/* Leituras do Lab (passam pelo RLS: cada estudante só recebe as suas linhas). */

export type LabTech = "web" | "javascript" | "python" | "sql" | "logic" | "algorithms";
export const TECH_LABEL: Record<LabTech, string> = {
  web: "Web (HTML/CSS/JS)",
  javascript: "JavaScript",
  python: "Python",
  sql: "SQL",
  logic: "Lógica digital",
  algorithms: "Algoritmos",
};
export type LabStatus = "rascunho" | "em_curso" | "concluido";
export const STATUS_LABEL: Record<LabStatus, string> = { rascunho: "Rascunho", em_curso: "Em curso", concluido: "Concluído" };

export type LabProject = {
  id: string;
  title: string;
  description: string | null;
  tech: LabTech;
  status: LabStatus;
  subject_id: string | null;
  files: Partial<Files>;
  updated_at: string;
};

const missing = (code?: string) => code === "42P01" || code === "PGRST205";

/** `available: false` quando o SQL 16 ainda não foi executado. */
export async function getLabProgress(): Promise<{ items: Set<string>; available: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("lab_progress").select("item").limit(1000);
  if (error && !missing(error.code)) console.error("[AULORA] lab_progress:", error.message);
  return { items: new Set((data ?? []).map((r) => r.item as string)), available: !error };
}

export async function getLabProjects(): Promise<{ projects: LabProject[]; available: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("lab_projects")
    .select("id, title, description, tech, status, subject_id, files, updated_at")
    .order("updated_at", { ascending: false })
    .limit(100);
  if (error && !missing(error.code)) console.error("[AULORA] lab_projects:", error.message);
  return { projects: (data ?? []) as LabProject[], available: !error };
}

export async function getLabProject(id: string): Promise<LabProject | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data } = await supabase.from("lab_projects").select("id, title, description, tech, status, subject_id, files, updated_at").eq("id", id).maybeSingle();
  return (data as LabProject | null) ?? null;
}
