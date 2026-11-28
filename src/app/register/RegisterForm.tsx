"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError } from "@/lib/auth/errors";
import {
  evaluatePassword,
  isValidEmail,
  isValidFullName,
  normalizeEmail,
  normalizeFullName,
} from "@/lib/auth/validation";
import { Alert } from "@/components/auth/Alert";
import { AuthSplitLayout } from "@/components/auth/AuthSplitLayout";
import { PasswordField } from "@/components/auth/PasswordField";
import { FieldError, TextField } from "@/components/auth/TextField";
import { Icon, type IconName } from "@/components/ui/Icon";

type FieldName = "fullName" | "email" | "password" | "confirmPassword" | "terms";

const FIELD_ORDER: FieldName[] = ["fullName", "email", "password", "confirmPassword", "terms"];

const BENEFITS: { icon: IconName; title: string; text: string }[] = [
  { icon: "calendar", title: "Planner académico", text: "Aulas, exames e entregas numa só vista." },
  { icon: "tasks", title: "Tarefas com prazos", text: "Sabe sempre o que fazer a seguir." },
  { icon: "chart", title: "Notas e médias", text: "Acompanha a tua evolução por disciplina." },
  { icon: "sparkles", title: "AULORA AI", text: "Apoio inteligente para estudar melhor." },
];

export function RegisterForm() {
  const router = useRouter();

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  const [touched, setTouched] = useState<Partial<Record<FieldName, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");

  const normalizedName = normalizeFullName(fullName);
  const normalizedEmail = normalizeEmail(email);

  const errors: Partial<Record<FieldName, string>> = {};
  if (!normalizedName) errors.fullName = "Indica o teu nome completo.";
  else if (!isValidFullName(normalizedName)) errors.fullName = "O nome deve ter entre 3 e 100 caracteres.";

  if (!normalizedEmail) errors.email = "Indica o teu email.";
  else if (!isValidEmail(normalizedEmail)) errors.email = "Este email não parece válido.";

  const passwordErrors = evaluatePassword(password).errors;
  if (!password) errors.password = "Cria uma palavra-passe.";
  else if (passwordErrors.length > 0) errors.password = passwordErrors[0];

  if (!confirmPassword) errors.confirmPassword = "Repete a palavra-passe.";
  else if (confirmPassword !== password) errors.confirmPassword = "As palavras-passe não coincidem.";

  if (!acceptedTerms) errors.terms = "Aceita os termos para continuar.";

  /** Só mostramos o erro depois de o campo perder o foco ou de se tentar submeter. */
  const visibleError = (field: FieldName) =>
    touched[field] || submitted ? errors[field] : undefined;

  const touch = (field: FieldName) => () => setTouched((t) => ({ ...t, [field]: true }));

  async function handleRegister(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (loading) return;

    setSubmitted(true);
    setServerError("");

    const firstInvalid = FIELD_ORDER.find((f) => errors[f]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setLoading(true);

    try {
      const supabase = createClient();

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: { full_name: normalizedName },
          emailRedirectTo: `${window.location.origin}/auth/callback`,
        },
      });

      if (signUpError) {
        setServerError(mapAuthError(signUpError));
        setLoading(false);
        return;
      }

      // Com a confirmação de email desativada, a sessão já existe.
      if (data.session) {
        router.replace("/dashboard");
      } else {
        // O Supabase não revela se o email já existe (proteção contra enumeração),
        // por isso o fluxo é sempre o mesmo e a página seguinte explica as opções.
        router.replace(`/verify-email?email=${encodeURIComponent(normalizedEmail)}`);
      }

      router.refresh();
    } catch (err) {
      setServerError(mapAuthError(err as Error));
      setLoading(false);
    }
  }

  const passwordsMatch = confirmPassword.length > 0 && confirmPassword === password;

  return (
    <AuthSplitLayout
      panel={{
        eyebrow: "Junta-te à AULORA",
        title: "Começa o semestre com tudo no lugar.",
        description: "Uma conta, todas as ferramentas para organizar a tua vida académica.",
        extra: (
          <ul className="mt-10 space-y-5">
            {BENEFITS.map((b) => (
              <li key={b.title} className="flex gap-4">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 text-eletrico-claro ring-1 ring-inset ring-white/10">
                  <Icon name={b.icon} size={18} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{b.title}</p>
                  <p className="mt-0.5 text-sm text-slate-400">{b.text}</p>
                </div>
              </li>
            ))}
          </ul>
        ),
      }}
      topRight={
        <>
          Já tens conta?{" "}
          <Link href="/login" className="font-semibold text-eletrico hover:underline">
            Entrar
          </Link>
        </>
      }
    >
      <div className="mb-8">
        <h2 className="text-3xl font-semibold tracking-tight text-noite">Cria a tua conta</h2>
        <p className="mt-2 text-[15px] text-slate-500">Gratuito. Demora menos de um minuto.</p>
      </div>

      <form onSubmit={handleRegister} className="space-y-5" noValidate>
        {serverError && <Alert variant="error">{serverError}</Alert>}

        <TextField
          id="fullName"
          label="Nome completo"
          type="text"
          autoComplete="name"
          placeholder="Ex.: Ana Silva"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          onBlur={touch("fullName")}
          error={visibleError("fullName")}
          required
        />

        <TextField
          id="email"
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          placeholder="nome@email.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onBlur={touch("email")}
          error={visibleError("email")}
          hint="Vais receber um código para confirmar este email."
          required
        />

        <PasswordField
          id="password"
          label="Palavra-passe"
          autoComplete="new-password"
          placeholder="Cria uma palavra-passe segura"
          value={password}
          onChange={setPassword}
          onBlur={touch("password")}
          error={visibleError("password")}
          showRequirements
        />

        <PasswordField
          id="confirmPassword"
          label="Confirmar palavra-passe"
          autoComplete="new-password"
          placeholder="Repete a palavra-passe"
          value={confirmPassword}
          onChange={setConfirmPassword}
          onBlur={touch("confirmPassword")}
          error={visibleError("confirmPassword")}
          success={passwordsMatch ? "As palavras-passe coincidem." : undefined}
        />

        <div>
          <label className="flex cursor-pointer items-start gap-3 text-sm leading-6 text-slate-600">
            <input
              id="terms"
              type="checkbox"
              checked={acceptedTerms}
              onChange={(e) => {
                setAcceptedTerms(e.target.checked);
                setTouched((t) => ({ ...t, terms: true }));
              }}
              aria-invalid={visibleError("terms") ? true : undefined}
              aria-describedby={visibleError("terms") ? "terms-error" : undefined}
              className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded border-slate-300 accent-eletrico"
            />
            <span>Li e aceito os termos de utilização e a política de privacidade da AULORA.</span>
          </label>
          {visibleError("terms") && <FieldError id="terms-error">{errors.terms!}</FieldError>}
        </div>

        <button
          type="submit"
          disabled={loading}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-eletrico text-[15px] font-semibold text-white transition hover:bg-eletrico-escuro focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-eletrico/25 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {loading ? (
            <>
              <span
                aria-hidden
                className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
              />
              A criar conta...
            </>
          ) : (
            <>
              Criar conta
              <Icon name="arrowRight" size={16} />
            </>
          )}
        </button>

        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
          <Icon name="shield" size={14} className="text-slate-400" />
          Os teus dados académicos são privados e só tu os vês.
        </p>
      </form>
    </AuthSplitLayout>
  );
}
