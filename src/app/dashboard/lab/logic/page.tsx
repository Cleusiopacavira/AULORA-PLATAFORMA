import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { getLabProgress } from "@/lib/lab/queries";
import { LogicLab } from "./LogicLab";

export const metadata: Metadata = { title: "Logic Lab · AULORA Lab" };

export default async function LogicPage() {
  const user = await getCurrentUser();
  if (user.preview) return <LogicLab done={[]} preview />;
  const progress = await getLabProgress();
  const done = [...progress.items].filter((i) => i.startsWith("logic:")).map((i) => i.slice(6));
  return <LogicLab done={done} preview={false} />;
}
