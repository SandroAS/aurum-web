"use client";

import { ErrorState } from "@/components/common/error-state";

export default function RootError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="container-page py-32">
      <ErrorState error={error} onRetry={reset} />
    </div>
  );
}
