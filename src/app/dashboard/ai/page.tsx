import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { getConversation, listConversations } from "@/lib/ai/history";
import { AiChat } from "./AiChat";

export const metadata: Metadata = { title: "AULORA AI" };

export default async function AiPage({ searchParams }: PageProps<"/dashboard/ai">) {
  const { c } = await searchParams;
  const user = await getCurrentUser();
  const firstName = user.displayName.split(" ")[0] || "Estudante";

  const [history, current] = await Promise.all([
    listConversations(),
    typeof c === "string" ? getConversation(c) : Promise.resolve(null),
  ]);

  return (
    <AiChat
      // Nova instância ao trocar de conversa pelo histórico.
      key={current?.id ?? "nova"}
      firstName={firstName}
      userId={user.id}
      preview={user.preview}
      historyAvailable={history.available}
      initialConversations={history.items}
      initialConversation={current}
      requestedId={typeof c === "string" ? c : null}
    />
  );
}
