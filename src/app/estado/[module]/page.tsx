import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Logo } from "@/components/ui/Logo";
import { ModuleOffline } from "@/components/dashboard/ModuleOffline";
import { MODULE_KEYS, getAppSettings, type ModuleKey } from "@/lib/settings";

/* Página de um módulo em pausa, tal como os estudantes a veem (link "ver o que os estudantes veem" do admin). */

export const metadata: Metadata = { title: "Estado do módulo", robots: { index: false, follow: false } };

export default function ModuleStatusPage({ params }: PageProps<"/estado/[module]">) {
  return (
    <main className="min-h-screen bg-nevoa px-5 py-10">
      <div className="mx-auto mb-6 flex max-w-2xl items-center justify-between">
        <Logo />
        <Link href="/estado" className="text-sm font-semibold text-eletrico hover:underline">
          Estado de todos os módulos
        </Link>
      </div>
      <Suspense fallback={<div className="mx-auto h-96 max-w-2xl animate-pulse rounded-3xl bg-white" />}>
        <Content params={params} />
      </Suspense>
    </main>
  );
}

async function Content({ params }: { params: Promise<{ module: string }> }) {
  await connection();
  const { module } = await params;
  if (!(MODULE_KEYS as string[]).includes(module)) notFound();
  const key = module as ModuleKey;
  const settings = await getAppSettings();
  return (
    <ModuleOffline
      module={key}
      notice={settings.moduleNotices[key]}
      available={MODULE_KEYS.filter((k) => settings.modules[k])}
      preview={settings.modules[key]}
    />
  );
}
