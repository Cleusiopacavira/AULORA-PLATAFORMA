import type { Metadata } from "next";
import { connection } from "next/server";
import { getAssessments, getGradingScale, getSubjects } from "@/lib/academic/queries";
import { dayKey } from "@/lib/academic/format";
import { SubjectsBoard } from "./SubjectsBoard";

export const metadata: Metadata = { title: "Disciplinas" };

export default async function SubjectsPage() {
  const [subjects, assessments, scale] = await Promise.all([getSubjects(), getAssessments(), getGradingScale()]);
  // "Hoje" calcula-se no pedido (fuso de Luanda), para as contagens de dias.
  await connection();
  const todayKey = dayKey(new Date());

  return <SubjectsBoard subjects={subjects} assessments={assessments} scale={scale} todayKey={todayKey} />;
}
