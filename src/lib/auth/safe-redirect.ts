/**
 * Aceita apenas caminhos internos (ex.: "/dashboard") para evitar open redirect.
 * Rejeita URLs absolutas, "//host", barras invertidas e caracteres de controlo.
 */
export function sanitizeNext(
  value: string | null | undefined,
  fallback = "/dashboard"
): string {
  if (!value || typeof value !== "string") return fallback;

  if (/[\u0000-\u001f\u007f\\]/.test(value)) return fallback;
  if (!value.startsWith("/") || value.startsWith("//")) return fallback;

  try {
    const parsed = new URL(value, "http://aulora.local");
    if (parsed.origin !== "http://aulora.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
