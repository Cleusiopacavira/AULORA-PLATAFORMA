import type { Metadata } from "next";
import { connection } from "next/server";
import { getSubjects, getTasks } from "@/lib/academic/queries";
import { dayKey } from "@/lib/academic/format";
import { TasksBoard } from "./TasksBoard";

export const metadata: Metadata = { title: "Tarefas" };

export default async function TasksPage() {
  const [tasks, subjects] = await Promise.all([getTasks(), getSubjects()]);
  await connection(); // "hoje" calcula-se no pedido
  const todayKey = dayKey(new Date());

  return (
    <TasksBoard
      tasks={tasks}
      subjects={subjects.map(({ id, name, color }) => ({ id, name, color }))}
      todayKey={todayKey}
    />
  );
}
