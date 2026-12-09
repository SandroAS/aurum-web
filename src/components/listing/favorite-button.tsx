"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { HeartIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { useSession } from "@/hooks/use-session";
import { api } from "@/lib/api/browser";
import { errorMessage } from "@/lib/api/errors";
import { qk } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

/** Favorites set for the signed-in client (empty for anonymous/staff). */
export function useFavoriteIds() {
  const { data: user } = useSession();
  const q = useQuery({
    queryKey: qk.favorites,
    queryFn: () => api.me.favorites(),
    enabled: user?.role === "CLIENT",
    staleTime: 60_000,
  });
  return new Set((q.data?.data ?? []).map((l) => l.id));
}

export function FavoriteButton({ listingId, title, className, variant = "overlay" }: { listingId: string; title: string; className?: string; variant?: "overlay" | "inline" }) {
  const qc = useQueryClient();
  const router = useRouter();
  const { data: user } = useSession();
  const ids = useFavoriteIds();
  const active = ids.has(listingId);

  const m = useMutation({
    mutationFn: (next: boolean) => (next ? api.me.addFavorite(listingId) : api.me.removeFavorite(listingId)),
    onMutate: async (next) => {
      await qc.cancelQueries({ queryKey: qk.favorites });
      const prev = qc.getQueryData(qk.favorites);
      qc.setQueryData(qk.favorites, (old: { data: { id: string }[]; next_cursor: null } | undefined) => {
        const data = old?.data ?? [];
        return { next_cursor: null, data: next ? [...data, { id: listingId }] : data.filter((l) => l.id !== listingId) };
      });
      return { prev };
    },
    onError: (e, _v, ctx) => {
      qc.setQueryData(qk.favorites, ctx?.prev);
      toast.error(errorMessage(e));
    },
    onSuccess: (_d, next) => toast.success(next ? "Saved to favorites" : "Removed from favorites"),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.favorites }),
  });

  return (
    <button
      type="button"
      aria-pressed={active}
      aria-label={active ? `Remove ${title} from favorites` : `Save ${title} to favorites`}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!user) {
          router.push(`/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
          return;
        }
        if (user.role !== "CLIENT") {
          toast.info("Favorites are available for client accounts");
          return;
        }
        m.mutate(!active);
      }}
      className={cn(
        "inline-flex items-center justify-center rounded-full transition-all focus-visible:outline-2 focus-visible:outline-ring",
        variant === "overlay" ? "size-9 bg-black/30 text-white backdrop-blur-md hover:bg-black/50" : "size-10 border bg-card hover:bg-accent",
        className,
      )}
    >
      <HeartIcon className={cn("size-4 transition-transform", active && "scale-110 fill-gold text-gold")} />
    </button>
  );
}
