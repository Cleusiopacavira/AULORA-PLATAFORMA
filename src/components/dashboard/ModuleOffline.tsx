import Link from "next/link";
import { Icon } from "@/components/ui/Icon";
import { DOWNTIME_TEXT, etaText } from "@/lib/downtime";
import { MODULES } from "@/lib/admin/modules-meta";
import type { ModuleKey, ModuleNotice } from "@/lib/settings";

/**
 * Página que o estudante vê ao abrir um módulo desligado pelo admin: o motivo (manutenção ou
 * atualização), a mensagem da equipa, a previsão de regresso e o que pode usar entretanto.
 */
export function ModuleOffline({
  module,
  notice,
  available,
  preview = false,
}: {
  module: ModuleKey;
  notice: ModuleNotice | undefined;
  /** Módulos que continuam disponíveis (sugestões). */
  available: ModuleKey[];
  /** Pré-visualização do admin (o módulo pode estar ligado). */
  preview?: boolean;
}) {
  const meta = MODULES.find((m) => m.toggle === module);
  const kind = notice?.kind ?? "maintenance";
  const t = DOWNTIME_TEXT[kind];
  const name = meta?.label ?? "Este módulo";
  const eta = etaText(notice?.until ?? null);
  const alternatives = MODULES.filter((m) => m.toggle && m.toggle !== module && available.includes(m.toggle)).slice(0, 4);
  const essentials = MODULES.filter((m) => ["planner", "tasks", "subjects"].includes(m.key));

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {preview && (
        <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-center text-xs font-semibold text-amber-800">
          Pré-visualização — é isto que os estudantes veem quando o módulo está desligado.
        </p>
      )}
      <section className="overflow-hidden rounded-3xl bg-white ring-1 ring-slate-200/80">
        <div className={`px-6 py-8 text-center md:px-10 ${kind === "update" ? "bg-sky-50/60" : "bg-amber-50/50"}`}>
          <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-noite shadow-sm ring-1 ring-slate-200">
            <Icon name={meta?.icon ?? "layers"} size={26} />
            <span
              className={`absolute -bottom-1.5 -right-1.5 flex h-7 w-7 items-center justify-center rounded-full ring-4 ring-white ${kind === "update" ? "bg-sky-500" : "bg-amber-400"} text-white`}
              aria-hidden
            >
              <Icon name={kind === "update" ? "sparkles" : "settings"} size={14} />
            </span>
          </span>
          <span className={`mt-5 inline-flex rounded-full px-3 py-1 text-xs font-semibold ${kind === "update" ? "bg-sky-100 text-sky-800" : "bg-amber-100 text-amber-800"}`}>
            {t.badge}
          </span>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight">{t.title(name)}</h1>
          <p className="mx-auto mt-3 max-w-md text-sm leading-6 text-slate-600">{notice?.message?.trim() || t.fallback}</p>
          {eta && (
            <p className="mx-auto mt-4 inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-sm font-medium text-noite ring-1 ring-slate-200">
              <Icon name="clock" size={15} className="text-slate-400" /> {eta}
            </p>
          )}
        </div>
        <ul className="grid gap-px bg-slate-100 sm:grid-cols-3">
          {[
            ["shield", "Os teus dados estão seguros", "Nada foi apagado."],
            ["refresh", "Volta automaticamente", "Não precisas de fazer nada."],
            ["bell", "Vês no menu", "O selo sai do menu quando voltar."],
          ].map(([icon, title, text]) => (
            <li key={title} className="bg-white px-5 py-4">
              <Icon name={icon as "shield"} size={16} className="text-eletrico" />
              <p className="mt-2 text-sm font-semibold">{title}</p>
              <p className="text-xs text-slate-500">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
        <h2 className="text-sm font-semibold">Entretanto, podes continuar a estudar</h2>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2">
          {[...alternatives, ...essentials].slice(0, 6).map((m) => (
            <li key={m.key}>
              <Link href={m.href} className="group flex items-center gap-3 rounded-xl px-3 py-2.5 ring-1 ring-slate-200 transition hover:bg-nevoa">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-nevoa text-noite">
                  <Icon name={m.icon} size={16} />
                </span>
                <span className="flex-1 text-sm font-medium group-hover:text-eletrico">{m.label}</span>
                <Icon name="arrowRight" size={14} className="text-slate-300 group-hover:text-eletrico" />
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Estado de todos os módulos em{" "}
          <Link href="/estado" className="font-medium text-eletrico hover:underline">
            página de estado
          </Link>
          .
        </p>
      </section>
    </div>
  );
}
