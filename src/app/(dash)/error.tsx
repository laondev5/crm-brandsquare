"use client";

import { useEffect } from "react";
import { useToast } from "@/components/toast-provider";

export default function DashboardError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const { notify, dismiss } = useToast();

  useEffect(() => {
    console.error(error);
    notify("This page could not be loaded. Try again, or use the navigation to open another page.");
    return dismiss;
  }, [error, notify, dismiss]);

  return (
    <section className="card">
      <h1>This page is temporarily unavailable</h1>
      <p>The rest of the CRM is still available. If you just saved a record, check its list before submitting it again.</p>
      {error.digest && <p>Support reference: {error.digest}</p>}
      <button type="button" className="btn" onClick={reset}>Try again</button>
    </section>
  );
}
