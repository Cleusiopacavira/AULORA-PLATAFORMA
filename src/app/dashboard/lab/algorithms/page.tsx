import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { getLabProgress } from "@/lib/lab/queries";
import { AlgorithmsLab } from "./AlgorithmsLab";

export const metadata: Metadata = { title: "Algorithms Lab · AULORA Lab" };

export default async function AlgorithmsPage() {
  const user = await getCurrentUser();
  if (user.preview) return <AlgorithmsLab done={[]} preview />;
  const progress = await getLabProgress();
  const done = [...progress.items].filter((i) => i.startsWith("algo:")).map((i) => i.slice(5));
  return <AlgorithmsLab done={done} preview={false} />;
}
