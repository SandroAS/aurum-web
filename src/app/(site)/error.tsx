"use client";

import { ErrorState } from "@/components/common/error-state";

export default function SiteError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container-page py-40">
      <ErrorState error={error} onRetry={reset} />
    </div>
  );
}
