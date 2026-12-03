"use client";

import { useTransition } from "react";
import { unstable_rethrow, useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { deleteOrganizationAction } from "@/app/actions/organizations";
import { deleteQuoteAction } from "@/app/actions/quotes";
import { deleteInvoiceAction } from "@/app/actions/invoices";
import { deleteReceiptAction } from "@/app/actions/receipts";
import { deleteCatalogueAction } from "@/app/actions/catalogue";
import { deleteDealAction } from "@/app/actions/deals";
import { useToast } from "@/components/toast-provider";

type Kind = "organization" | "quote" | "invoice" | "receipt" | "catalogue" | "deal";

export default function DeleteDocument({
  kind,
  id,
  what,
  redirectTo,
  label = "Delete",
}: {
  kind: Kind;
  id: number;
  what: string;
  redirectTo?: string;
  label?: string;
}) {
  const router = useRouter();
  const { notify, dismiss } = useToast();
  const [busy, start] = useTransition();

  function run() {
    if (busy || !window.confirm(`Delete ${what}? This cannot be undone.`)) return;
    start(async () => {
      dismiss();
      const fallback = `Could not confirm that ${what} was deleted. Refresh the list before trying again.`;
      try {
        const res =
          kind === "organization"
            ? await deleteOrganizationAction(id)
            : kind === "quote"
              ? await deleteQuoteAction(id)
              : kind === "invoice"
                ? await deleteInvoiceAction(id)
                : kind === "receipt"
                  ? await deleteReceiptAction(id)
                  : kind === "deal"
                    ? await deleteDealAction(id)
                    : await deleteCatalogueAction(id);

        if (!res || typeof res !== "object") {
          notify(fallback);
        } else if ("error" in res) {
          notify(typeof res.error === "string" && res.error ? res.error : fallback);
        } else if (!("ok" in res) || res.ok !== true) {
          notify(fallback);
        } else {
          notify(`${what} deleted.`, "success");
          if (redirectTo) router.replace(redirectTo);
          else router.refresh();
        }
      } catch (e) {
        unstable_rethrow(e);
        notify(fallback);
      }
    });
  }

  return (
    <button
      type="button"
      className="btn danger"
      onClick={run}
      disabled={busy}
      aria-label={`Delete ${what}`}
      aria-busy={busy}
    >
      <Trash2 className="size-3" aria-hidden="true" /> {busy ? "Deleting…" : label}
    </button>
  );
}
