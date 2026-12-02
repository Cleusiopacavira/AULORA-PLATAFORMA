import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSubjects } from "@/lib/academic/queries";
import { getResearchProject, getSources } from "@/lib/research/queries";
import { getMochilaList } from "@/lib/research/mochila";
import { DEMO_PROJECT, DEMO_SECTIONS, DEMO_SOURCES } from "@/lib/research/demo";
import { Workspace } from "./Workspace";

export const metadata: Metadata = { title: "Trabalho · AULORA Research" };

export default async function ResearchProjectPage({ params }: PageProps<"/dashboard/research/[id]">) {
  const { id } = await params;
  const user = await getCurrentUser();

  if (user.preview) {
    return <Workspace project={DEMO_PROJECT} sections={DEMO_SECTIONS} linked={DEMO_SOURCES} library={DEMO_SOURCES} subjects={[]} materials={[]} authorName={user.fullName} preview />;
  }

  const [data, { sources }, subjects, materials] = await Promise.all([getResearchProject(id), getSources(), getSubjects(), getMochilaList()]);
  if (!data) notFound();
  const { project, sections, sourceIds } = data;
  const linked = sourceIds.map((sid) => sources.find((s) => s.id === sid)).filter((s): s is NonNullable<typeof s> => !!s);

  return (
    <Workspace
      key={project.id}
      project={{
        id: project.id,
        title: project.title,
        kind: project.kind,
        subject_id: project.subject_id,
        citation_style: project.citation_style,
        status: project.status,
        due_date: project.due_date,
        theme: project.theme,
        problem: project.problem,
        question: project.question,
        objectives: project.objectives,
        hypotheses: project.hypotheses,
        justification: project.justification,
        methodology: project.methodology,
        guidelines: project.guidelines,
        institution: project.institution,
        course: project.course,
        advisor: project.advisor,
        city: project.city,
      }}
      sections={sections.map((s) => ({ id: s.id, title: s.title, content: s.content }))}
      linked={linked}
      library={sources}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name }))}
      materials={materials}
      authorName={user.fullName || user.displayName}
      preview={false}
    />
  );
}
