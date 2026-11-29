import { Suspense } from "react";
import type { Metadata } from "next";
import { VerifyEmailForm } from "./VerifyEmailForm";

export const metadata: Metadata = {
  title: "Confirmar email",
  robots: { index: false, follow: false },
};

// O formulário lê o email do URL (useSearchParams), por isso fica dentro de <Suspense>.
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailForm />
    </Suspense>
  );
}
