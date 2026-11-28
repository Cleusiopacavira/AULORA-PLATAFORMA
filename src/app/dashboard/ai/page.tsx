import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { AiChat } from "./AiChat";

export const metadata: Metadata = { title: "AULORA AI" };

export default async function AiPage() {
  const user = await getCurrentUser();
  const firstName = user.displayName.split(" ")[0] || "Estudante";

  return <AiChat firstName={firstName} preview={user.preview} />;
}
