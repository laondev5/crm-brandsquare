"use client";

import { useState } from "react";
import { addDocumentLineToCatalogueAction } from "@/app/actions/catalogue";
import { money, readMoney } from "@/lib/types";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";

/**
 * The words about a machine live in their own section, not in the pricing
 * table. One card per line, in the same order as the line items, so each
 * `item_*` field lines up with its `item_description` when the server action
 * reads the form back.
 *
 * The card carries the same facts the catalogue form asks for, so a machine
 * that was typed by hand on a quotation — not copied from the catalogue — can
 * still be listed with one button afterwards. Name and model are what the
 * pricing table shows; category, description and links are printed below it;
 * image address and price are only for the catalogue entry.
 */
export interface MachineDetailRow {
  key: string;
  /** The machine as it appears in the pricing table; the first line is its name. */
  label: string;
  machine_model: string;
  machine_category: string;
  machine_image_url: string;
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

/** Fields kept on the document line itself. `label` is the line description,
 *  which is where the machine's name lives. */
export type MachinePatch = Partial<
  Pick<
    MachineDetailRow,
    | "label"
    | "machine_model"
    | "machine_category"
    | "machine_image_url"
    | "machine_description"
    | "suitable_for"
    | "included"
    | "specs"
    | "breakdown_url"
    | "product_video_url"
  >
>;

type Field = keyof MachinePatch & string;

/** What goes to the document, in the order the catalogue asks for it. */
const FIELDS: {
  key: Field;
  name: string;
  label: string;
  hint?: string;
  rows?: number;
  url?: boolean;
  ph: string;
}[] = [
  {
    key: "machine_model",
    name: "item_machine_model",
    label: "Model",
    ph: "GD-60B",
  },
  {
    key: "machine_category",
    name: "item_machine_category",
    label: "Category",
    ph: "Milling",
  },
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
    key: "specs",
    name: "item_specs",
    label: "Key specifications — one per line",
    rows: 4,
    ph: "Capacity: 2 TPH\nPower: 40 kW\nFinished product: 12–15% broken",
  },
  {
    key: "included",
    name: "item_included",
    label: "What is included — one per line",
    rows: 4,
    ph: "Full automatic bagging and stitching unit\nSewing machine with spare needles\nInstallation and commissioning\nOperator training on site\n1-year warranty and spare parts kit",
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
  {
    key: "machine_image_url",
    name: "item_machine_image_url",
    label: "Image address",
    url: true,
    ph: "https://brandsquare.ng/wp-content/uploads/…jpg",
  },
];

/** Every field that has a named input, for blank rows to keep the columns aligned. */
const ALIGNED = FIELDS.map((field) => field.name);

const nameOf = (label: string) => label.split("\n")[0].trim();

/** The model as the line holds it, or the one written into its description. */
function modelOf(row: MachineDetailRow): string {
  const explicit = row.machine_model.trim();
  if (explicit) return explicit;
  const line = row.label.split("\n").slice(1).find((l) => /^model\b/i.test(l)) || "";
  return line.replace(/^model\s*(number)?\s*[:\-]?\s*/i, "").trim();
}

/** Replace the first line — the machine's name — and keep whatever follows it. */
function withName(label: string, name: string): string {
  const rest = label.split("\n").slice(1);
  return [name, ...rest].join("\n");
}

export default function MachineDetailsFields({
  rows,
  canEdit,
  onChange,
  onPriceChange,
}: {
  rows: MachineDetailRow[];
  canEdit: boolean;
  onChange: (index: number, patch: MachinePatch) => void;
  /** When given, the price on the card edits the line's own amount. */
  onPriceChange?: (index: number, price: string) => void;
}) {
  const filled = rows.filter((row) => nameOf(row.label)).length;

  return (
    <div className="machine-details">
      <p className="doc-form__hint">
        {filled
          ? "One block per machine, printed after the pricing table. A machine copied from the catalogue arrives filled in; one typed by hand can be listed in the catalogue from its card. Empty blocks are left off the document."
          : "Add a machine in the line items first. Everything a catalogue entry needs is filled in here, and the card offers to list the machine when you are done."}
      </p>

      {rows.map((row, i) => {
        const name = nameOf(row.label);
        if (!name) {
          return (
            <div className="machine-details__blank" key={row.key}>
              {ALIGNED.map((field) => (
                <input key={field} type="hidden" name={field} value="" readOnly />
              ))}
              Line {i + 1} — no machine yet
            </div>
          );
        }

        return (
          <section className="machine-details__card" key={row.key} aria-label={`Machine details for ${name}`}>
            <header className="machine-details__title">
              <span className="machine-details__no">{i + 1}</span>
              <strong>{name}</strong>
            </header>

            <label className="f">
              <span>Machine name</span>
              <input
                type="text"
                readOnly={!canEdit}
                value={name}
                onChange={(event) => onChange(i, { label: withName(row.label, event.target.value) })}
                placeholder="GD-60B flour mill"
              />
            </label>

            {FIELDS.map((field) => (
              <label className="f" key={field.name}>
                <span>{field.label}</span>
                {field.url ? (
                  <input
                    type="url"
                    name={field.name}
                    readOnly={!canEdit}
                    value={row[field.key]}
                    onChange={(event) => onChange(i, { [field.key]: event.target.value } as MachinePatch)}
                    placeholder={field.ph}
                  />
                ) : (
                  <textarea
                    name={field.name}
                    rows={field.rows}
                    readOnly={!canEdit}
                    value={row[field.key]}
                    onChange={(event) => onChange(i, { [field.key]: event.target.value } as MachinePatch)}
                    placeholder={field.ph}
                  />
                )}
              </label>
            ))}

            <div className="qt-grid">
              <label className="f">
                <span>Price</span>
                {onPriceChange ? (
                  <input
                    type="text"
                    inputMode="decimal"
                    readOnly={!canEdit}
                    value={row.price ?? ""}
                    onChange={(event) => onPriceChange(i, event.target.value)}
                    placeholder="12,500,000"
                  />
                ) : (
                  <p className="machine-details__plain">
                    {readMoney(row.price ?? "") > 0 ? money(readMoney(row.price ?? ""), row.currency || "") : "—"}
                  </p>
                )}
                <small className="doc-form__hint">
                  {onPriceChange
                    ? "The same amount as the line items table, so the two always agree."
                    : "Taken from the amount on this line."}
                </small>
              </label>
              <label className="f">
                <span>Currency</span>
                <p className="machine-details__plain">{row.currency || "—"}</p>
                <small className="doc-form__hint">The document&apos;s currency; the catalogue keeps it.</small>
              </label>
            </div>

            {canEdit && <AddToCatalogue row={row} name={name} />}
          </section>
        );
      })}
    </div>
  );
}

/**
 * Hand the machine on this line to the catalogue.
 *
 * The rep is asked first, because listing a machine is a statement about the
 * business, not a side effect of saving a quotation. The check for "already
 * there" is the plugin's -- it compares the model, then the name, so the same
 * mill does not end up listed twice under two quotations. The answer says
 * which of the two happened, and the line is never left wondering whether it
 * worked.
 */
function AddToCatalogue({ row, name }: { row: MachineDetailRow; name: string }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; itemId?: number; bad?: boolean } | null>(null);

  async function add() {
    if (busy) return;
    setBusy(true);
    setResult(null);
    const res = await addDocumentLineToCatalogueAction({
      name,
      model: modelOf(row),
      category: row.machine_category,
      description: row.machine_description,
      suitable_for: row.suitable_for,
      included: row.included,
      specs: row.specs,
      breakdown_url: row.breakdown_url,
      product_video_url: row.product_video_url,
      image_url: row.machine_image_url,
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

  const price = readMoney(row.price ?? "");

  return (
    <div className="machine-details__catalogue">
      <Dialog
        open={open}
        onOpenChange={(next) => {
          if (busy) return;
          setOpen(next);
          if (!next) setResult(null);
        }}
      >
        <DialogTrigger asChild>
          <button type="button" className="btn ghost sm" disabled={busy}>
            {busy ? "Checking catalogue…" : "Add to catalogue…"}
          </button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{result ? "Catalogue" : "Add this machine to the catalogue?"}</DialogTitle>
            <DialogDescription>
              {result
                ? result.text
                : `${name} will be listed with the details on this card, so it can be added to future documents without retyping. If it is already listed, nothing is added.`}
            </DialogDescription>
          </DialogHeader>

          {!result && (
            <dl className="machine-details__review">
              <div>
                <dt>Name</dt>
                <dd>{name}</dd>
              </div>
              <div>
                <dt>Model</dt>
                <dd>{modelOf(row) || "—"}</dd>
              </div>
              <div>
                <dt>Category</dt>
                <dd>{row.machine_category.trim() || "—"}</dd>
              </div>
              <div>
                <dt>Price</dt>
                <dd>{price > 0 ? money(price, row.currency || "") : "—"}</dd>
              </div>
            </dl>
          )}

          <DialogFooter>
            {result ? (
              <>
                {!!result.itemId && (
                  <a
                    className="btn ghost"
                    href={`/catalogue/${result.itemId}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Open it
                  </a>
                )}
                <DialogClose asChild>
                  <button type="button" className="btn">
                    Done
                  </button>
                </DialogClose>
              </>
            ) : (
              <>
                <DialogClose asChild>
                  <button type="button" className="btn ghost" disabled={busy}>
                    Cancel
                  </button>
                </DialogClose>
                <button type="button" className="btn" disabled={busy} onClick={add}>
                  {busy ? "Adding…" : "Add to catalogue"}
                </button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
