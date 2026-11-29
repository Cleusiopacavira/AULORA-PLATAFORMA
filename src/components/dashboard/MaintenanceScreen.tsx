import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";

/** Página mostrada aos estudantes quando o modo de manutenção está ligado (Painel admin → Definições). */
export function MaintenanceScreen({ message }: { message: string }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa px-5 py-12">
      <div className="w-full max-w-md rounded-3xl bg-white p-8 text-center ring-1 ring-slate-200">
        <div className="flex justify-center">
          <Logo />
        </div>
        <span className="mx-auto mt-8 flex h-14 w-14 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
          <Icon name="settings" size={26} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-tight">Estamos em manutenção</h1>
        <p className="mt-3 text-sm leading-6 text-slate-600">
          {message || "Estamos a melhorar a AULORA. Volta daqui a pouco — os teus dados estão seguros."}
        </p>
        <Link href="/" className="mt-8 inline-flex h-11 w-full items-center justify-center rounded-xl bg-noite text-sm font-semibold text-white transition hover:bg-noite-800">
          Voltar à página inicial
        </Link>
      </div>
    </main>
  );
}
