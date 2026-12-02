import "server-only";
import { createClient } from "@/lib/supabase/server";
import { normOf, type Author, type CitationStyle, type Source, type SourceType } from "./citations";
import type { ProjectKind, ResearchStatus } from "./structure";

/* Leituras do Research (todas passam pelo RLS: cada estudante só recebe as suas linhas). */

export type ResearchProject = {
  id: string;
  subject_id: string | null;
  title: string;
  kind: ProjectKind;
  theme: string | null;
  problem: string | null;
  question: string | null;
  objectives: string | null;
  hypotheses: string | null;
  justification: string | null;
  methodology: string | null;
  guidelines: string | null;
  institution: string | null;
  course: string | null;
  advisor: string | null;
  city: string | null;
  citation_style: CitationStyle;
  status: ResearchStatus;
  due_date: string | null;
  updated_at: string;
};

export type ResearchSection = { id: string; title: string; content: string; position: number; updated_at: string };

export type SourceRow = Source & { id: string; notes: string | null; material_id: string | null; created_at: string };

const PROJECT_COLS =
  "id, subject_id, title, kind, theme, problem, question, objectives, hypotheses, justification, methodology, guidelines, institution, course, advisor, city, citation_style, status, due_date, updated_at";
const SOURCE_COLS = "id, type, title, authors, year, publisher, city, edition, journal, volume, issue, pages, doi, url, accessed, institution, degree, number, notes, material_id, created_at";
const missing = (code?: string) => code === "42P01" || code === "PGRST205";

function toSource(r: Record<string, unknown>): SourceRow {
  const authors = Array.isArray(r.authors)
    ? (r.authors as unknown[])
        .filter((a): a is Author => !!a && typeof a === "object" && typeof (a as Author).family === "string")
        .map((a) => ({ family: a.family, ...(typeof a.given === "string" && a.given ? { given: a.given } : {}) }))
    : [];
  return { ...(r as unknown as SourceRow), type: r.type as SourceType, authors, year: (r.year as number | null) ?? null };
}

export async function getResearchProjects(): Promise<{ projects: ResearchProject[]; available: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("research_projects").select(PROJECT_COLS).order("updated_at", { ascending: false }).limit(50);
  if (error && !missing(error.code)) console.error("[AULORA] research_projects:", error.message);
  return { projects: ((data ?? []) as ResearchProject[]).map((p) => ({ ...p, citation_style: normOf(p.citation_style) })), available: !error };
}

export async function getResearchProject(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  const { data: project } = await supabase.from("research_projects").select(PROJECT_COLS).eq("id", id).maybeSingle();
  if (!project) return null;
  const [sections, links] = await Promise.all([
    supabase.from("research_sections").select("id, title, content, position, updated_at").eq("project_id", id).order("position").limit(40),
    supabase.from("research_project_sources").select("source_id, position").eq("project_id", id).order("position").limit(500),
  ]);
  return {
    project: { ...(project as ResearchProject), citation_style: normOf(project.citation_style) },
    sections: (sections.data ?? []) as ResearchSection[],
    sourceIds: (links.data ?? []).map((l) => l.source_id as string),
  };
}

export async function getSources(): Promise<{ sources: SourceRow[]; available: boolean }> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("research_sources").select(SOURCE_COLS).order("created_at", { ascending: false }).limit(1000);
  if (error && !missing(error.code)) console.error("[AULORA] research_sources:", error.message);
  return { sources: (data ?? []).map((r) => toSource(r as Record<string, unknown>)), available: !error };
}
