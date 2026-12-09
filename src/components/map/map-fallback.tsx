import { MapIcon } from "lucide-react";
import { cn } from "@/lib/utils";

export function MapFallback({ className, message = "The interactive map isn't available in this browser." }: { className?: string; message?: string }) {
  return (
    <div className={cn("flex h-full min-h-48 flex-col items-center justify-center gap-2 bg-muted/60 p-6 text-center", className)}>
      <MapIcon className="size-6 text-muted-foreground" aria-hidden />
      <p className="max-w-xs text-sm text-muted-foreground">{message}</p>
    </div>
  );
}

export function MapSkeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn("h-full min-h-48 animate-pulse bg-muted", className)} />;
}
