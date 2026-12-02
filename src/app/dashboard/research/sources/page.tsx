import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { getSources } from "@/lib/research/queries";
import { getMochilaList } from "@/lib/research/mochila";
import { SourcesLibrary } from "./SourcesLibrary";

export const metadata: Metadata = { title: "Fontes · AULORA Research" };

export default async function SourcesPage() {
  const user = await getCurrentUser();
  if (user.preview) return <SourcesLibrary sources={[]} materials={[]} available preview />;
  const [{ sources, available }, materials] = await Promise.all([getSources(), getMochilaList()]);
  return <SourcesLibrary sources={sources} materials={materials} available={available} preview={false} />;
}
