import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = {
  title: "Entrar",
  description: "Entra na tua conta AULORA e continua a organizar aulas, prazos, tarefas e notas.",
  alternates: { canonical: "/login" },
  openGraph: { url: "/login" },
};

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
