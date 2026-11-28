export const PASSWORD_MIN_LENGTH = 8;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && EMAIL_REGEX.test(email);
}

export function normalizeFullName(name: string): string {
  return name.trim().replace(/\s+/g, " ");
}

export function isValidFullName(name: string): boolean {
  const normalized = normalizeFullName(name);
  return normalized.length >= 3 && normalized.length <= 100;
}

export type PasswordStrength = {
  score: 0 | 1 | 2 | 3 | 4;
  label: "Muito fraca" | "Fraca" | "Razoável" | "Boa" | "Forte";
  /** Problemas que impedem a palavra-passe de ser aceite. */
  errors: string[];
};

/**
 * Requisitos mínimos: 8+ caracteres, letras e números.
 * A pontuação (0-4) serve apenas para feedback visual.
 */
export function evaluatePassword(password: string): PasswordStrength {
  const errors: string[] = [];

  if (password.length < PASSWORD_MIN_LENGTH) {
    errors.push(`Usa pelo menos ${PASSWORD_MIN_LENGTH} caracteres.`);
  }
  if (!/[A-Za-z]/.test(password)) {
    errors.push("Inclui pelo menos uma letra.");
  }
  if (!/\d/.test(password)) {
    errors.push("Inclui pelo menos um número.");
  }
  if (password.length > 72) {
    errors.push("A palavra-passe não pode ter mais de 72 caracteres.");
  }

  let points = 0;
  if (password.length >= PASSWORD_MIN_LENGTH) points++;
  if (password.length >= 12) points++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points++;
  if (/\d/.test(password) && /[A-Za-z]/.test(password)) points++;
  if (/[^A-Za-z0-9]/.test(password)) points++;

  const score = Math.min(4, Math.max(0, points - (errors.length ? 1 : 0))) as
    | 0
    | 1
    | 2
    | 3
    | 4;

  const labels = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"] as const;

  return { score, label: labels[score], errors };
}
