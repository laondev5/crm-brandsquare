"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Trash2 } from "lucide-react";
import { saveQuoteAction, type QuoteFormState } from "@/app/actions/quotes";
import { cleanDocumentLine, money, readMoney, quoteTotals, type DocSettings, type Quote } from "@/lib/types";
import { useCataloguePricing, type CatalogueBasis } from "@/lib/use-catalogue-pricing";
import DocumentCataloguePicker from "@/components/document-catalogue-picker";
import MachineDetailsFields from "@/components/machine-details-fields";
import { DocumentForm, DocumentSection } from "@/components/document-form";
import CurrencyPicker from "./currency-picker";

interface Line {
  key: string;
  description: string;
  note: string;
  machine_description: string;
  suitable_for: string;
  included: string;
  specs: string;
  breakdown_url: string;
  product_video_url: string;
  machine_model: string;
  machine_category: string;
  machine_image_url: string;
  qty: string;
  unit_price: string;
  /** Set on lines copied from the catalogue, so a currency change can re-price
   *  them from the catalogue's own figure instead of from a converted one. */
  basis?: CatalogueBasis | null;
}

const blank = (): Line => ({
  key: Math.random().toString(36).slice(2),
  description: "",
  note: "",
  machine_description: "",
  suitable_for: "",
  included: "",
  specs: "",
  breakdown_url: "",
  product_video_url: "",
  machine_model: "",
  machine_category: "",
  machine_image_url: "",
  qty: "1",
  unit_price: "",
  basis: null,
});

function linesFrom(quote: Quote | null): Line[] {
  if (!quote?.items.length) return [blank()];
  return quote.items.map((item, i) => {
    const clean = cleanDocumentLine(item);
    return {
      key: `saved-${item.id ?? i}`,
      description: clean.description,
      note: clean.note ?? "",
      machine_description: clean.machine_description ?? "",
      suitable_for: clean.suitable_for ?? "",
      included: clean.included ?? "",
      specs: clean.specs ?? "",
      breakdown_url: clean.breakdown_url ?? "",
      product_video_url: clean.product_video_url ?? "",
      machine_model: clean.machine_model ?? "",
      machine_category: clean.machine_category ?? "",
      machine_image_url: clean.machine_image_url ?? "",
      qty: String(clean.qty),
      unit_price: String(clean.unit_price),
    };
  });
}

const SECTIONS = [
  { id: "qt-customer", label: "Customer" },
  { id: "qt-details", label: "Details" },
  { id: "qt-lines", label: "Line items" },
  { id: "qt-machines", label: "Machine details" },
  { id: "qt-content", label: "Content" },
];

/**
 * Catalogue breakdowns are copied into editable lines, then tailored to the
 * enquiry. Totals update locally; the plugin still calculates saved figures.
 */
export default function QuoteEditor({
  quote = null,
  prefill,
  defaults,
  canEdit,
  onSaved,
}: {
  quote?: Quote | null;
  /** The document settings, so a new quotation opens with the words the
   *  business usually says. A saved quotation keeps its own. */
  defaults?: DocSettings | null;
  /** Where the quotation was started from, so the customer is already on it. */
  prefill?: {
    lead_id?: number | null;
    conversation_id?: number | null;
    org_id?: number | null;
    name?: string;
    company?: string;
    email?: string;
    phone?: string;
  };
  canEdit: boolean;
  /** Given, the caller keeps the rep where they are -- the chat, say -- and
   *  deals with what happens next itself. */
  onSaved?: (quote: Quote) => void;
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<QuoteFormState, FormData>(saveQuoteAction, null);
  const [lines, setLines] = useState<Line[]>(() => linesFrom(quote));
  const [tax, setTax] = useState(String(quote ? quote.tax_percent : 7.5));
  const [currencyCode, setCurrencyCode] = useState(quote?.currency ?? "NGN");

  // A currency change re-prices the lines that came from the catalogue; typed
  // amounts and saved lines are left alone.
  const pricing = useCataloguePricing<Line>({
    setLines,
    currency: currencyCode,
    setCurrency: setCurrencyCode,
    amount: "unit_price",
  });

  // A new quotation lands on its own page once it has an id to live at --
  // unless the caller asked to be told instead, which is how the chat keeps
  // the rep in the conversation they are quoting for.
  useEffect(() => {
    if (!state?.ok || !state.quote) return;
    if (onSaved) onSaved(state.quote);
    else if (!quote) router.replace(`/quotes/${state.quote.id}`);
    else router.refresh();
  }, [state, quote, router, onSaved]);

  const totals = useMemo(
    () =>
      quoteTotals(
        lines.map((l) => ({ qty: readMoney(l.qty) || 0, unit_price: readMoney(l.unit_price) })),
        readMoney(tax)
      ),
    [lines, tax]
  );

  const set = (i: number, patch: Partial<Line>) =>
    setLines((all) => all.map((l, n) => (n === i ? { ...l, ...patch } : l)));

  const today = new Date().toISOString().slice(0, 10);
  const inTwoWeeks = new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10);

  return (
    <DocumentForm
      action={action}
      title="Quotation"
      number={quote?.ref || "New quotation"}
      meta={[
        `${currencyCode} · ${quote?.issued_on ?? today}`,
        quote?.valid_until ? `Valid until ${quote.valid_until}` : "",
      ].filter(Boolean)}
      sections={SECTIONS}
      summaryTitle="What it comes to"
      summary={
        <>
          <div className="doc-form__row">
            <span>Subtotal</span>
            <b>{money(totals.subtotal, currencyCode)}</b>
          </div>
          {readMoney(tax) > 0 && (
            <div className="doc-form__row">
              <span>VAT {readMoney(tax)}%</span>
              <b>{money(totals.tax_amount, currencyCode)}</b>
            </div>
          )}
          <div className="doc-form__row doc-form__grand">
            <span>Total</span>
            <b>{money(totals.total, currencyCode)}</b>
          </div>
          <p className="doc-form__hint">
            Figures update as you type; the plugin calculates what is saved.
          </p>
        </>
      }
      save={
        canEdit ? (
          <>
            <button className="btn doc-form__save" disabled={pending}>
              {pending ? "Saving…" : quote ? "Save changes" : "Save quotation"}
            </button>
            {quote && (
              <p className="doc-form__hint">
                Saving again after it has gone out changes the record, not the copy the customer has.
              </p>
            )}
          </>
        ) : (
          <p className="doc-form__hint" style={{ marginTop: 14 }}>
            You can read quotations but not write them.
          </p>
        )
      }
    >
      <input type="hidden" name="id" value={quote?.id ?? ""} />
      <input type="hidden" name="lead_id" value={quote?.lead_id ?? prefill?.lead_id ?? ""} />
      <input
        type="hidden"
        name="conversation_id"
        value={quote?.conversation_id ?? prefill?.conversation_id ?? ""}
      />
      <input type="hidden" name="org_id" value={quote?.org_id ?? prefill?.org_id ?? ""} />

      {state?.error && <div className="msg err">{state.error}</div>}
      {state?.ok && <div className="msg ok">Saved.</div>}

      <DocumentSection id="qt-customer" step={1} title="Customer">
        <div className="qt-grid">
          <label className="f">
            <span>Customer name <b style={{ color: "var(--p)" }}>*</b></span>
            <input
              type="text"
              name="customer_name"
              required
              defaultValue={quote?.customer_name ?? prefill?.name ?? ""}
              placeholder="Abubakar Suleiman"
            />
          </label>
          <label className="f">
            <span>Company</span>
            <input
              type="text"
              name="customer_company"
              defaultValue={quote?.customer_company ?? prefill?.company ?? ""}
              placeholder="Kano Agro Ltd"
            />
          </label>
          <label className="f">
            <span>Phone</span>
            <input
              type="text"
              name="customer_phone"
              defaultValue={quote?.customer_phone ?? prefill?.phone ?? ""}
              placeholder="+234 801 234 5678"
            />
          </label>
          <label className="f">
            <span>Email</span>
            <input
              type="text"
              name="customer_email"
              defaultValue={quote?.customer_email ?? prefill?.email ?? ""}
              placeholder="name@company.com"
            />
          </label>
        </div>
      </DocumentSection>

      <DocumentSection id="qt-details" step={2} title="Quotation details">
        <div className="qt-grid">
          <div className="f-picker">
            <span>Currency</span>
            <CurrencyPicker value={currencyCode} onChange={pricing.onCurrencyChange} />
          </div>
          <label className="f">
            <span>Date</span>
            <input type="date" name="issued_on" defaultValue={quote?.issued_on ?? today} />
          </label>
          <label className="f">
            <span>Valid until</span>
            <input type="date" name="valid_until" defaultValue={quote?.valid_until ?? inTwoWeeks} />
          </label>
          <label className="f">
            <span>VAT %</span>
            <input
              type="text"
              inputMode="decimal"
              name="tax_percent"
              value={tax}
              onChange={(e) => setTax(e.target.value)}
              placeholder="7.5"
            />
          </label>
        </div>
      </DocumentSection>

      <DocumentSection id="qt-lines" step={3} title="Line items">
        <div className="row" style={{ alignItems: "center", margin: "0 0 6px" }}>
          <div style={{ flex: 1 }} />
          <button
            type="button"
            className="btn ghost sm"
            disabled={!canEdit || pending}
            onClick={() => setLines((all) => [...all, blank()])}
          >
            <Plus className="size-3" /> Add a line
          </button>
        </div>
        <DocumentCataloguePicker
          currency={currencyCode}
          canEdit={canEdit && !pending}
          onAdd={({
            description,
            machine_description,
            suitable_for,
            included,
            specs,
            breakdown_url,
            product_video_url,
            machine_model,
            machine_category,
            machine_image_url,
            qty,
            price,
            basis,
          }) => {
            if (!canEdit || pending) return;
            const line: Line = {
              ...blank(),
              description,
              machine_description,
              suitable_for,
              included,
              specs,
              breakdown_url,
              product_video_url,
              machine_model,
              machine_category,
              machine_image_url,
              qty,
              unit_price: price,
              basis: basis ?? null,
            };
            setLines((all) => {
              const first = all[0];
              return first && first.description === "" && first.note === "" && first.qty === "1" && first.unit_price === ""
                ? [line, ...all.slice(1)]
                : [...all, line];
            });
          }}
        />
        {pricing.convertedTo && (
          <p className="doc-converted" role="status">
            Catalogue prices converted to {pricing.convertedTo} at today&apos;s market rate. Check the amounts before saving.
          </p>
        )}

        <table className="tbl qt-lines">
          <thead>
            <tr>
              <th>Description</th>
              <th style={{ width: 130 }}>Note</th>
              <th style={{ width: 90 }}>Qty</th>
              <th style={{ width: 150 }}>Unit price</th>
              <th style={{ width: 140, textAlign: "right" }}>Amount</th>
              <th style={{ width: 40 }} />
            </tr>
          </thead>
          <tbody>
            {lines.map((line, i) => {
              const amount = (readMoney(line.qty) || 0) * readMoney(line.unit_price);
              return (
                <tr key={line.key}>
                  <td>
                    <textarea
                      name="item_description"
                      aria-label={`Line ${i + 1} description`}
                      readOnly={!canEdit}
                      rows={Math.min(10, Math.max(2, line.description.split("\n").length))}
                      value={line.description}
                      onChange={(e) => set(i, { description: e.target.value })}
                      placeholder="Rice milling machine, complete line — 2 TPH, with destoner and polisher"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      name="item_note"
                      aria-label={`Line ${i + 1} note`}
                      readOnly={!canEdit}
                      value={line.note}
                      onChange={(e) => set(i, { note: e.target.value })}
                      placeholder="Main unit"
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      inputMode="decimal"
                      name="item_qty"
                      aria-label={`Line ${i + 1} quantity`}
                      readOnly={!canEdit}
                      value={line.qty}
                      onChange={(e) => set(i, { qty: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      type="text"
                      inputMode="decimal"
                      name="item_price"
                      aria-label={`Line ${i + 1} unit price (${currencyCode})`}
                      readOnly={!canEdit}
                      value={line.unit_price}
                      onChange={(e) => set(i, { unit_price: e.target.value })}
                      placeholder="12,500,000"
                    />
                  </td>
                  <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>{money(amount, currencyCode)}</td>
                  <td>
                    <button
                      type="button"
                      className="btn ghost sm"
                      style={{ color: "var(--err)" }}
                      aria-label={`Remove line ${i + 1}`}
                      disabled={!canEdit || pending || lines.length === 1}
                      onClick={() => setLines((all) => all.filter((_, n) => n !== i))}
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </DocumentSection>

      <DocumentSection id="qt-machines" step={4} title="Machine details">
        <MachineDetailsFields
          rows={lines.map((line) => ({
            key: line.key,
            label: line.description,
            machine_description: line.machine_description,
            suitable_for: line.suitable_for,
            included: line.included,
            specs: line.specs,
            breakdown_url: line.breakdown_url,
            product_video_url: line.product_video_url,
            machine_model: line.machine_model,
            machine_category: line.machine_category,
            machine_image_url: line.machine_image_url,
            price: line.unit_price,
            currency: currencyCode,
          }))}
          canEdit={canEdit && !pending}
          onChange={(i, patch) => {
            const { label, ...rest } = patch;
            set(i, label === undefined ? rest : { ...rest, description: label });
          }}
          onPriceChange={(i, price) => set(i, { unit_price: price })}
        />
      </DocumentSection>

      <DocumentSection id="qt-content" step={5} title="Document content">
        <p className="doc-form__hint">
          Optional words around the machine details. Leave these empty unless this quotation needs
          something beyond what came from the catalogue.
        </p>
        <label className="f">
          <span>Description</span>
          <textarea
            name="details"
            rows={3}
            defaultValue={quote?.details ?? defaults?.quote_description ?? ""}
            placeholder="High-speed industrial flour mill designed for grinding rice, beans, plantain, corn and sorghum. Capacity 400–800 kg/hr, adjustable fineness 1.5–0.7 mm."
          />
        </label>
        <label className="f">
          <span>Suitable for</span>
          <textarea
            name="suitable_for"
            rows={2}
            defaultValue={quote?.suitable_for ?? defaults?.quote_suitable_for ?? ""}
            placeholder="Commercial flour production, bakery flour, rice flour, animal feed meal and multi-grain processing."
          />
        </label>
        <label className="f">
          <span>Key specifications — one per line</span>
          <textarea
            name="specs"
            rows={5}
            defaultValue={quote?.specs ?? defaults?.quote_specs ?? ""}
            placeholder={"Capacity: 400–800 kg/hr\nGrinding motor: 22 kW\nTotal power: 34.1 kW\nFineness: 0.7–1.5 mm"}
          />
        </label>
        <label className="f">
          <span>Important notes — one per line</span>
          <textarea
            name="notes"
            rows={4}
            defaultValue={quote?.notes ?? defaults?.quote_notes ?? ""}
            placeholder={"Prices are in USD. Local currency equivalent is calculated on the day of order.\nShipping is NOT included.\nQuotation validity: 7 days."}
          />
        </label>
        <label className="f">
          <span>Next step</span>
          <textarea
            name="next_step"
            rows={2}
            defaultValue={quote?.next_step ?? defaults?.quote_next_step ?? ""}
            placeholder="Please reply to confirm your order and we will prepare the full proforma invoice."
          />
        </label>
      </DocumentSection>
    </DocumentForm>
  );
}
