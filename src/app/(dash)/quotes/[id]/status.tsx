"use client";

import { useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { setQuoteStatusAction } from "@/app/actions/quotes";
import { useToast } from "@/components/toast-provider";
import { QUOTE_STATUSES, type Quote, type QuoteStatus as Status } from "@/lib/types";

/**
 * Where a quotation stands.
 *
 * Sending sets it to Sent by itself; this is for what happens afterwards —
 * the customer agreed, or they did not.
 */
export default function QuoteStatus({ quote }: { quote: Quote }) {
  const router = useRouter();
  const { notify, dismiss } = useToast();
  const [busy, start] = useTransition();

  const move = (status: Status) =>
    start(async () => {
      dismiss();
      const fallback = "Could not confirm the quotation status was updated. Refresh before trying again.";
      try {
        const res = await setQuoteStatusAction(quote.id, status);
        if (!res || typeof res !== "object") {
          notify(fallback);
        } else if ("error" in res) {
          notify(typeof res.error === "string" && res.error ? res.error : fallback);
        } else if (res.quote?.id !== quote.id || res.quote.status !== status) {
          notify(fallback);
        } else {
          router.refresh();
        }
      } catch (e) {
        unstable_rethrow(e);
        notify(fallback);
      }
    });

  return (
    <div className="card">
      <h2>Where it stands</h2>

      <div className="seg" style={{ flexWrap: "wrap" }}>
        {QUOTE_STATUSES.map((s) => (
          <button
            key={s.key}
            type="button"
            className={`seg__btn${quote.status === s.key ? " is-on" : ""}`}
            title={s.note}
            disabled={busy || quote.status === s.key}
            onClick={() => move(s.key)}
          >
            {s.label}
          </button>
        ))}
      </div>
    </div>
  );
}
