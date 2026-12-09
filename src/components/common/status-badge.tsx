import { Badge } from "@/components/ui/badge";
import type { Tone } from "@/lib/labels";

export function StatusBadge<K extends string>({ map, value, className }: { map: Record<K, { label: string; tone: Tone }>; value: K; className?: string }) {
  const entry = map[value] ?? { label: value, tone: "outline" as Tone };
  return (
    <Badge variant={entry.tone} className={className}>
      {entry.label}
    </Badge>
  );
}
