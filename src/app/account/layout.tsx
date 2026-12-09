import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { getSessionHint } from "@/lib/api/server";

export default async function Layout({ children }: { children: React.ReactNode }) {
  const user = await getSessionHint();
  if (!user) redirect("/login?next=/account");
  return (
    <AppShell area="account" user={user}>
      {children}
    </AppShell>
  );
}
