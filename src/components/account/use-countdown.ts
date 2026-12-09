"use client";

import { useEffect, useState } from "react";

/** Human countdown to an ISO date ("1d 4h 12m"), ticking every 30s. */
export function useCountdown(iso: string | null | undefined) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!iso) return null;
  const ms = new Date(iso).getTime() - now;
  if (ms <= 0) return { expired: true, label: "Expired", urgent: true };
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor((ms % 86_400_000) / 3_600_000);
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return { expired: false, label: d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`, urgent: ms < 24 * 3_600_000 };
}
