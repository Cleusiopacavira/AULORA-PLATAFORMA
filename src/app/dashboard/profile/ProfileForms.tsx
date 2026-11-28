"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { mapAuthError } from "@/lib/auth/errors";
import {
  evaluatePassword,
  isValidFullName,
  normalizeFullName,
} from "@/lib/auth/validation";
import { Alert } from "@/components/auth/Alert";
import { PasswordField } from "@/components/auth/PasswordField";

type Feedback = { type: "error" | "success"; text: string } | null;

export function ProfileForms({
  initialName,
  email,
}: {
  initialName: string;
  email: string;
}) {
  const router = useRouter();

  // Nome
  const [name, setName] = useState(initialName);
  const [savingName, setSavingName] = useState(false);
  const [nameFeedback, setNameFeedback] = useState<Feedback>(null);

  // Palavra-passe
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordFeedback, setPasswordFeedback] = useState<Feedback>(null);

  async function handleName(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingName) return;
    setNameFeedback(null);

    const normalized = normalizeFullName(name);
    if (!isValidFullName(normalized)) {
      setNameFeedback({ type: "error", text: "Introduz o teu nome completo." });
      return;
    }

    setSavingName(true);

    const { error } = await createClient().auth.updateUser({
      data: { full_name: normalized },
    });

    setSavingName(false);

    if (error) {
      setNameFeedback({ type: "error", text: mapAuthError(error) });
      return;
    }

    setName(normalized);
    setNameFeedback({ type: "success", text: "Nome atualizado." });
    router.refresh();
  }

  async function handlePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (savingPassword) return;
    setPasswordFeedback(null);

    const strength = evaluatePassword(newPassword);
    if (strength.errors.length > 0) {
      setPasswordFeedback({ type: "error", text: strength.errors[0] });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordFeedback({ type: "error", text: "As palavras-passe não coincidem." });
      return;
    }
    if (newPassword === currentPassword) {
      setPasswordFeedback({
        type: "error",
        text: "A nova palavra-passe tem de ser diferente da atual.",
      });
      return;
    }

    setSavingPassword(true);
    const supabase = createClient();

    // Confirma a palavra-passe atual antes de permitir a alteração.
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email,
      password: currentPassword,
    });

    if (verifyError) {
      setSavingPassword(false);
      setPasswordFeedback({
        type: "error",
        text:
          verifyError.code === "invalid_credentials"
            ? "A palavra-passe atual está incorreta."
            : mapAuthError(verifyError),
      });
      return;
    }

    const { error } = await supabase.auth.updateUser({ password: newPassword });

    setSavingPassword(false);

    if (error) {
      setPasswordFeedback({ type: "error", text: mapAuthError(error) });
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordFeedback({ type: "success", text: "Palavra-passe alterada com sucesso." });
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <form
        onSubmit={handleName}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
        noValidate
      >
        <h2 className="font-bold">Dados pessoais</h2>

        <div>
          <label htmlFor="profileName" className="mb-2 block text-sm font-semibold">
            Nome completo
          </label>
          <input
            id="profileName"
            type="text"
            autoComplete="name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none transition focus:border-eletrico focus:ring-2 focus:ring-eletrico/10"
          />
        </div>

        <div>
          <label htmlFor="profileEmail" className="mb-2 block text-sm font-semibold">
            Email
          </label>
          <input
            id="profileEmail"
            type="email"
            value={email}
            readOnly
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-500"
          />
        </div>

        {nameFeedback && <Alert variant={nameFeedback.type}>{nameFeedback.text}</Alert>}

        <button
          type="submit"
          disabled={savingName}
          className="rounded-xl bg-eletrico px-5 py-3 text-sm font-bold text-white transition hover:bg-eletrico-escuro disabled:opacity-60"
        >
          {savingName ? "A guardar..." : "Guardar alterações"}
        </button>
      </form>

      <form
        onSubmit={handlePassword}
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6"
        noValidate
      >
        <h2 className="font-bold">Alterar palavra-passe</h2>

        <PasswordField
          id="currentPassword"
          label="Palavra-passe atual"
          autoComplete="current-password"
          value={currentPassword}
          onChange={setCurrentPassword}
        />

        <PasswordField
          id="newPassword"
          label="Nova palavra-passe"
          autoComplete="new-password"
          value={newPassword}
          onChange={setNewPassword}
          showStrength
        />

        <PasswordField
          id="confirmNewPassword"
          label="Confirmar nova palavra-passe"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={setConfirmPassword}
        />

        {passwordFeedback && (
          <Alert variant={passwordFeedback.type}>{passwordFeedback.text}</Alert>
        )}

        <button
          type="submit"
          disabled={savingPassword}
          className="rounded-xl bg-eletrico px-5 py-3 text-sm font-bold text-white transition hover:bg-eletrico-escuro disabled:opacity-60"
        >
          {savingPassword ? "A guardar..." : "Alterar palavra-passe"}
        </button>
      </form>
    </div>
  );
}
