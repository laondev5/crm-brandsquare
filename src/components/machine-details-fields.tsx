"use client";

import { useState } from "react";
import { addDocumentLineToCatalogueAction } from "@/app/actions/catalogue";
import type { CatalogueItem } from "@/lib/types";

/**
 * The words about a machine live in their own section, not in the pricing
 * table. One card per line, in the same order as the line items, so each
 * `item_*` field lines up with its `item_description` when the server action
 * reads the form back.
 */
export interface MachineDetailRow {
  key: string;
  /** The machine as it appears in the pricing table. */
  label: string;
  machine_description: string;
  suitable_for: string;
  included: string;
  specs: string;
  breakdown_url: string;
  product_video_url: string;
  /** What the machine costs on this document, so the catalogue record starts
   *  with a real figure instead of an empty one. */
  price?: string;
  currency?: string;
}

type Field = "machine_description" | "suitable_for" | "included" | "specs" | "breakdown_url" | "product_video_url";

/** Rendered in the same order for every row, filled or blank, so the columns
 *  the action reads back stay aligned with the lines above them. */
const FIELDS: { name: string; key: Field; label: string; hint?: string; rows?: number; url?: boolean; ph: string }[] = [
  {
    key: "machine_description",
    name: "item_machine_description",
    label: "Description",
    rows: 3,
    ph: "What this machine does, in the words the customer should read.",
  },
  {
    key: "suitable_for",
    name: "item_suitable_for",
    label: "Suitable for",
    rows: 2,
    ph: "Commercial flour production, bakeries, animal feed…",
  },
  {
    key: "included",
    name: "item_included",
    label: "What is included — one per line",
    rows: 4,
    ph: "Full automatic bagging and stitching unit\nSewing machine with spare needles\nInstallation and commissioning\nOperator training on site\n1-year warranty and spare parts kit",
  },
  {
    key: "specs",
    name: "item_specs",
    label: "Key specifications — one per line",
    rows: 4,
    ph: "Capacity: 2 TPH\nPower: 40 kW\nFinished product: 12–15% broken",
  },
  {
    key: "breakdown_url",
    name: "item_breakdown_url",
    label: "Full machine breakdown",
    url: true,
    ph: "https://brandsquare.ng/breakdowns/2tpr-500",
  },
  {
    key: "product_video_url",
    name: "item_product_video_url",
    label: "Product video",
    url: true,
    ph: "https://youtube.com/watch?v=…",
  },
];

export default function MachineDetailsFields({
  rows,
  canEdit,
  onChange,
}: {
  rows: MachineDetailRow[];
  canEdit: boolean;
  onChange: (index: number, patch: Partial<Pick<MachineDetailRow, Field>>) => void;
}) {
  const filled = rows.filter((row) => row.label.trim()).length;

  return (
    <div className="machine-details">
      <p className="doc-form__hint">
        {filled
          ? "One block per machine, printed after the pricing table. Copied from the catalogue when you added the line; edit freely here. Empty blocks are left off the document."
          : "Add a machine in Line items first. When you add one from the catalogue its description and suitable-for arrive here automatically."}
      </p>

      {rows.map((row, i) => {
        const label = row.label.split("\n")[0].trim();
        if (!label) {
          return (
            <div className="machine-details__blank" key={row.key}>
              {FIELDS.map((field) => (
                <input key={field.name} type="hidden" name={field.name} value="" readOnly />
              ))}
              Line {i + 1} — no machine yet
            </div>
          );
        }

        return (
          <section className="machine-details__card" key={row.key} aria-label={`Machine details for ${label}`}>
            <header className="machine-details__title">
              <span className="machine-details__no">{i + 1}</span>
              <strong>{label}</strong>
            </header>
            {FIELDS.map((field) => (
              <label className="f" key={field.name}>
                <span>{field.label}</span>
                {field.url ? (
                  <input
                    type="url"
                    name={field.name}
                    readOnly={!canEdit}
                    value={row[field.key]}
                    onChange={(e) => onChange(i, { [field.key]: e.target.value } as Partial<Pick<MachineDetailRow, Field>>)}
                    placeholder={field.ph}
                  />
                ) : (
                  <textarea
                    name={field.name}
                    rows={field.rows}
                    readOnly={!canEdit}
                    value={row[field.key]}
                    onChange={(e) => onChange(i, { [field.key]: e.target.value } as Partial<Pick<MachineDetailRow, Field>>)}
                    placeholder={field.ph}
                  />
                )}
              </label>
            ))}
            {canEdit && <AddToCatalogue row={row} />}
          </section>
        );
      })}
    </div>
  );
}

/**
 * Hand the machine on this line to the catalogue.
 *
 * The check for "already there" is the plugin's -- it compares the model, then
 * the name, so the same mill does not end up listed twice under two quotations.
 * The answer says which of the two happened, and the line is never left
 * wondering whether it worked.
 */
function AddToCatalogue({ row }: { row: MachineDetailRow }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; itemId?: number; bad?: boolean } | null>(null);

  const name = row.label.split("\n")[0].trim();
  const modelLine = row.label.split("\n").slice(1).find((l) => /^model\b/i.test(l)) || "";
  const model = modelLine.replace(/^model\s*(number)?\s*[:\-]?\s*/i, "").trim();

  async function add() {
    if (busy) return;
    setBusy(true);
    setResult(null);
    const res = await addDocumentLineToCatalogueAction({
      name,
      model,
      description: row.machine_description,
      suitable_for: row.suitable_for,
      included: row.included,
      specs: row.specs,
      breakdown_url: row.breakdown_url,
      product_video_url: row.product_video_url,
      price: row.price,
      currency: row.currency,
    }).catch(() => ({ error: "Could not reach the catalogue. Nothing was changed — try again." }));
    setBusy(false);
    if ("error" in res) setResult({ text: res.error, bad: true });
    else if (res.existing)
      setResult({
        itemId: res.item.id,
        text: `${res.item.name}${res.item.model ? ` (${res.item.model})` : ""} was already in the catalogue, so nothing was added.`,
      });
    else setResult({ itemId: res.item.id, text: `Added ${res.item.name} to the catalogue.` });
  }

  return (
    <div className="machine-details__catalogue">
      <button type="button" className="btn ghost sm" disabled={busy} onClick={add}>
        {busy ? "Checking catalogue…" : "Add to catalogue"}
      </button>
      {result && (
        <p role="status" className={result.bad ? "doc-form__hint doc-form__hint--bad" : "doc-form__hint"}>
          {result.text}
          {!!result.itemId && (
            <a
              className="underline"
              style={{ marginLeft: 4 }}
              href={`/catalogue/${result.itemId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open it
            </a>
          )}
        </p>
      )}
    </div>
  );
}
