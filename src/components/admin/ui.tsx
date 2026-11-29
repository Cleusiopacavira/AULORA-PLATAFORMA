import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { TZ } from "@/lib/academic/constants";
import { ROLE_LABEL, type AdminRole } from "@/lib/admin/types";

const dateTimeFmt = new Intl.DateTimeFormat("pt-PT", {
  timeZone: TZ,
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});
const dateFmt = new Intl.DateTimeFormat("pt-PT", { timeZone: TZ, day: "numeric", month: "short", year: "numeric" });

export const formatDateTime = (iso: string | null) => (iso ? dateTimeFmt.format(new Date(iso)) : "—");
export const formatDate = (iso: string | null) => (iso ? dateFmt.format(new Date(iso)) : "—");

/** "há 5 min", "há 3 h", "há 2 dias" ou a data, para tempos recentes. */
export function relativeTime(iso: string | null, now: Date): string {
  if (!iso) return "Nunca";
  const diff = Math.max(0, now.getTime() - new Date(iso).getTime());
  const min = Math.round(diff / 60_000);
  if (min < 1) return "Agora mesmo";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d < 30) return `há ${d} ${d === 1 ? "dia" : "dias"}`;
  return formatDate(iso);
}

export const percent = (part: number, total: number) => (total > 0 ? Math.round((part / total) * 100) : 0);
export const number = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("pt-PT"));

export function initials(name: string | null, email: string) {
  const source = (name ?? "").trim() || email;
  const parts = source.split(/[\s.@_-]+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? parts[1][0] : "")).toUpperCase() || "?";
}

export function KpiCard({
  icon,
  label,
  value,
  detail,
  tone = "default",
}: {
  icon: IconName;
  label: string;
  value: string;
  detail?: ReactNode;
  tone?: "default" | "alert";
}) {
  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-slate-200/80">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone === "alert" ? "bg-red-50 text-red-600" : "bg-aurora-50 text-eletrico"}`}>
          <Icon name={icon} size={17} />
        </span>
      </div>
      <p className="mt-4 font-display text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      {detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}
    </div>
  );
}

const BADGE = {
  neutral: "bg-slate-100 text-slate-600",
  blue: "bg-aurora-50 text-eletrico",
  dark: "bg-noite text-white",
  green: "bg-emerald-50 text-emerald-700",
  amber: "bg-amber-50 text-amber-700",
  red: "bg-red-50 text-red-700",
};

export function Badge({ tone = "neutral", children }: { tone?: keyof typeof BADGE; children: ReactNode }) {
  return <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${BADGE[tone]}`}>{children}</span>;
}

export function UserBadges({ role, suspended, confirmed }: { role: AdminRole | null; suspended: boolean; confirmed: boolean }) {
  return (
    <span className="flex flex-wrap gap-1">
      {suspended && <Badge tone="red">Suspenso</Badge>}
      {role && <Badge tone="dark">{ROLE_LABEL[role]}</Badge>}
      {!confirmed && <Badge tone="amber">Por confirmar</Badge>}
      {confirmed && !suspended && !role && <Badge tone="green">Ativo</Badge>}
    </span>
  );
}

export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl bg-white ring-1 ring-slate-200/80 ${className}`}>
      {title && (
        <div className="flex items-center justify-between gap-4 px-5 pb-2 pt-5">
          <h2 className="text-base font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Pagination({ page, pages, href }: { page: number; pages: number; href: (p: number) => string }) {
  if (pages <= 1) return null;
  const link = "inline-flex h-9 items-center gap-1 rounded-lg px-3 text-sm font-medium ring-1 ring-inset ring-slate-200 transition hover:bg-nevoa";
  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm">
      <span className="text-slate-500">
        Página {page} de {pages}
      </span>
      <span className="flex gap-2">
        {page > 1 ? (
          <Link href={href(page - 1)} className={link}>
            <Icon name="chevronLeft" size={15} /> Anterior
          </Link>
        ) : null}
        {page < pages ? (
          <Link href={href(page + 1)} className={link}>
            Seguinte <Icon name="chevronRight" size={15} />
          </Link>
        ) : null}
      </span>
    </nav>
  );
}

export function ErrorState({ message }: { message: string }) {
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
      <Icon name="alert" size={16} className="mt-0.5 shrink-0" /> {message}
    </div>
  );
}
