"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";

/** Ecrã mostrado a quem tem a conta suspensa (mesmo com uma sessão já aberta). */
export function SuspendedScreen({ reason }: { reason: string }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  async function logout() {
    setLeaving(true);
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-nevoa px-5 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center ring-1 ring-slate-200">
        <div className="flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto mt-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-red-600">
          <Icon name="alert" size={26} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">A tua conta está suspensa</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          Não podes usar a AULORA enquanto a conta estiver suspensa.
        </p>
        {reason && (
          <p className="mt-4 rounded-xl bg-nevoa px-4 py-3 text-left text-sm text-slate-700">
            <span className="font-semibold">Motivo:</span> {reason}
          </p>
        )}
        <p className="mt-4 text-xs leading-5 text-slate-400">Se achas que é um engano, contacta o suporte da AULORA.</p>
        <button
          type="button"
          onClick={logout}
          disabled={leaving}
          className="mt-8 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-noite text-sm font-semibold text-white transition hover:bg-noite-800 disabled:opacity-60"
        >
          <Icon name="logout" size={16} /> {leaving ? "A sair…" : "Terminar sessão"}
        </button>
      </div>
    </main>
  );
}
