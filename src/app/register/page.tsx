import type { Metadata } from "next";
import { RegisterForm } from "./RegisterForm";

export const metadata: Metadata = {
  title: "Criar conta gratuita",
  description:
    "Cria a tua conta gratuita na AULORA: planner, tarefas, notas e um assistente de estudo com IA para estudantes universitários.",
  alternates: { canonical: "/register" },
  openGraph: { url: "/register" },
};

export default function RegisterPage() {
  return <RegisterForm />;
}
