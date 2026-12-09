"use client";

import { usePathname, useRouter } from "next/navigation";
import { toast } from "sonner";
import { useSession } from "@/hooks/use-session";

/** Gate for client-only actions: anonymous → /login?next=…, staff → friendly notice. */
export function useRequireClient() {
  const { data: user } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  return {
    user,
    ensure(action = "continue") {
      if (!user) {
        router.push(`/login?next=${encodeURIComponent(pathname)}`);
        return false;
      }
      if (user.role !== "CLIENT") {
        toast.info(`Sign in with a client account to ${action}`, { description: "Try the demo buyer: client@aurum.dev" });
        return false;
      }
      return true;
    },
  };
}
