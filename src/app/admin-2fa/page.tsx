import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { TwoFactor } from "./TwoFactor";

export const metadata: Metadata = { title: "Verificação em dois passos", robots: { index: false, follow: false } };

/* Verificação em dois passos dos administradores (app autenticadora). Só para admins. */
export default function AdminTwoFactorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-nevoa" />}>
      <Gate />
    </Suspense>
  );
}

async function Gate() {
  await connection();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) redirect("/login?next=/admin");
  const { data: isAdmin } = await supabase.rpc("is_admin");
  if (isAdmin !== true) notFound();
  return <TwoFactor email={auth.user.email ?? ""} />;
}
