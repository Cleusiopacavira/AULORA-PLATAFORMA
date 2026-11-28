import type { Metadata } from "next";
import { getAssessments, getGradingScale, getSubjects } from "@/lib/academic/queries";
import { GradesBoard } from "./GradesBoard";

export const metadata: Metadata = { title: "Notas" };

export default async function GradesPage() {
  const [subjects, assessments, scale] = await Promise.all([
    getSubjects(),
    getAssessments(),
    getGradingScale(),
  ]);

  return <GradesBoard subjects={subjects} assessments={assessments} scale={scale} />;
}
