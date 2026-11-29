import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin/access";
import { listAnnouncements } from "@/lib/admin/queries";
import { demoAnnouncements } from "@/lib/admin/demo";
import { ErrorState } from "@/components/admin/ui";
import { AnnouncementsBoard } from "./AnnouncementsBoard";
import { BroadcastForm } from "./BroadcastForm";

export const metadata = { title: "Anúncios" };

export default async function AdminAnnouncementsPage() {
  const access = await requireAdmin();
  if (access.status !== "ok") return null;
  await connection();
  const now = new Date();
  const result = access.preview ? { data: demoAnnouncements(now), error: null } : await listAnnouncements();

  return (
    <>
      {result.error ? (
        <ErrorState message="Não foi possível carregar os anúncios." />
      ) : (
        <AnnouncementsBoard announcements={result.data ?? []} nowIso={now.toISOString()} />
      )}
      <BroadcastForm canSend={access.role === "super_admin" && !access.preview} />
    </>
  );
}
