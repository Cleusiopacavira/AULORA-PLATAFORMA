import { Suspense } from "react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/supabase/user";
import { createClient } from "@/lib/supabase/server";
import { OnboardingFlow } from "./OnboardingFlow";
import { INSTITUTIONS, SUBJECT_SUGGESTIONS } from "./constants";
import { getAppSettings } from "@/lib/settings";

export const metadata: Metadata = {
  title: "Configurar a tua conta",
  robots: { index: false, follow: false },
};

export default function OnboardingPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-nevoa" />}>
      <Onboarding />
    </Suspense>
  );
}

async function Onboarding() {
  const user = await getCurrentUser(); // sem sessão → login
  if (user.onboarded && !user.preview) redirect("/dashboard");

  // Pré-preenche com o que já existir (ex.: alguém que criou disciplinas antes do onboarding existir).
  let institution = "";
  let subjects: string[] = [];
  if (!user.preview) {
    const supabase = await createClient();
    const [profile, subs] = await Promise.all([
      supabase.from("profiles").select("institution").eq("id", user.id).maybeSingle(),
      supabase.from("subjects").select("name").order("name"),
    ]);
    institution = (profile.data?.institution as string | null) ?? "";
    subjects = (subs.data ?? []).map((s) => String(s.name));
  }

  const { catalog } = await getAppSettings();
  return (
    <OnboardingFlow
      firstName={user.displayName.split(" ")[0] || "Estudante"}
      preview={user.preview}
      initialInstitution={institution}
      existingSubjects={subjects}
      institutions={catalog.institutions ?? INSTITUTIONS}
      subjectSuggestions={catalog.subjects ?? SUBJECT_SUGGESTIONS}
    />
  );
}
