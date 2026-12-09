"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { SessionHint } from "@/lib/auth/session";
import { qk } from "@/lib/query-keys";

export function useSession(initial?: SessionHint | null) {
  return useQuery({
    queryKey: qk.session,
    queryFn: async () => {
      const res = await fetch("/api/auth/session", { cache: "no-store" });
      const json = (await res.json()) as { user: SessionHint | null };
      return json.user;
    },
    initialData: initial === undefined ? undefined : initial,
    staleTime: 60_000,
  });
}

export function useLogout() {
  const qc = useQueryClient();
  const router = useRouter();
  return async () => {
    await fetch("/api/auth/logout", { method: "POST" });
    qc.clear();
    router.push("/");
    router.refresh();
  };
}
