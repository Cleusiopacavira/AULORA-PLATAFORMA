import type { InputHTMLAttributes } from "react";
import { Icon } from "@/components/ui/Icon";

export const inputBase =
  "h-12 w-full rounded-xl border bg-white px-4 text-[15px] text-noite outline-none transition placeholder:text-slate-400 focus:ring-4";
export const inputOk = "border-slate-200 hover:border-slate-300 focus:border-eletrico focus:ring-eletrico/15";
export const inputErr = "border-red-300 focus:border-red-400 focus:ring-red-100";

type TextFieldProps = {
  id: string;
  label: string;
  error?: string;
  hint?: string;
} & Omit<InputHTMLAttributes<HTMLInputElement>, "id">;

export function FieldError({ id, children }: { id: string; children: string }) {
  return (
    <p id={id} className="mt-2 flex items-center gap-1.5 text-[13px] text-red-600">
      <Icon name="alert" size={14} className="shrink-0" />
      {children}
    </p>
  );
}

export function TextField({ id, label, error, hint, className = "", ...props }: TextFieldProps) {
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-noite">
        {label}
      </label>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={`${inputBase} ${error ? inputErr : inputOk} ${className}`}
        {...props}
      />
      {error ? (
        <FieldError id={`${id}-error`}>{error}</FieldError>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="mt-2 text-[13px] text-slate-500">
            {hint}
          </p>
        )
      )}
    </div>
  );
}
