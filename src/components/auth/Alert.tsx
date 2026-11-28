import type { ReactNode } from "react";

type AlertProps = {
  variant: "error" | "success" | "info";
  children: ReactNode;
};

const styles = {
  error: "bg-red-50 text-red-600",
  success: "bg-emerald-50 text-emerald-700",
  info: "bg-sky-50 text-eletrico-escuro",
} as const;

export function Alert({ variant, children }: AlertProps) {
  return (
    <p
      role={variant === "error" ? "alert" : "status"}
      className={`rounded-xl p-3 text-sm ${styles[variant]}`}
    >
      {children}
    </p>
  );
}
