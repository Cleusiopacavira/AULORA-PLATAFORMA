"use client";

import {
  useEffect,
  useRef,
  useState,
  useTransition,
  type ReactNode,
  type SelectHTMLAttributes,
  type InputHTMLAttributes,
  type TextareaHTMLAttributes,
} from "react";
import type { ActionResult } from "@/app/dashboard/actions";
import { Icon, type IconName } from "@/components/ui/Icon";

/* ---------- Estilos ---------- */

export const fieldClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-noite outline-none transition placeholder:text-slate-400 hover:border-slate-300 focus:border-eletrico focus:ring-4 focus:ring-eletrico/15";

const buttonBase =
  "inline-flex h-10 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 disabled:cursor-not-allowed disabled:opacity-60";

export const buttonStyles = {
  primary: `${buttonBase} bg-eletrico text-white hover:bg-eletrico-escuro focus-visible:ring-eletrico/25`,
  secondary: `${buttonBase} bg-white text-noite ring-1 ring-inset ring-slate-200 hover:bg-slate-50 focus-visible:ring-eletrico/15`,
  danger: `${buttonBase} bg-red-600 text-white hover:bg-red-700 focus-visible:ring-red-200`,
  ghost: `${buttonBase} text-slate-600 hover:bg-slate-100 hover:text-noite focus-visible:ring-eletrico/15`,
};

/* ---------- Ação com estado de envio e erro ---------- */

export function useAction() {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState("");

  function run(action: () => Promise<ActionResult>, onSuccess?: () => void) {
    setError("");
    startTransition(async () => {
      try {
        const result = await action();
        if (result.ok) onSuccess?.();
        else setError(result.error);
      } catch {
        setError("Sem ligação ao servidor. Tenta novamente.");
      }
    });
  }

  return { pending, error, setError, run };
}

/* ---------- Layout ---------- */

export function PageHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: IconName;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-aurora-50 text-eletrico">
        <Icon name={icon} size={22} />
      </span>
      <h2 className="mt-4 text-base font-semibold">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm leading-6 text-slate-500">{description}</p>
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function SubjectDot({ color, className = "" }: { color: string | null | undefined; className?: string }) {
  return (
    <span
      aria-hidden
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${className}`}
      style={{ backgroundColor: color ?? "#94A3B8" }}
    />
  );
}

/* ---------- Modal (diálogo nativo) ---------- */

export function Modal({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose(); // clique fora do painel
      }}
      aria-labelledby="modal-title"
      className="m-auto w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-white p-0 text-noite shadow-2xl backdrop:bg-tinta/50 backdrop:backdrop-blur-sm"
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-5">
            <div>
              <h2 id="modal-title" className="text-lg font-semibold">
                {title}
              </h2>
              {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="-mr-2 flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-noite"
            >
              <Icon name="plus" size={20} className="rotate-45" />
            </button>
          </div>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {footer && (
            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/60 px-6 py-4">
              {footer}
            </div>
          )}
        </div>
      )}
    </dialog>
  );
}

/* ---------- Campos ---------- */

export function Field({
  label,
  htmlFor,
  hint,
  children,
  className = "",
}: {
  label: string;
  htmlFor: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-noite">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1.5 text-xs text-slate-500">{hint}</p>}
    </div>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`${fieldClass} ${props.className ?? ""}`} />;
}

export function Select({ children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select {...props} className={`${fieldClass} appearance-none pr-9 ${props.className ?? ""}`}>
        {children}
      </select>
      <Icon
        name="chevronDown"
        size={16}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
      />
    </div>
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      rows={3}
      {...props}
      className={`${fieldClass} h-auto resize-y py-2.5 leading-6 ${props.className ?? ""}`}
    />
  );
}

export function FormError({ children }: { children: string }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
      <Icon name="alert" size={16} className="mt-0.5 shrink-0" />
      {children}
    </p>
  );
}

export function Spinner() {
  return <span aria-hidden className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />;
}

/* ---------- Apagar com confirmação ---------- */

export function DeleteButton({
  onConfirm,
  pending,
  label = "Apagar",
}: {
  onConfirm: () => void;
  pending: boolean;
  label?: string;
}) {
  const [confirming, setConfirming] = useState(false);

  if (!confirming) {
    return (
      <button type="button" onClick={() => setConfirming(true)} className={`${buttonStyles.ghost} mr-auto text-red-600 hover:bg-red-50 hover:text-red-700`}>
        {label}
      </button>
    );
  }

  return (
    <div className="mr-auto flex items-center gap-2">
      <span className="text-sm text-slate-600">Tens a certeza?</span>
      <button type="button" onClick={onConfirm} disabled={pending} className={buttonStyles.danger}>
        {pending ? <Spinner /> : "Sim, apagar"}
      </button>
      <button type="button" onClick={() => setConfirming(false)} className={buttonStyles.ghost}>
        Não
      </button>
    </div>
  );
}
