import type { Metadata } from "next";
import { connection } from "next/server";
import { getEvents, getSubjects, getTasksDueBetween } from "@/lib/academic/queries";
import { addDays, dayKey, isValidDayKey, startOfWeek } from "@/lib/academic/format";
import { PlannerBoard } from "./PlannerBoard";

export const metadata: Metadata = { title: "Planner" };

/** Luanda é UTC+1 todo o ano (sem hora de verão). */
const LUANDA_OFFSET = "+01:00";

export default async function PlannerPage({ searchParams }: PageProps<"/dashboard/planner">) {
  const { semana } = await searchParams;
  await connection();
  const todayKey = dayKey(new Date());
  const weekStart = startOfWeek(isValidDayKey(semana) ? semana : todayKey);
  const weekEndExclusive = addDays(weekStart, 7);

  const fromIso = new Date(`${weekStart}T00:00:00${LUANDA_OFFSET}`).toISOString();
  const toIso = new Date(`${weekEndExclusive}T00:00:00${LUANDA_OFFSET}`).toISOString();

  const [events, tasks, subjects] = await Promise.all([
    getEvents(fromIso, toIso),
    getTasksDueBetween(fromIso, toIso),
    getSubjects(),
  ]);

  return (
    <PlannerBoard
      weekStart={weekStart}
      todayKey={todayKey}
      events={events}
      tasks={tasks}
      subjects={subjects.map(({ id, name, color }) => ({ id, name, color }))}
    />
  );
}
