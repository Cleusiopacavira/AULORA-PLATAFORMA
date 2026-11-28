import { Logo } from "@/components/ui/Logo";
import type { ReactNode } from "react";

type AuthCardProps = {
  eyebrow: string;
  title: string;
  description?: ReactNode;
  children: ReactNode;
};

export function AuthCard({ eyebrow, title, description, children }: AuthCardProps) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-nevoa px-5 py-12">
      <div className="w-full max-w-md rounded-3xl border border-slate-100 bg-white p-8 shadow-xl shadow-slate-200/50 sm:p-10">
        <Logo />

        <div className="mt-10">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-eletrico">
            {eyebrow}
          </p>
          <h1 className="mt-3 text-3xl font-semibold tracking-tight text-noite">
            {title}
          </h1>
          {description && (
            <div className="mt-3 text-sm leading-6 text-slate-500">{description}</div>
          )}
        </div>

        <div className="mt-8">{children}</div>
      </div>
    </main>
  );
}
