import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSubjects } from "@/lib/academic/queries";
import { getResearchProjects, getSources } from "@/lib/research/queries";
import { DEMO_PROJECT, DEMO_SOURCES } from "@/lib/research/demo";
import { ResearchHome } from "./ResearchHome";

export const metadata: Metadata = { title: "AULORA Research" };

export default async function ResearchPage() {
  const user = await getCurrentUser();
  if (user.preview) {
    const d = DEMO_PROJECT;
    const demo = [{ id: d.id, title: d.title, kind: d.kind, status: d.status, citation_style: d.citation_style, subject_id: null, due_date: null, updated_at: "2026-12-01T10:00:00Z" }];
    return <ResearchHome projects={demo} subjects={[]} sourceCount={DEMO_SOURCES.length} available preview />;
  }

  const [{ projects, available }, subjects, { sources }] = await Promise.all([getResearchProjects(), getSubjects(), getSources()]);
  return (
    <ResearchHome
      projects={projects.map((p) => ({ id: p.id, title: p.title, kind: p.kind, status: p.status, citation_style: p.citation_style, subject_id: p.subject_id, due_date: p.due_date, updated_at: p.updated_at }))}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name }))}
      sourceCount={sources.length}
      available={available}
      preview={false}
    />
  );
}
