import type { Metadata } from "next";
import { getCurrentUser } from "@/lib/supabase/user";
import { ProfileForms } from "./ProfileForms";

export const metadata: Metadata = { title: "Perfil" };

export default async function ProfilePage() {
  const user = await getCurrentUser();

  return (
    <>
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Perfil</h1>
        <p className="mt-2 text-sm text-slate-500">Gere os dados da tua conta e a tua segurança.</p>
      </div>

      <ProfileForms initialName={user.fullName} email={user.email} />
    </>
  );
}
