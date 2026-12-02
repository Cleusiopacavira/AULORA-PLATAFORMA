import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSubjects } from "@/lib/academic/queries";
import { getLabProgress, getLabProject } from "@/lib/lab/queries";
import { exerciseById } from "@/lib/lab/exercises";
import { ProgrammingLab } from "./ProgrammingLab";

export const metadata: Metadata = { title: "Programming Lab · AULORA Lab" };

export default async function ProgrammingPage({ searchParams }: PageProps<"/dashboard/lab/programming">) {
  const { ex, p } = await searchParams;
  const exParam = typeof ex === "string" && exerciseById(ex) ? ex : null;
  const user = await getCurrentUser();

  if (user.preview) {
    return <ProgrammingLab initialExercise={exParam} done={[]} project={null} projectFiles={null} subjects={[]} preview />;
  }

  const [progress, subjects, project] = await Promise.all([
    getLabProgress(),
    getSubjects(),
    typeof p === "string" ? getLabProject(p) : Promise.resolve(null),
  ]);
  const done = [...progress.items].filter((i) => i.startsWith("prog:")).map((i) => i.slice(5));

  return (
    <ProgrammingLab
      key={project?.id ?? exParam ?? "livre"}
      initialExercise={exParam}
      done={done}
      project={project ? { id: project.id, title: project.title, subject_id: project.subject_id, status: project.status, tech: project.tech } : null}
      projectFiles={project?.files ?? null}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name }))}
      preview={false}
    />
  );
}
