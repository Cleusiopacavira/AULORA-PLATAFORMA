import Link from "next/link";

/**
 * Símbolo AULORA: um A geométrico, sem barra, com a aurora (semicírculo) a nascer
 * sobre a linha de base. Grelha de 64 unidades.
 */
export const SYMBOL_PATHS = {
  a: "M32 0 64 67H50.6L32 27.8 13.4 67H0Z",
  sun: "M20 67a12 12 0 0 1 24 0Z",
};

type Tone = "light" | "dark" | "mono-light" | "mono-dark";

const TONES: Record<Tone, { a: string; sun: string; text: string }> = {
  // Fundo claro: A Azul Noite + aurora Azul Eléctrico
  light: { a: "#0B1B3F", sun: "#2F6BFF", text: "text-noite" },
  // Fundo escuro: A branco + aurora Eléctrico Claro
  dark: { a: "#FFFFFF", sun: "#4D82FF", text: "text-white" },
  // Monocromáticas
  "mono-light": { a: "#0B1B3F", sun: "#0B1B3F", text: "text-noite" },
  "mono-dark": { a: "#FFFFFF", sun: "#FFFFFF", text: "text-white" },
};

export function BrandMark({
  tone = "light",
  className = "h-6 w-auto",
  title,
}: {
  tone?: Tone;
  className?: string;
  title?: string;
}) {
  const c = TONES[tone];
  return (
    <svg
      viewBox="0 0 64 67"
      className={className}
      role={title ? "img" : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
      focusable="false"
    >
      <path d={SYMBOL_PATHS.a} fill={c.a} />
      <path d={SYMBOL_PATHS.sun} fill={c.sun} />
    </svg>
  );
}

type LogoProps = {
  href?: string;
  tone?: Tone;
  size?: "sm" | "md" | "lg";
  className?: string;
};

const SIZES = {
  sm: { mark: "h-[18px]", text: "text-[15px]", gap: "gap-2.5" },
  md: { mark: "h-[22px]", text: "text-lg", gap: "gap-3" },
  lg: { mark: "h-8", text: "text-2xl", gap: "gap-4" },
};

/** Versão horizontal: símbolo + nome (Sora semibold, espaçamento +14%). */
export function Logo({ href = "/", tone = "light", size = "md", className = "" }: LogoProps) {
  const s = SIZES[size];
  return (
    <Link
      href={href}
      aria-label="AULORA — início"
      className={`inline-flex items-center ${s.gap} ${className}`}
    >
      <BrandMark tone={tone} className={`${s.mark} w-auto shrink-0`} />
      <span
        className={`font-display font-semibold uppercase leading-none tracking-[0.14em] ${s.text} ${TONES[tone].text}`}
      >
        Aulora
      </span>
    </Link>
  );
}
