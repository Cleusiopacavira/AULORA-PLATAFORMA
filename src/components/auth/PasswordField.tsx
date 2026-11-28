"use client";

import { useState } from "react";
import { PASSWORD_MIN_LENGTH, evaluatePassword } from "@/lib/auth/validation";
import { Icon } from "@/components/ui/Icon";
import { FieldError, inputBase, inputErr, inputOk } from "./TextField";

type PasswordFieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  autoComplete: "new-password" | "current-password";
  /** Barra de força (0-4). */
  showStrength?: boolean;
  /** Lista dos requisitos mínimos, atualizada enquanto se escreve. */
  showRequirements?: boolean;
  error?: string;
  /** Mensagem positiva (ex.: "As palavras-passe coincidem"). */
  success?: string;
};

const BAR_COLORS = ["bg-red-400", "bg-orange-400", "bg-amber-400", "bg-eletrico-claro", "bg-eletrico"];

export function PasswordField({
  id,
  label,
  value,
  onChange,
  onBlur,
  placeholder,
  autoComplete,
  showStrength = false,
  showRequirements = false,
  error,
  success,
}: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const strength = evaluatePassword(value);

  const requirements = [
    { label: `Pelo menos ${PASSWORD_MIN_LENGTH} caracteres`, met: value.length >= PASSWORD_MIN_LENGTH },
    { label: "Uma letra", met: /[A-Za-z]/.test(value) },
    { label: "Um número", met: /\d/.test(value) },
  ];

  const describedBy =
    [error && `${id}-error`, showRequirements && `${id}-requirements`].filter(Boolean).join(" ") ||
    undefined;

  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-sm font-medium text-noite">
        {label}
      </label>

      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required
          autoComplete={autoComplete}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          placeholder={placeholder}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={`${inputBase} pr-12 ${error ? inputErr : inputOk}`}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? "Esconder palavra-passe" : "Mostrar palavra-passe"}
          aria-pressed={visible}
          className="absolute inset-y-0 right-1.5 my-1.5 flex w-9 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-noite"
        >
          <Icon name={visible ? "eyeOff" : "eye"} size={18} />
        </button>
      </div>

      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}

      {!error && success && (
        <p className="mt-2 flex items-center gap-1.5 text-[13px] text-eletrico">
          <Icon name="check" size={14} strokeWidth={2.5} />
          {success}
        </p>
      )}

      {showStrength && value.length > 0 && (
        <div className="mt-3" aria-live="polite">
          <div className="flex gap-1">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`h-1 flex-1 rounded-full transition-colors ${
                  i < Math.max(strength.score, 1) ? BAR_COLORS[strength.score] : "bg-slate-200"
                }`}
              />
            ))}
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Força: <span className="font-medium text-noite">{strength.label}</span>
          </p>
        </div>
      )}

      {showRequirements && (
        <ul
          id={`${id}-requirements`}
          className="mt-3 flex flex-col gap-1.5 text-[13px] sm:flex-row sm:flex-wrap sm:gap-x-5"
        >
          {requirements.map((r) => (
            <li
              key={r.label}
              className={`flex items-center gap-1.5 transition-colors ${r.met ? "text-eletrico" : "text-slate-500"}`}
            >
              <Icon name={r.met ? "check" : "dot"} size={14} strokeWidth={2.5} className="shrink-0" />
              {r.label}
              <span className="sr-only">{r.met ? " — cumprido" : " — em falta"}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
