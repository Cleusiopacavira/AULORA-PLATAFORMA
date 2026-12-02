import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { getSubjects } from "@/lib/academic/queries";
import { kindOfMime } from "@/lib/mochila/files";
import { signedUrls } from "@/lib/mochila/storage";
import { MochilaBoard, type Material } from "./MochilaBoard";
import { getAppSettings } from "@/lib/settings";

export const metadata: Metadata = { title: "Mochila" };

const DEMO: Material[] = [
  { id: "00000000-0000-4000-8000-0000000f0001", name: "Cálculo II — resumo do capítulo 3.pdf", subject_id: null, mime_type: "application/pdf", size_bytes: 2_400_000, notes: "Derivadas parciais", created_at: "2026-11-27T10:00:00Z", thumb: null },
  { id: "00000000-0000-4000-8000-0000000f0002", name: "Quadro aula 12.jpg", subject_id: null, mime_type: "image/jpeg", size_bytes: 820_000, notes: null, created_at: "2026-11-26T15:30:00Z", thumb: null },
  { id: "00000000-0000-4000-8000-0000000f0003", name: "Slides — Mecânica.pptx", subject_id: null, mime_type: "application/vnd.openxmlformats-officedocument.presentationml.presentation", size_bytes: 6_100_000, notes: null, created_at: "2026-11-20T09:00:00Z", thumb: null },
];

export default async function MochilaPage() {
  const user = await getCurrentUser();

  if (user.preview) {
    return <MochilaBoard materials={DEMO} subjects={[]} available preview />;
  }

  const supabase = await createClient();
  const [list, subjects, settings] = await Promise.all([
    supabase
      .from("materials")
      .select("*") // inclui storage_backend (SQL 11) quando existir
      .eq("uploaded", true)
      .order("created_at", { ascending: false })
      .limit(1000),
    getSubjects(),
    getAppSettings(),
  ]);

  const rows = list.data ?? [];
  // Miniaturas das imagens (links temporários de 1 hora).
  const images = rows
    .filter((m) => kindOfMime(m.mime_type) === "image" && !/hei[cf]$/.test(m.mime_type))
    .slice(0, 60)
    .map((m) => ({ backend: (m.storage_backend === "s3" ? "s3" : "supabase") as "s3" | "supabase", path: m.storage_path as string }));
  const thumbs = await signedUrls(images);

  const materials: Material[] = rows.map((m) => ({
    id: m.id,
    name: m.name,
    subject_id: m.subject_id,
    mime_type: m.mime_type,
    size_bytes: Number(m.size_bytes),
    notes: m.notes,
    created_at: m.created_at,
    thumb: thumbs.get(m.storage_path as string) ?? null,
  }));

  return (
    <MochilaBoard
      materials={materials}
      subjects={subjects.map((s) => ({ id: s.id, name: s.name, color: s.color }))}
      available={!list.error}
      preview={false}
      quotaBytes={settings.limits.mochilaQuotaMb * 1024 * 1024}
    />
  );
}
