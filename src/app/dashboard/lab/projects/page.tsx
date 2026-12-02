import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSubjects } from "@/lib/academic/queries";
import { getLabProjects } from "@/lib/lab/queries";
import { ProjectsBoard } from "./ProjectsBoard";

export const metadata: Metadata = { title: "Projetos · AULORA Lab" };

export default async function ProjectsPage() {
  const user = await getCurrentUser();
  if (user.preview) return <ProjectsBoard projects={[]} subjects={[]} available preview />;

  const [{ projects, available }, subjects] = await Promise.all([getLabProjects(), getSubjects()]);
  return (
    <ProjectsBoard
      projects={projects.map((p) => ({ id: p.id, title: p.title, description: p.description, tech: p.tech, status: p.status, subject_id: p.subject_id, updated_at: p.updated_at }))}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color }))}
      available={available}
      preview={false}
    />
  );
}
