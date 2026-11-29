import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { getAppSettings } from "@/lib/settings";
import { Logo } from "@/components/ui/Logo";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = {
  title: "Criar conta gratuita",
  description:
    "Cria a tua conta gratuita na AULORA: planner, tarefas, notas e um assistente de estudo com IA para estudantes universitários.",
  alternates: { canonical: "/register" },
  openGraph: { url: "/register" },
};

export default function RegisterPage() {
  return (
    <Suspense fallback={null}>
      <RegisterGate />
    </Suspense>
  );
}

/** Mostra o formulário, ou um aviso se o admin fechou os registos (Painel admin → Definições). */
async function RegisterGate() {
  const settings = await getAppSettings();
  if (settings.registrationsOpen) return <RegisterForm />;

  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa px-5 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center ring-1 ring-slate-200">
        <div className="flex justify-center">
          <Logo />
        </div>
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Registos temporariamente fechados</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Neste momento não estamos a aceitar novas contas. Volta a tentar dentro de alguns dias.
        </p>
        <div className="mt-8 flex flex-col gap-2">
          <Link href="/login" className="inline-flex h-11 items-center justify-center rounded-xl bg-noite text-sm font-semibold text-white transition hover:bg-noite-800">
            Já tenho conta
          </Link>
          <Link href="/" className="text-sm font-medium text-eletrico hover:underline">
            Voltar à página inicial
          </Link>
        </div>
      </div>
    </main>
  );
}
