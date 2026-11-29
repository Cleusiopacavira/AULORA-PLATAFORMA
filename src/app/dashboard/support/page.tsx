import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUser } from "@/lib/supabase/user";
import { SupportBoard, type MyTicket } from "./SupportBoard";

export const metadata: Metadata = { title: "Ajuda e suporte" };

export default async function SupportPage() {
  const user = await getCurrentUser();
  let tickets: MyTicket[] = [];
  let available = true;

  if (!user.preview) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("support_tickets")
      .select("id, category, subject, message, status, admin_reply, replied_at, created_at")
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) available = false;
    else tickets = (data ?? []) as MyTicket[];
  }

  return <SupportBoard tickets={tickets} available={available} preview={user.preview} />;
}
