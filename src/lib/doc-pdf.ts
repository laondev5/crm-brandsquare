import { jsPDF } from "jspdf";
import { currency } from "./currencies";
import { cleanDocumentLine } from "./types";
import type {
  Brand,
  CatalogueItem,
  Invoice,
  Quote,
  Receipt,
} from "./types";

/**
 * The four papers the business sends — quotation, proforma invoice, payment
 * receipt and catalogue — drawn from one letterhead.
 *
 * The design is the templates' own: a navy masthead with the logo in a white
 * panel, orange and gold accents, cream note boxes, and tables ruled in pale
 * grey. Only the content changes.
 *
 * Drawn in the browser rather than on a server, because the file goes straight
 * to WordPress from here — putting it through Vercel would reintroduce the
 * size limit that sending files had to work around.
 *
 * Standard PDF fonts carry no naira sign, so NGN is drawn as the letter N with
 * the two strokes through it that make it ₦. Other currencies use their symbol
 * when it is in Latin script and fall back to the ISO code when it is not —
 * a code is never wrong, a missing glyph is.
 */

/* ---------------- the look ---------------- */

const PAGE_W = 210;
const PAGE_H = 297;
const M = 15;
const RIGHT = PAGE_W - M;
const CONTENT = RIGHT - M;
const BOTTOM = 272;

const NAVY = "#071a3a";
const ORANGE = "#ff4e00";
const GOLD = "#ffb202";
const CREAM = "#fff5e6";
const CREAM_DEEP = "#fde8d9";
const BAND = "#f0f2f6";
const SOFT = "#f7f7f9";
const INK = "#1b1b3a";
const MUTED = "#6b6b7b";
const LINE = "#d8d8e2";
const WHITE = "#ffffff";

/** The letterhead's own defaults, used when a caller has no settings to hand. */
export const BUSINESS: Brand = {
  name: "Brandsquare",
  tagline: "Industrial Machinery Solutions",
  website: "www.brandsquare.shop",
  email: "hello@brandsquare.shop",
  signatory_name: "Godwin Ekoh",
  signatory_title: "Managing Director",
};

const DEFAULT_QUOTE_NOTES = [
  "Prices are in the quoted currency. Local currency equivalent will be calculated at the exchange rate on the day of order.",
  "Shipping is NOT included. Brandsquare can arrange shipping and provide a full delivery cost quote upon request.",
  "Import duties, customs clearance and final delivery are NOT included.",
  "Quotation validity: 7 days from the date of this quotation.",
].join("\n");

const DEFAULT_QUOTE_NEXT = "Please reply to confirm your order and we will prepare the full proforma invoice.";
const DEFAULT_INVOICE_NOTES = [
  "This is a Proforma Invoice, not a final commercial invoice.",
  "Order will be processed only after 80% payment is received.",
  "VAT Payment is covered",
].join("\n");
const DEFAULT_INVOICE_NEXT =
  "Please confirm acceptance of this Proforma Invoice and proceed with the 80% deposit. Once payment is received, we will begin processing your order.";
const DEFAULT_RECEIPT_TERMS =
  "80% upfront; the remaining 20% is due when the goods are ready to ship from our warehouse/factory in China to the destination.";

/* ---------------- numbers and dates ---------------- */

function amountText(value: number, minDecimals = 0): string {
  const n = Number.isFinite(value) ? value : 0;
  return n.toLocaleString("en-NG", {
    minimumFractionDigits: minDecimals ? 2 : Number.isInteger(n) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function parseDay(value: string | null): Date | null {
  if (!value) return null;
  const d = new Date(`${value.slice(0, 10)}T00:00:00`);
  return isNaN(d.getTime()) ? null : d;
}

function longDate(value: string | null): string {
  const d = parseDay(value);
  return d ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : (value ?? "");
}

function dashedDate(value: string | null): string {
  const d = parseDay(value);
  if (!d) return value ?? "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(d.getDate())}-${p(d.getMonth() + 1)}-${d.getFullYear()}`;
}

/** A currency the standard fonts can actually print. */
const SYMBOL_OK = new Set(["$", "€", "£", "¥"]);

function safeSymbol(code: string): string {
  const s = currency(code)?.symbol;
  return s && SYMBOL_OK.has(s) ? s : "";
}

function currencyName(code: string): string {
  return currency(code)?.name ?? code;
}

/* ---------------- text and boxes ---------------- */

type Align = "left" | "right" | "center";

function font(doc: jsPDF, weight: "normal" | "bold", size: number, color = INK) {
  doc.setFont("helvetica", weight);
  doc.setFontSize(size);
  doc.setTextColor(color);
}

/** The template's section heading: small, bold, letter-spaced by eye. */
function section(doc: jsPDF, text: string, x: number, y: number, opts: { color?: string; size?: number; gap?: number } = {}) {
  font(doc, "bold", opts.size ?? 10.5, opts.color ?? NAVY);
  let label = text.toUpperCase();
  const room = RIGHT - x;
  if (doc.getTextWidth(label) > room) {
    while (label.length > 1 && doc.getTextWidth(`${label}…`) > room) label = label.slice(0, -1);
    label = `${label.trimEnd()}…`;
  }
  doc.text(label, x, y);
  return y + (opts.gap ?? 6);
}

interface CellStyle {
  fill?: string;
  stroke?: string;
  bold?: boolean;
  size?: number;
  color?: string;
  align?: Align;
  pad?: number;
  middle?: boolean;
}

/** A ruled table cell; pre-wrapped lines keep continuation rows lossless. */
function cell(doc: jsPDF, content: string | string[], x: number, y: number, w: number, h: number, s: CellStyle = {}) {
  if (s.fill) {
    doc.setFillColor(s.fill);
    doc.rect(x, y, w, h, "F");
  }
  if (s.stroke) {
    doc.setDrawColor(s.stroke);
    doc.setLineWidth(0.2);
    doc.rect(x, y, w, h, "S");
  }
  if (!content.length) return;

  const size = s.size ?? 9;
  const pad = s.pad ?? 2.6;
  font(doc, s.bold ? "bold" : "normal", size, s.color ?? INK);
  const lines = Array.isArray(content) ? content : doc.splitTextToSize(content, w - pad * 2) as string[];
  const lineH = size * 0.3528 * 1.28;
  const first =
    s.middle === false
      ? y + pad + size * 0.3528
      : y + (h - (lines.length - 1) * lineH) / 2 + size * 0.3528 * 0.34;

  const px =
    s.align === "center" ? x + w / 2 : s.align === "right" ? x + w - pad : x + pad;

  lines.forEach((line, i) => {
    doc.text(line, px, first + i * lineH, { align: s.align === "center" ? "center" : s.align ?? "left" });
  });
}

function money(doc: jsPDF, value: number, code: string, xRight: number, y: number, opts: { bold?: boolean; size?: number; color?: string; decimals?: boolean } = {}) {
  const size = opts.size ?? 9.5;
  font(doc, opts.bold ? "bold" : "normal", size, opts.color ?? INK);
  const digits = amountText(value, opts.decimals ? 2 : 0);

  if (code === "NGN") {
    const digitsW = doc.getTextWidth(digits);
    doc.text(digits, xRight, y, { align: "right" });

    const nW = doc.getTextWidth("N");
    const nx = xRight - digitsW - nW - 0.8;
    doc.text("N", nx, y);

    const cap = size * 0.3528 * 0.68;
    doc.setDrawColor(opts.color ?? INK);
    doc.setLineWidth(Math.max(0.1, size * 0.3528 * 0.055));
    doc.line(nx, y - cap * 0.66, nx + nW, y - cap * 0.66);
    doc.line(nx, y - cap * 0.34, nx + nW, y - cap * 0.34);
    doc.setLineWidth(0.2);
    return;
  }

  const symbol = safeSymbol(code);
  doc.text(symbol ? symbol + digits : `${code} ${digits}`, xRight, y, { align: "right" });
}

function paragraph(doc: jsPDF, text: string, x: number, y: number, w: number, size = 9.5, color = INK, gap = 1.25) {
  font(doc, "normal", size, color);
  const lines = doc.splitTextToSize(text, w) as string[];
  const lineH = size * 0.3528 * gap;
  lines.forEach((line, i) => doc.text(line, x, y + i * lineH));
  return y + (lines.length - 1) * lineH;
}

/** A bulleted list; returns the y the next thing may start at. */
function bullets(doc: jsPDF, items: string[], x: number, y: number, w: number, size = 9, color = INK) {
  const lineH = size * 0.3528 * 1.34;
  let cursor = y;
  for (const item of items) {
    font(doc, "normal", size, color);
    const lines = doc.splitTextToSize(item, w - 4.6) as string[];
    doc.text("•", x, cursor);
    lines.forEach((line, i) => doc.text(line, x + 4.6, cursor + i * lineH));
    cursor += lines.length * lineH + 1.5;
  }
  return cursor;
}

/**
 * The cream box the important notes sit in. Orange border, a heading inside
 * it, and as many bullets as the words need.
 */
function creamBox(
  doc: jsPDF,
  heading: string,
  items: string[],
  x: number,
  y: number,
  w: number,
  tone: { fill: string; border: string; heading: string; size?: number; leading?: number; itemGap?: number; pad?: number } = {
    fill: CREAM,
    border: GOLD,
    heading: ORANGE,
  }
): number {
  const size = tone.size ?? 8.8;
  const lineH = size * 0.3528 * (tone.leading ?? 1.34);
  const itemGap = tone.itemGap ?? 1.2;
  const pad = tone.pad ?? 4;
  const headW = w - pad * 2;

  font(doc, "bold", 9.2, tone.heading);
  const headingLines = doc.splitTextToSize(heading, headW) as string[];
  let bodyH = 0;
  const wrapped = items.map((item) => {
    font(doc, "normal", size, INK);
    const lines = doc.splitTextToSize(item, headW - 4.6) as string[];
    bodyH += lines.length * lineH + itemGap;
    return lines;
  });

  const h = pad * 2 + headingLines.length * lineH + 2.4 + bodyH;
  doc.setFillColor(tone.fill);
  doc.setDrawColor(tone.border);
  doc.setLineWidth(0.5);
  doc.rect(x, y, w, h, "FD");

  let cursor = y + pad + 9.2 * 0.3528;
  headingLines.forEach((line, i) => {
    font(doc, "bold", 9.2, tone.heading);
    doc.text(line, x + pad, cursor + i * lineH);
  });
  cursor += headingLines.length * lineH + 2.4;

  wrapped.forEach((lines) => {
    font(doc, "normal", size, INK);
    doc.text("•", x + pad, cursor);
    lines.forEach((line, i) => doc.text(line, x + pad + 4.6, cursor + i * lineH));
    cursor += lines.length * lineH + itemGap;
  });

  return y + h;
}

/* ---------------- the letterhead ---------------- */

function letterhead(doc: jsPDF, brand: Letterhead, title: string): number {
  // The navy masthead, edge to edge inside the margins.
  doc.setFillColor(NAVY);
  doc.rect(M, 14, CONTENT, 27, "F");

  // The logo and the business name share the top edge of the masthead: both
  // start at the same height, so the header reads as one mark rather than a
  // logo floating in the middle of a band.
  const panel = { x: M + 4, y: 16, w: 27, h: 23 };
  doc.setFillColor(WHITE);
  doc.rect(panel.x, panel.y, panel.w, panel.h, "F");

  if (brand.logo) {
    const scale = Math.min((panel.w - 5) / brand.logo.width, (panel.h - 5) / brand.logo.height);
    const w = brand.logo.width * scale;
    const h = brand.logo.height * scale;
    doc.addImage(
      brand.logo.dataUrl,
      "PNG",
      panel.x + (panel.w - w) / 2,
      panel.y + (panel.h - h) / 2,
      w,
      h
    );
  } else {
    // No image is not a reason for a blank panel; the name goes in it.
    let size = 11;
    font(doc, "bold", size, NAVY);
    while (size > 7 && doc.getTextWidth(brand.name) > panel.w - 5) {
      size -= 0.5;
      font(doc, "bold", size, NAVY);
    }
    doc.text(brand.name, panel.x + panel.w / 2, panel.y + panel.h / 2 + size * 0.3528 * 0.35, {
      align: "center",
    });
  }

  // The mark says who is writing: the logo panel already carries the brand,
  // so the name and tagline are not repeated beside it. The document title
  // takes the right of the masthead, and the eye crosses it in one pass.
  font(doc, "bold", 17, WHITE);
  doc.text(title, RIGHT - 2, 22.4, { align: "right" });

  // Website and email, gold labels against white values.
  const parts: { label: string; value: string }[] = [];
  if (brand.website) parts.push({ label: "Website: ", value: brand.website });
  if (brand.email) parts.push({ label: "Email: ", value: brand.email });

  if (parts.length) {
    let cursor = RIGHT - 3;
    const y = 34.4;
    for (let i = parts.length - 1; i >= 0; i--) {
      font(doc, "normal", 7.8, WHITE);
      const vw = doc.getTextWidth(parts[i].value);
      doc.text(parts[i].value, cursor, y, { align: "right" });
      cursor -= vw;

      font(doc, "bold", 7.8, GOLD);
      const lw = doc.getTextWidth(parts[i].label);
      cursor -= lw;
      doc.text(parts[i].label, cursor, y);

      if (i > 0) {
        cursor -= 5;
        font(doc, "normal", 7.8, "#8f98ad");
        doc.text("|", cursor + 2, y);
        cursor -= 3;
      }
    }
  }

  return 48;
}

/** The one line at the foot of every page. */
function footers(doc: jsPDF, brand: Brand, note?: string) {
  const pages = doc.getNumberOfPages();
  const parts = [brand.name, brand.website, brand.email].filter(Boolean);
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    font(doc, "normal", 7, MUTED);
    doc.text(parts.join("  •  "), PAGE_W / 2, 289, { align: "center" });
    if (note) doc.text(note, PAGE_W / 2, 293, { align: "center" });
  }
  doc.setPage(pages);
}

function newPage(doc: jsPDF, y: number, need: number): number {
  if (y + need <= BOTTOM) return y;
  doc.addPage();
  return 24;
}

/** Split one logical row, not one item per page. Only its first fragment has money. */
function continuationRow(
  doc: jsPDF,
  y: number,
  columns: { text?: string; x: number; w: number; style?: CellStyle }[],
  layout: {
    height: (lines: number) => number;
    header: (y: number) => number;
    first?: (y: number, h: number, multiline: boolean) => void;
  }
): number {
  const wrapped = columns.map(({ text = "", w, style = {} }) => {
    const size = style.size ?? 9;
    const pad = style.pad ?? 2.6;
    font(doc, style.bold ? "bold" : "normal", size, style.color ?? INK);
    return { lines: text ? doc.splitTextToSize(text, w - pad * 2) as string[] : [], size, pad };
  });
  const lineCount = Math.max(1, ...wrapped.map(({ lines }) => lines.length));
  const multiline = lineCount > 1;
  // Retain the templates' compact single-line heights. For wrapped text, also
  // honour cell()'s actual top padding, baseline and line spacing.
  const height = (count: number) => Math.max(layout.height(count), ...wrapped.map(({ size, pad }) =>
    multiline ? pad * 2 + size * 0.3528 + (count - 1) * size * 0.3528 * 1.28 : 0
  ));

  let offset = 0;
  while (offset < lineCount) {
    const nextY = newPage(doc, y, height(1));
    if (nextY !== y) y = layout.header(nextY);

    let count = 1;
    while (count < lineCount - offset && y + height(count + 1) <= BOTTOM) count++;
    const h = height(count);
    columns.forEach(({ x, w, style }, i) => {
      cell(doc, wrapped[i].lines.slice(offset, offset + count), x, y, w, h, {
        ...style, middle: multiline ? false : style?.middle,
      });
    });
    if (offset === 0) layout.first?.(y, h, multiline);
    y += h;
    offset += count;
    if (offset < lineCount) {
      y = layout.header(newPage(doc, BOTTOM, height(1)));
    }
  }
  return y;
}

/**
 * The words about the machines get their own section, in the same order as
 * the pricing table. Each machine is a numbered block with two labelled rows;
 * rows with nothing in them are left out, and a block that will not fit is
 * moved whole to the next page. Many machines therefore stay as many tidy
 * blocks rather than one long paragraph in a table cell.
 */
interface DetailLine {
  description: string;
  machine_description?: string;
  suitable_for?: string;
  /** What comes with this machine, one delivery per line. */
  included?: string;
  /** Key specifications, one per line. */
  specs?: string;
  breakdown_url?: string;
  product_video_url?: string;
}

/** The labelled rows a machine block prints, in the reference's own order. The
 *  two links are not rows: they get their own pair of lines (see `linkRow`).
 *  A label has to live in a 27 mm cell, so the delivery list reads "INCLUDED"
 *  rather than the sentence the screen uses. */
const DETAIL_FIELDS: [string, keyof Omit<DetailLine, "description">][] = [
  ["DESCRIPTION", "machine_description"],
  ["SUITABLE FOR", "suitable_for"],
  ["INCLUDED", "included"],
  ["KEY SPECIFICATIONS", "specs"],
];

/**
 * Documents saved before descriptions had their own field carry the whole
 * catalogue entry in the line description. Read that apart so the table shows
 * just a name and model, with the prose moved to its own section. A hand-typed
 * line with no "Model:" part stays exactly as it was written.
 */
function cleanMachineLines<T extends DetailLine>(items: T[]): T[] {
  return items.map(cleanDocumentLine);
}

/** The two links the papers print under every machine. */
const QUOTE_LINK_LABELS = [
  { label: "Full Machine Breakdown:", urlKey: "breakdown_url" },
  { label: "Product Video:", urlKey: "product_video_url" },
] as const;

/** The blue a link is printed in on these papers. */
const LINK_BLUE = "#0000ff";

/** A URL long enough for its own line must still be clickable and stay on the
 *  page: split it at slashes, then hard-wrap anything that survives. */
function wrapUrl(doc: jsPDF, url: string, w: number): string[] {
  font(doc, "normal", 8.2, LINK_BLUE);
  if (doc.getTextWidth(url) <= w) return [url];
  const parts = url.split(/(?<=\/)/).filter(Boolean);
  const lines: string[] = [];
  let current = "";
  for (let part of parts) {
    while (doc.getTextWidth(part) > w) {
      let take = part;
      while (take.length > 1 && doc.getTextWidth(take) > w) take = take.slice(0, -1);
      if (current) { lines.push(current); current = ""; }
      lines.push(take);
      part = part.slice(take.length);
    }
    if (current && doc.getTextWidth(current + part) > w) { lines.push(current); current = part; }
    else current += part;
  }
  if (current.trim()) lines.push(current.trim());
  return lines;
}

/**
 * A labelled link pair — "Full Machine Breakdown:" over its address — drawn as
 * two ruled rows in the table's own geometry, so it reads with the rows above
 * it instead of floating beside them.
 */
function linkRow(doc: jsPDF, y: number, label: string, url: string, labelW: number, valueW: number): number {
  const pad = 2.6;
  const size = 8.2;
  const lineH = size * 0.3528 * 1.28;
  const lines = wrapUrl(doc, url, valueW - pad * 2);
  const h = Math.max(7, lines.length * lineH + pad * 2);
  // A label alone at the foot of a page is not a row: move the pair over.
  y = newPage(doc, y, h);
  cell(doc, label, M, y, labelW, h, {
    fill: SOFT, stroke: LINE, bold: true, size: 7.6, color: MUTED, middle: false,
  });
  cell(doc, "", M + labelW, y, valueW, h, { stroke: LINE });
  font(doc, "normal", size, LINK_BLUE);
  const first = y + pad + size * 0.3528;
  lines.forEach((line, i) => {
    const baseline = first + i * lineH;
    doc.text(line, M + labelW + pad, baseline);
    const w = doc.getTextWidth(line);
    doc.setDrawColor(LINK_BLUE);
    doc.setLineWidth(0.2);
    doc.line(M + labelW + pad, baseline + 0.7, M + labelW + pad + w, baseline + 0.7);
    doc.link(M + labelW + pad, baseline - size * 0.3528, w, lineH, { url });
  });
  return y + h + 1.4;
}

function machineDetails(doc: jsPDF, from: number, items: DetailLine[]): number {
  const labelW = 27;
  const valueW = CONTENT - labelW;
  const size = 8.8;
  const pad = 2.6;
  const lineH = size * 0.3528 * 1.28;

  const blocks = items
    .map((item, i) => ({ item, number: i + 1 }))
    .filter(({ item }) => DETAIL_FIELDS.some(([, key]) => !!String(item[key] ?? "").trim()))
    .map(({ item, number }) => {
      font(doc, "bold", 9.2, NAVY);
      const titleLines = doc.splitTextToSize(
        `${number}.  ${(item.description || "—").split("\n")[0].trim()}`, CONTENT
      ) as string[];
      const rows: { label: string; lines: string[] }[] = [];
      for (const [label, key] of DETAIL_FIELDS) {
        if (key === "breakdown_url" || key === "product_video_url") continue;
        const value = String(item[key] ?? "");
        if (!value.trim()) continue;
        font(doc, "normal", size, INK);
        rows.push({ label, lines: doc.splitTextToSize(value.trim(), valueW - pad * 2) as string[] });
      }
      const links = QUOTE_LINK_LABELS
        .map(({ label, urlKey }) => ({ label, url: (item[urlKey] || "").trim() }))
        .filter((link) => !!link.url);
      const textHeight =
        titleLines.length * 4.2 + 2 +
        rows.reduce((h, row) => h + Math.max(7, row.lines.length * lineH + pad * 2) + 1.4, 0);
      const linkHeight = links.reduce((h, link) => {
        const lines = wrapUrl(doc, link.url, valueW - pad * 2);
        return h + Math.max(7, lines.length * 8.2 * 0.3528 * 1.28 + pad * 2) + 1.4;
      }, 0);
      return { number, titleLines, rows, links, height: textHeight + linkHeight };
    });
  if (!blocks.length) return from;

  // Keep the heading with at least the first block; a heading alone at the
  // foot of a page is worse than moving the whole section over.
  let y = newPage(doc, from, 12 + blocks[0].height);
  y = section(doc, "Machine details", M, y, { gap: 5 });

  for (const block of blocks) {
    y = newPage(doc, y, block.height + 3);
    font(doc, "bold", 9.2, NAVY);
    block.titleLines.forEach((line, i) => doc.text(line, M, y + 3 + i * 4.2));
    y += block.titleLines.length * 4.2 + 2;

    for (const row of block.rows) {
      const h = Math.max(7, row.lines.length * lineH + pad * 2);
      y = newPage(doc, y, h);
      cell(doc, row.label, M, y, labelW, h, {
        fill: SOFT, stroke: LINE, bold: true, size: 7.6, color: MUTED, middle: false,
      });
      cell(doc, row.lines, M + labelW, y, valueW, h, { stroke: LINE, size, middle: false });
      y += h + 1.4;
    }
    for (const link of block.links) y = linkRow(doc, y, link.label, link.url, labelW, valueW);
    y += 4;
  }
  return y + 4;
}

/* ---------------- the quotation ---------------- */

export interface Letterhead extends Brand {
  logo?: { dataUrl: string; width: number; height: number } | null;
}

// The quotation uses Letter points; the other documents retain A4 millimetres.
const Q = {
  left: 41.75, width: 528, top: 52.3908, bottom: 728, leading: 10.5791,
  ink: "#17212b", teal: "#1b3a4b", orange: "#f26a21", rule: "#d9e1ea",
  label: "#f0f3f7", alternate: "#f4f7fa", meta: "#e9eef4",
};

interface QuoteCell {
  text: string;
  width: number;
  fill?: string;
  bold?: boolean;
  color?: string;
  align?: Align;
  repeat?: boolean;
}

/** One labelled fact in the quotation's meta block. `label` is drawn only on
 *  the first row of its column; the rest are named by their own band. */
interface QuoteMetaRow {
  label: string;
  text: string;
  link?: string;
}

/** A flow cursor shared by all quotation sections, including oversized rows. */
class QuotationLayout {
  readonly doc = new jsPDF({ unit: "pt", format: "letter", compress: true });
  y = Q.top;

  page() {
    this.doc.addPage();
    this.y = Q.top;
  }

  ensure(height: number) {
    if (this.y + height > Q.bottom && this.y > Q.top) this.page();
  }

  wrap(text: string, width = Q.width, size = 8, bold = false): string[] {
    font(this.doc, bold ? "bold" : "normal", size, Q.ink);
    // Match jsPDF's unkerned output with 1% tolerance for rounded font widths.
    return this.doc.splitTextToSize(text.replace(/\r\n?/g, "\n"), width * 0.99, {
      widths: this.doc.getFont().metadata.Unicode.widths, kerning: {},
    }) as string[];
  }

  heading(text: string, color = NAVY, size = 10, following = 21) {
    const lines = this.wrap(text, Q.width, size, true);
    const leading = size * 1.32;
    const gap = size === 8 ? 3.02 : 4.7;
    this.ensure(lines.length * leading + gap + following);
    font(this.doc, "bold", size, color);
    lines.forEach((line, i) => {
      this.ensure(leading + (i === lines.length - 1 ? gap + following : 0));
      this.doc.text(line, Q.left, this.y + size * 0.9053);
      this.y += leading;
    });
    this.y += gap;
  }

  /**
   * `origin`/`span` place a row somewhere other than the full content width —
   * used by the meta stacks, which sit two beside each other. Left alone they
   * keep every existing caller spanning from `Q.left` across `Q.width`. A cell
   * wider than the span is trimmed to it, so a stack can hand `row()` its own
   * widths unchanged.
   */
  row(cells: QuoteCell[], header?: () => void, minHeight = 20.3291, size = 8, keepTogether = true, origin = Q.left, span = Q.width) {
    const boxes = cells.map((c, i) => ({
      ...c,
      width: Math.max(1, i === cells.length - 1 ? span - (cells.slice(0, -1).reduce((w, p) => w + p.width, 0)) : c.width),
    }));
    const wrapped = boxes.map((c) => this.wrap(c.text, c.width - 10.5, size, c.bold));
    const total = Math.max(1, ...wrapped.map((lines) => lines.length));
    const height = (n: number) => minHeight + (n - 1) * Q.leading;
    // Split oversized rows, but keep ordinary rows with their first heading.
    const freshRoom = Q.bottom - Q.top - (header ? 21.75 : 0);
    if (keepTogether && height(total) <= freshRoom && this.y + height(total) > Q.bottom && this.y > Q.top) {
      this.page();
      header?.();
    }
    let offset = 0;
    while (offset < total) {
      if (this.y + minHeight > Q.bottom) {
        this.page();
        header?.();
      }
      const count = Math.min(total - offset, Math.max(1,
        1 + Math.floor((Q.bottom - this.y - minHeight) / Q.leading)));
      const h = height(count);
      let x = origin;
      boxes.forEach((c, i) => {
        const lines = c.repeat ? wrapped[i] : wrapped[i].slice(offset, offset + count);
        this.doc.setFillColor(c.fill || WHITE);
        this.doc.setDrawColor(Q.rule);
        this.doc.setLineWidth(0.75);
        this.doc.rect(x, this.y, c.width, h, "FD");
        font(this.doc, c.bold ? "bold" : "normal", size, c.color || Q.ink);
        const baseline = this.y + (h - (lines.length - 1) * Q.leading) / 2 + size * 0.326;
        const align = c.align || "left";
        const px = align === "center" ? x + c.width / 2 : align === "right" ? x + c.width - 5.25 : x + 5.25;
        lines.forEach((line, n) => this.doc.text(line, px, baseline + n * Q.leading, { align }));
        x += c.width;
      });
      this.y += h;
      offset += count;
    }
  }

  /**
   * The meta block: two columns of label band over value cell, side by side.
   * Each fact gets its own bordered cell and a fact with nothing in it gets
   * none, which is why one column can finish before the other — white at the
   * foot of a column, never an empty box. Every band names the fact under it,
   * so DATE and VALID UNTIL read as two cells rather than one box with two
   * lines in it. A value longer than its cell is kept to three lines here
   * rather than flowed across pages: this is a header row, and every fact is
   * still printed in full by the sections below it.
   */
  metaBlock(columns: { origin: number; width: number; rows: QuoteMetaRow[] }[], size = 8) {
    const headSize = 7.5;
    const rowH = 21.75;
    const cols = columns.map((col) => {
      const lines: string[][] = [];
      const rows = col.rows.filter((row) => !!row.text.trim()).map((row) => {
        let wrapped = this.wrap(row.text, col.width - 10.5, size);
        if (wrapped.length > 3) {
          // Re-wrap from the joined prefix until the ellipsis still fits on the
          // last line, so the cut lands inside the cell rather than past it.
          let kept = wrapped.slice(0, 3).join(" ").replace(/\s+/g, " ").trim();
          for (;;) {
            const attempt = this.wrap(`${kept}…`, col.width - 10.5, size);
            if (attempt.length <= 3) { wrapped = [...attempt.slice(0, 2), attempt[2]]; break; }
            kept = kept.slice(0, Math.max(0, kept.length - 24)).trim();
            if (!kept) { wrapped = ["…"]; break; }
          }
        }
        lines.push(wrapped);
        return { ...row, text: wrapped.join("\n") };
      });
      return { ...col, rows, lines, heights: rows.map((_, i) => Math.max(rowH, lines[i].length * Q.leading)) };
    }).filter((col) => col.rows.length);
    if (!cols.length) return;

    // Move the whole block over when it fits on a fresh page but not here.
    const tallest = Math.max(...cols.map((col) => col.heights.reduce((h, n) => h + n, 0)));
    if (tallest <= Q.bottom - Q.top && this.y + tallest > Q.bottom) this.page();

    for (let step = 0; step < Math.max(...cols.map((col) => col.rows.length)); step += 1) {
      const open = cols.filter((col) => col.rows[step]);
      const height = Math.max(...open.map((col) => col.heights[step]));
      // `ensure` keeps the cursor honest: a column that cannot fit moves both
      // to the next page rather than painting over the footer.
      this.ensure(height + headSize * 1.32 + 3.02);
      const top = this.y;
      open.forEach((col) => {
        this.doc.setFillColor(Q.meta);
        this.doc.setDrawColor(Q.rule);
        this.doc.setLineWidth(0.75);
        this.doc.rect(col.origin, top, col.width, headSize * 1.32 + 3.02, "FD");
        font(this.doc, "bold", headSize, NAVY);
        this.doc.text(col.rows[step].label, col.origin + col.width / 2, top + headSize * 0.9053, { align: "center" });

        const bodyTop = top + headSize * 1.32 + 3.02;
        const lines = col.lines[step];
        const h = col.heights[step];
        this.doc.setFillColor(WHITE);
        this.doc.rect(col.origin, bodyTop, col.width, h, "FD");
        font(this.doc, "normal", size, Q.ink);
        const baseline = bodyTop + (h - (lines.length - 1) * Q.leading) / 2 + size * 0.326;
        lines.forEach((line, n) => this.doc.text(line, col.origin + 5.25, baseline + n * Q.leading));
        const link = col.rows[step].link;
        if (link) {
          this.doc.link(col.origin + 5.25, bodyTop, col.width - 10.5, h, { url: link });
          const first = this.doc.getTextWidth(lines[0]);
          this.doc.setDrawColor(Q.teal);
          this.doc.setLineWidth(0.45);
          this.doc.line(col.origin + 5.25, baseline + 1.1, col.origin + 5.25 + first, baseline + 1.1);
        }
      });
      this.y = top + headSize * 1.32 + 3.02 + height;
    }
  }

  text(text: string, opts: { bold?: boolean; size?: number; color?: string; bullet?: boolean; indent?: number; gap?: number; link?: string } = {}) {
    const { bold = false, size = 8, color = Q.ink, bullet = false, indent = 0, gap = 1.25, link } = opts;
    const x = Q.left + indent + (bullet ? 6 : 0);
    const lines = this.wrap(text, Q.width - (x - Q.left), size, bold);
    lines.forEach((line, i) => {
      this.ensure(Q.leading);
      font(this.doc, bold ? "bold" : "normal", size, color);
      const baseline = this.y + size * 0.9053;
      if (bullet && i === 0) this.doc.text("•", x - 6, baseline);
      this.doc.text(line, x, baseline);
      if (link) {
        const w = this.doc.getTextWidth(line);
        this.doc.setDrawColor(color);
        this.doc.setLineWidth(0.45);
        this.doc.line(x, baseline + 0.9, x + w, baseline + 0.9);
        this.doc.link(x, this.y, w, Q.leading, { url: link });
      }
      this.y += Q.leading;
    });
    this.y += gap;
  }

  /** Plain text remains plain text. Only explicit headings are styled. */
  narrative(text: string, defaultHeading = "", skipHeadings: RegExp[] = []) {
    const lines = text.replace(/\r\n?/g, "\n").split("\n");
    const first = lines.find((line) => line.trim());
    if (!first) return;
    if (defaultHeading && !quoteHeading(first)) this.heading(defaultHeading, Q.teal, 10, 22);
    let addOn = false;
    let included = false;
    let lastWasLink = false;
    /* A block already printed from the line data is dropped here rather than
     * printed twice: structured values win over the same words in free text. */
    let skipBlock: RegExp | null = null;
    for (const raw of lines) {
      const line = raw.trim();
      if (!line) { if (!skipBlock) this.y += 4; continue; }
      lastWasLink = false;
      const heading = quoteHeading(line);
      if (heading) {
        const skip = skipHeadings.find((pattern) => pattern.test(heading));
        skipBlock = skip ?? null;
        if (skip) continue;
        addOn = /^add[ -]on\b/i.test(heading);
        included = /^what is included\b/i.test(heading);
        this.heading(heading, Q.teal, included ? 8 : 10, 22);
      } else if (skipBlock) {
        continue;
      } else if (/^(?:Full Machine Breakdown|Product Video)\s*:/i.test(line)) {
        if (/^Full Machine Breakdown/i.test(line)) this.y += 13.5;
        this.ensure(32);
        this.text(line, { bold: true, size: 8.5, color: NAVY, gap: 5.613 });
      } else if (/^\*\*.+\*\*$/.test(line) || /^[^:]+:$/.test(line)) {
        this.ensure(24);
        this.text(line.replace(/^\*\*|\*\*$/g, ""), { bold: true, gap: 2 });
      } else if (/^https?:\/\/\S+$/i.test(line)) {
        this.text(line, { size: 7, color: "#0000ff", link: line, gap: 3.727 });
        lastWasLink = true;
      } else {
        const bullet = /^[•*-]\s+/.test(line);
        this.text(bullet ? line.replace(/^[•*-]\s+/, "") : line, {
          bullet, indent: bullet && addOn ? 9.75 : 0, gap: bullet || included ? 1.25 : 3,
        });
      }
    }
    this.y += lastWasLink ? 26.27 : 8;
  }

  notes(text: string) {
    const source = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    const first = source[0] || "";
    // Ordinary sentences remain note items, not orange headings.
    const hasHeading = /^(?:#{1,6}\s|\*\*.+\*\*$)/.test(first) ||
      (/[A-Z]/.test(first) && first === first.toUpperCase() && !/^[•*-]\s/.test(first));
    const rows: { text: string; heading: boolean; bullet: boolean; height: number }[] = [];
    source.forEach((raw, i) => {
      const heading = i === 0 && hasHeading;
      const value = heading ? raw.replace(/^#{1,6}\s+|^\*\*|\*\*$/g, "") : raw.replace(/^[•*-]\s+/, "");
      const lines = this.wrap(value, Q.width - 16.5 - (heading ? 0 : 6), heading ? 10 : 8, heading);
      lines.forEach((line, n) => rows.push({
        text: line, heading, bullet: !heading && n === 0,
        height: (heading ? 13.2 : Q.leading) + (n === lines.length - 1 ? 3 : 0),
      }));
    });
    if (!rows.length) return;
    const verticalPadding = 14.15; // 8.25pt above, 5.9pt below the last line.
    const fullHeight = rows.reduce((h, row) => h + row.height, verticalPadding);
    this.ensure(Math.min(fullHeight + 17.9, Q.bottom - Q.top));
    let offset = 0;
    while (offset < rows.length) {
      this.heading(offset ? "IMPORTANT NOTES (CONTINUED)" : "IMPORTANT NOTES", NAVY, 10, 48);
      const top = this.y;
      const room = Q.bottom - top - verticalPadding;
      let height = 0;
      let count = 0;
      while (offset + count < rows.length && height + rows[offset + count].height <= room) {
        height += rows[offset + count].height;
        count++;
      }
      this.doc.setFillColor(CREAM);
      this.doc.setDrawColor("#ffb000");
      this.doc.setLineWidth(1);
      this.doc.rect(Q.left, top, Q.width, height + verticalPadding, "FD");
      this.y += 8.25;
      rows.slice(offset, offset + count).forEach((row) => {
        const size = row.heading ? 10 : 8;
        font(this.doc, row.heading ? "bold" : "normal", size, row.heading ? Q.orange : Q.ink);
        const baseline = this.y + size * 0.9053;
        if (row.bullet) this.doc.text("•", Q.left + 8.25, baseline);
        this.doc.text(row.text, Q.left + 8.25 + (row.heading ? 0 : 6), baseline);
        this.y += row.height;
      });
      this.y += 5.9;
      offset += count;
      if (offset < rows.length) this.page();
    }
    this.y += 10;
  }
}

function quoteHeading(line: string): string | null {
  const value = line.trim();
  const plain = value.replace(/^#{1,6}\s+|^\*\*|\*\*$/g, "");
  if (/^#{1,6}\s/.test(value) || /^(?:ADD[ -]ON\s*:|KEY SPECIFICATIONS\b|WHAT IS INCLUDED\s*:?$)/i.test(plain)) return plain;
  return null;
}

/**
 * A link block drawn the way `narrative()` draws one, so the structured path
 * and the free-text path are the same ink on the same paper: the address in
 * the link blue, underlined and clickable.
 */
function quoteLinkLines(layout: QuotationLayout, url: string) {
  layout.ensure(32);
  layout.text(url, { size: 7, color: LINK_BLUE, link: url, gap: 3.727 });
}

export function quotePdf(quote: Quote, business: Letterhead, preparedBy = ""): Blob {
  const layout = new QuotationLayout();
  const { doc } = layout;
  const brand: Letterhead = { ...BUSINESS, ...business };
  const cur = quote.currency || "NGN";
  // Do not shorten model names or discard hand-edited multiline descriptions.
  const items = quote.items;
  const right = Q.left + Q.width;
  doc.setProperties({ title: `Quotation ${quote.ref}`, author: preparedBy || quote.created_by_name || brand.name });

  doc.setFillColor(NAVY);
  doc.rect(Q.left, 49.0963, Q.width, 88.5, "F");
  const panel = { x: 50.75, y: 57.3463, w: 90.75, h: 60.75 };
  doc.setFillColor(WHITE);
  doc.rect(panel.x, panel.y, panel.w, panel.h, "F");
  if (brand.logo) {
    const scale = Math.min(panel.w / brand.logo.width, panel.h / brand.logo.height);
    const w = brand.logo.width * scale;
    const h = brand.logo.height * scale;
    doc.addImage(brand.logo.dataUrl, "PNG", panel.x + (panel.w - w) / 2, panel.y + (panel.h - h) / 2, w, h);
  } else {
    font(doc, "bold", 11, NAVY);
    doc.text(brand.name, panel.x + panel.w / 2, panel.y + panel.h / 2 + 4, { align: "center", maxWidth: panel.w - 10 });
  }
  font(doc, "bold", 16, WHITE);
  doc.text("QUOTATION", right - 7.5, 70.8541, { align: "right" });
  font(doc, "normal", 6, "#eeece1");
  doc.text(brand.tagline || "", right - 7.5, 82.63, { align: "right", maxWidth: 340 });
  const contacts: { text: string; color: string; url?: string }[] = [
    ...(brand.website ? [{ text: "Website: ", color: "#ffb000" }, {
      text: brand.website, color: "#eeece1", url: /^https?:\/\//i.test(brand.website) ? brand.website : `https://${brand.website}`,
    }] : []),
    ...(brand.email ? [{ text: `${brand.website ? " | " : ""}Email: `, color: "#ffb000" }, {
      text: brand.email, color: "#eeece1", url: `mailto:${brand.email}`,
    }] : []),
  ];
  // Keep even custom contact settings inside the banner's right-hand area.
  const contactWidth = contacts.reduce((w, part) => w + doc.getTextWidth(part.text), 0);
  const contactSize = contactWidth > 390 ? 6 * 390 / contactWidth : 6;
  font(doc, "normal", contactSize);
  let contactX = right - 7.5 - contacts.reduce((w, part) => w + doc.getTextWidth(part.text), 0);
  contacts.forEach((part) => {
    doc.setTextColor(part.color);
    doc.text(part.text, contactX, 118.5);
    const width = doc.getTextWidth(part.text);
    if (part.url) {
      doc.link(contactX, 112.5, width, 7, { url: part.url });
      if (!part.url.startsWith("mailto:")) {
        doc.setDrawColor(part.color);
        doc.setLineWidth(0.45);
        doc.line(contactX, 119.4, contactX + width, 119.4);
      }
    }
    contactX += width;
  });

  layout.y = 150.4589;
  /* One bordered cell per fact, in two columns that share the line: the date
   * information on the left, who it was prepared for on the right. A fact with
   * nothing in it gets no cell at all, so a customer with no company shows no
   * empty box. */
  const metaGap = 6;
  const halfWidth = (Q.width - metaGap) / 2;
  layout.metaBlock([
    {
      origin: Q.left, width: halfWidth,
      rows: [
        { label: "DATE", text: longDate(quote.issued_on) },
        { label: "VALID UNTIL", text: quote.valid_until ? longDate(quote.valid_until) : "" },
      ],
    },
    {
      origin: Q.left + halfWidth + metaGap, width: halfWidth,
      rows: [
        { label: "PREPARED FOR", text: quote.customer_name },
        { label: "COMPANY", text: quote.customer_company },
        { label: "EMAIL", text: quote.customer_email, link: quote.customer_email ? `mailto:${quote.customer_email}` : undefined },
        { label: "PHONE", text: quote.customer_phone },
      ],
    },
  ]);
  layout.y += 10.15;

  // Preserve legacy machine descriptions separately from headed narrative sections.
  const detailText = (quote.details || "").replace(/\r\n?/g, "\n");
  const detailLines = detailText.split("\n");
  const headingAt = detailLines.findIndex((line) => quoteHeading(line));
  const preamble = (headingAt < 0 ? detailText : detailLines.slice(0, headingAt).join("\n")).trim();
  const narrative = headingAt < 0 ? "" : detailLines.slice(headingAt).join("\n");
  const described = items.filter((item) => DETAIL_FIELDS.some(([, key]) => !!String(item[key] ?? "").trim()));
  const machines: DetailLine[] = described.length ? described : items.length ? [items[0]] : [];
  if (!machines.length && (preamble || quote.suitable_for)) machines.push({ description: "" });

  /* What the lines already say must not be said again by the document's free
   * text: whichever blocks are printed from the line data are dropped here. */
  const hasLineField = (key: keyof Omit<DetailLine, "description">) =>
    machines.some((item) => !!String(item[key] ?? "").trim());
  const skipFromNarrative = [
    ...(hasLineField("included") ? [/^what is included\b/i] : []),
    ...(hasLineField("specs") ? [/^key specifications\b/i] : []),
    ...QUOTE_LINK_LABELS.filter(({ urlKey }) => hasLineField(urlKey)).map(({ label }) =>
      new RegExp(`^${label.replace(":", "\\s*:")}`, "i")),
  ];

  let usedPreamble = false;
  if (machines.length) {
    layout.heading("MACHINE DETAILS", NAVY, 10, 41);
    machines.forEach((item, i) => {
      if (i) layout.y += 6;
      let description = item.machine_description || "";
      if (i === 0 && preamble && !description.trim()) { description = preamble; usedPreamble = true; }
      else if (i === 0 && preamble === description.trim()) usedPreamble = true;
      const suitable = [item.suitable_for || "", ...(i === 0 && quote.suitable_for?.trim() !== item.suitable_for?.trim() ? [quote.suitable_for] : [])].filter(Boolean).join("\n");
      const fields: [string, string][] = [
        ["MACHINE NAME", item.description],
        ["DESCRIPTION", description],
        ["SUITABLE FOR", suitable],
        ["WHAT IS INCLUDED", item.included || ""],
        ["KEY SPECIFICATIONS", item.specs || ""],
      ];
      fields.forEach(([label, value]) => {
        if (!value) return;
        layout.row([
          { text: label, width: Q.width / 2, fill: Q.label, bold: true, color: NAVY, repeat: true },
          { text: value, width: Q.width / 2 },
        ], undefined, 20.3291, 8, label !== "MACHINE NAME");
      });
      for (const { label, urlKey } of QUOTE_LINK_LABELS) {
        const url = (item[urlKey] || "").trim();
        if (!url) continue;
        layout.ensure(34);
        layout.text(label, { bold: true, size: 8.5, color: NAVY, gap: 2 });
        quoteLinkLines(layout, url);
      }
    });
    layout.y += 10.15;
  }

  layout.heading(`MODEL & PRICING (${cur})`, NAVY, 10, 43);
  const widths = [Q.width * 0.4, Q.width * 0.25, Q.width * 0.35];
  const priceHeader = () => layout.row(["ITEM", "NOTES", `PRICE (${cur})`].map((text, i) => ({
    text, width: widths[i], fill: NAVY, bold: true, color: WHITE, align: "center",
  })), undefined, 21.75);
  priceHeader();
  items.forEach((item, i) => {
    const fill = i % 2 ? Q.alternate : WHITE;
    layout.row([
      { text: item.description || "—", width: widths[0], fill },
      { text: [item.qty !== 1 ? `Qty ${item.qty}` : "", item.note].filter(Boolean).join("\n"), width: widths[1], fill, align: "center" },
      { text: `${currencyPrefix(cur)}${amountText(item.line_total)}`, width: widths[2], fill, bold: true, color: Q.orange, align: "center" },
    ], priceHeader, 20.3291, 8, i !== 0);
  });
  // The approved quotation template lists model prices without a summed total.
  if (quote.tax_percent > 0) {
    layout.y += 4;
    layout.text(`VAT: ${amountText(quote.tax_percent)}% applies to the prices above.`);
  }
  layout.y += 10.15;
  if (preamble && !usedPreamble) layout.narrative(preamble, "ADDITIONAL DETAILS", skipFromNarrative);
  layout.narrative(narrative, "", skipFromNarrative);
  layout.narrative(quote.specs || "", "KEY SPECIFICATIONS", skipFromNarrative);
  const defaultNotes = quote.valid_until
    ? DEFAULT_QUOTE_NOTES.replace("Quotation validity: 7 days from the date of this quotation.", `Quotation valid until: ${longDate(quote.valid_until)}.`)
    : DEFAULT_QUOTE_NOTES;
  layout.notes(quote.notes || defaultNotes);
  layout.heading("NEXT STEP", NAVY, 10, 22);
  layout.narrative(quote.next_step || DEFAULT_QUOTE_NEXT);

  const website = (brand.website || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
  const team = brand.name.toLowerCase() === "brandsquare" ? "BrandSquare" : brand.name;
  const footer = [
    { text: "Thank you for your interest.  |  ", color: "#5b6673", bold: false },
    { text: `${team} Team`, color: NAVY, bold: true },
    { text: website ? `  |  ${website}` : "", color: Q.orange, bold: false },
  ];
  const pages = doc.getNumberOfPages();
  for (let page = 1; page <= pages; page++) {
    doc.setPage(page);
    const measure = (size: number) => footer.reduce((w, part) => {
      font(doc, part.bold ? "bold" : "normal", size, part.color);
      return w + doc.getTextWidth(part.text);
    }, 0);
    const size = Math.min(6, 6 * Q.width / Math.max(1, measure(6)));
    let x = (612 - measure(size)) / 2;
    footer.forEach((part) => {
      font(doc, part.bold ? "bold" : "normal", size, part.color);
      doc.text(part.text, x, 754.56);
      x += doc.getTextWidth(part.text);
    });
  }
  doc.setPage(pages);
  return doc.output("blob");
}

/** The same quotation as a WhatsApp message, for sending without an
 *  attachment — WhatsApp renders *this* as bold. */
export function quoteMessage(quote: Quote, businessName: string, preparedBy = ""): string {
  const amount = (value: number) => {
    const symbol = currency(quote.currency)?.symbol;
    const figure = amountText(value);
    return symbol && !SYMBOL_OK.has(symbol) ? `${quote.currency} ${figure}` : `${symbol ?? quote.currency + " "}${figure}`;
  };
  const author = preparedBy || quote.created_by_name;
  const items = cleanMachineLines(quote.items);
  const lines: string[] = [`*QUOTATION ${quote.ref}*`, businessName, ""];

  if (quote.customer_name) lines.push(`For: ${quote.customer_name}`);
  if (quote.valid_until) lines.push(`Valid until: ${longDate(quote.valid_until)}`);
  lines.push("");

  items.forEach((item, i) => {
    lines.push(`${i + 1}. ${item.description || "—"}`);
    lines.push(`   ${item.qty} × ${amount(item.unit_price)} = ${amount(item.line_total)}`);
  });

  lines.push("");
  lines.push(`Subtotal: ${amount(quote.subtotal)}`);
  if (quote.tax_percent > 0) lines.push(`VAT ${quote.tax_percent}%: ${amount(quote.tax_amount)}`);
  lines.push(`*TOTAL: ${amount(quote.total)}*`);
  if (author) {
    lines.push("");
    lines.push(`Prepared by ${author}`);
  }

  return lines.join("\n");
}

/* ---------------- the proforma invoice ---------------- */

export function invoicePdf(inv: Invoice, business: Letterhead): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const brand: Letterhead = { ...BUSINESS, ...business };
  const cur = inv.currency || "NGN";
  const items = cleanMachineLines(inv.items);

  let y = letterhead(doc, brand, "PROFORMA INVOICE");

  // ---- the four facts
  const facts = [
    ["Date", longDate(inv.issued_on)],
    ["Proforma No.", inv.invoice_no],
    ["Valid Until", longDate(inv.valid_until)],
    ["Currency", cur],
  ] as const;
  const col = CONTENT / 4;
  facts.forEach(([label, value], i) => {
    cell(doc, label, M + i * col, y, col, 8, {
      fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center",
    });
  });
  y += 8;
  facts.forEach(([, value], i) => {
    cell(doc, value, M + i * col, y, col, 11.5, {
      stroke: LINE, size: 9.2, bold: i === 1, align: "center",
    });
  });
  y += 11.5 + 9;

  // ---- bill to
  y = section(doc, "Bill to", M, y, { color: ORANGE, size: 9.5 });
  const billW = [30, CONTENT - 30];
  const bill: [string, string][] = [["Name", [inv.customer_name, inv.customer_company].filter(Boolean).join(" — ")]];
  if (inv.customer_location) bill.push(["Location", inv.customer_location]);
  if (inv.customer_phone) bill.push(["Phone", inv.customer_phone]);
  if (inv.customer_email) bill.push(["Email", inv.customer_email]);

  for (const [label, value] of bill) {
    const rh = 9;
    y = newPage(doc, y, rh);
    cell(doc, label, M, y, billW[0], rh, { stroke: LINE, bold: true, size: 8.8 });
    cell(doc, value || "—", M + billW[0], y, billW[1], rh, { stroke: LINE, size: 9 });
    y += rh;
  }
  y += 10;

  // ---- the lines
  y = newPage(doc, y, 27);
  y = section(doc, "Item details", M, y, { color: ORANGE, size: 9.5 });
  const itemW = [81, 25, 38, 36];
  const xQty = M + itemW[0];
  const xUnit = xQty + itemW[1];
  const xTotal = xUnit + itemW[2];

  const itemHeader = (top: number) => {
    cell(doc, "Description", M, top, itemW[0], 8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    cell(doc, "Quantity", xQty, top, itemW[1], 8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    cell(doc, "Unit Price", xUnit, top, itemW[2], 8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    cell(doc, "Total", xTotal, top, itemW[3], 8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    return top + 8;
  };
  y = itemHeader(y);

  items.forEach((item, i) => {
    const fill = i % 2 ? SOFT : WHITE;
    y = continuationRow(doc, y, [
      { text: item.description || "—", x: M, w: itemW[0], style: { stroke: LINE, size: 9, fill } },
      { text: String(item.qty), x: xQty, w: itemW[1], style: { stroke: LINE, size: 9, align: "center", fill } },
      { x: xUnit, w: itemW[2], style: { stroke: LINE, fill } },
      { x: xTotal, w: itemW[3], style: { stroke: LINE, fill } },
    ], {
      height: (n) => Math.max(13, n * 4.6 + 6),
      header: itemHeader,
      first: (top, h, multiline) => {
        const baseline = top + (multiline ? 2.6 + 9 * 0.3528 : h / 2 + 1.2);
        money(doc, item.unit_price, cur, xTotal - 2.4, baseline, { size: 9.2, decimals: true });
        money(doc, item.line_total, cur, RIGHT - 2.4, baseline, { bold: true, size: 9.4, decimals: true });
      },
    });
  });

  // Grand total, with the money column kept beside the figures above.
  y = newPage(doc, y, 11);
  cell(doc, "", M, y, xTotal - M, 11, { stroke: LINE });
  font(doc, "bold", 10.5, NAVY);
  doc.text("GRAND TOTAL", xTotal - 5, y + 7.2, { align: "right" });
  cell(doc, "", xTotal, y, itemW[3], 11, { stroke: LINE });
  money(doc, inv.total, cur, RIGHT - 2.4, y + 7.2, { bold: true, size: 10.5, color: ORANGE, decimals: true });
  y += 11 + 10;

  // ---- the words about each machine
  y = machineDetails(doc, y, items);

  // ---- payment terms
  const terms = (inv.payment_terms || "").split("\n").map((s) => s.trim()).filter(Boolean);
  if (terms.length) {
    y = newPage(doc, y, 18);
    y = section(doc, "Payment terms", M, y, { color: ORANGE, size: 9.5 });
    y = bullets(doc, terms, M, y, CONTENT, 9.2);
    y += 8;
  }

  // ---- bank details
  const bank: [string, string][] = [
    ["Bank Name", inv.bank_name],
    ["Account Name", inv.bank_account_name],
    ["Account Number", inv.bank_account_number],
    ["Swift Code", inv.bank_swift],
    ["Currency", inv.bank_currency],
  ].filter(([, value]) => !!value) as [string, string][];

  if (bank.length) {
    y = newPage(doc, y, bank.length * 9 + 16);
    y = section(doc, "Bank details", M, y, { color: ORANGE, size: 9.5 });
    for (const [label, value] of bank) {
      y = newPage(doc, y, 9);
      cell(doc, label, M, y, 42, 9, { stroke: LINE, bold: true, size: 8.8 });
      cell(doc, value, M + 42, y, CONTENT - 42, 9, { stroke: LINE, size: 9 });
      y += 9;
    }
    y += 12;
  }

  // ---- the two notes blocks
  const notes = (inv.notes || DEFAULT_INVOICE_NOTES).split("\n").map((s) => s.trim()).filter(Boolean);
  if (notes.length) {
    y = newPage(doc, y, 34);
    y = creamBox(doc, "IMPORTANT NOTES", notes, M, y, CONTENT, {
      fill: CREAM_DEEP, border: ORANGE, heading: ORANGE,
    });
    y += 10;
  }

  if (inv.next_step || DEFAULT_INVOICE_NEXT) {
    y = newPage(doc, y, 24);
    y = section(doc, "Next step", M, y, { color: ORANGE, size: 9.5 });
    paragraph(doc, inv.next_step || DEFAULT_INVOICE_NEXT, M, y + 2, CONTENT, 9.4);
  }

  footers(doc, brand);
  return doc.output("blob");
}

/* ---------------- the payment receipt ---------------- */

export function receiptPdf(
  rec: Receipt,
  business: Letterhead,
  stamp?: Letterhead["logo"] | null
): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const brand: Letterhead = { ...BUSINESS, ...business };
  const cur = rec.currency || "NGN";
  const hasTotal = rec.order_total > 0;
  const share = hasTotal
    ? rec.share_percent > 0
      ? rec.share_percent
      : Math.min(100, Math.round((rec.amount_received / rec.order_total) * 10000) / 100)
    : 0;
  const balance = rec.balance ?? Math.max(0, rec.order_total - rec.amount_received);
  const balanceShare = hasTotal ? Math.max(0, Math.round((100 - share) * 100) / 100) : 0;

  let y = letterhead(doc, brand, "PAYMENT RECEIPT");

  // ---- the four facts
  const facts = [
    ["RECEIPT NO.", rec.receipt_no, true],
    ["RECEIPT DATE", dashedDate(rec.receipt_date), false],
    ["PAYMENT DATE", dashedDate(rec.payment_date), false],
    ["CURRENCY", `${currencyName(cur)} (${cur})`, false],
  ] as const;
  const col = CONTENT / 4;
  facts.forEach(([label], i) => {
    cell(doc, label, M + i * col, y, col, 7, {
      fill: BAND, stroke: LINE, bold: true, size: 8, color: NAVY, align: "center",
    });
  });
  y += 7;
  facts.forEach(([, value, strong], i) => {
    cell(doc, value, M + i * col, y, col, 9, {
      stroke: LINE, size: 9.2, bold: strong, align: "center",
    });
  });
  y += 9 + 4;

  // ---- the amount, in the band
  const bandH = 14;
  const leftW = CONTENT * 0.56;
  doc.setFillColor(NAVY);
  doc.rect(M, y, leftW, bandH, "F");
  doc.setDrawColor(LINE);
  doc.setLineWidth(0.2);
  doc.rect(M, y, CONTENT, bandH, "S");
  doc.rect(M + leftW, y, CONTENT - leftW, bandH, "S");

  font(doc, "bold", 12.5, WHITE);
  doc.text("AMOUNT RECEIVED", M + 4, y + 6.2);
  font(doc, "normal", 7.8, "#c9d1e1");
  doc.text(rec.summary || (hasTotal ? `${share}% payment received` : "Payment received"), M + 4, y + 10.8);

  money(doc, rec.amount_received, cur, RIGHT - 6, y + 10.6, {
    bold: true, size: 17, color: GOLD, decimals: true,
  });
  y += bandH + 8;

  // ---- who paid
  y = section(doc, "Received from", M, y, { gap: 4.5 });
  const rw = [40, 50, 40, 50];
  const pairs: [string, string, string, string][] = [
    ["CUSTOMER NAME", rec.customer_name || "—", "PHONE NUMBER", rec.customer_phone || "—"],
    ["EMAIL ADDRESS", rec.customer_email || "—", "PAYMENT METHOD", rec.payment_method || "—"],
  ];
  for (const [l1, v1, l2, v2] of pairs) {
    y = newPage(doc, y, 6.8);
    cell(doc, l1, M, y, rw[0], 6.8, { stroke: LINE, fill: SOFT, bold: true, size: 8.2 });
    cell(doc, v1, M + rw[0], y, rw[1], 6.8, { stroke: LINE, size: 8.8 });
    cell(doc, l2, M + rw[0] + rw[1], y, rw[2], 6.8, { stroke: LINE, fill: SOFT, bold: true, size: 8.2 });
    cell(doc, v2, M + rw[0] + rw[1] + rw[2], y, rw[3], 6.8, { stroke: LINE, size: 8.8 });
    y += 6.8;
  }
  y += 7;

  // ---- the order
  y = newPage(doc, y, 18.3);
  y = section(doc, "Order details", M, y, { gap: 4.5 });
  const ow = [CONTENT - 62, 27, 35];
  const orderHeader = (top: number) => {
    cell(doc, "ITEM", M, top, ow[0], 6.8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    cell(doc, "QTY", M + ow[0], top, ow[1], 6.8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    cell(doc, `ORDER TOTAL (${cur})`, M + ow[0] + ow[1], top, ow[2], 6.8, {
      fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center",
    });
    return top + 6.8;
  };
  y = orderHeader(y);

  const lines = cleanMachineLines(
    rec.items.length
      ? rec.items
      : [{ description: rec.summary || "Payment received", qty: 1, line_total: rec.order_total || rec.amount_received }]
  );

  lines.forEach((item) => {
    y = continuationRow(doc, y, [
      { text: item.description || "—", x: M, w: ow[0], style: { stroke: LINE, size: 9 } },
      { text: String(item.qty), x: M + ow[0], w: ow[1], style: { stroke: LINE, size: 9, align: "center" } },
      { x: M + ow[0] + ow[1], w: ow[2], style: { stroke: LINE } },
    ], {
      height: (n) => n === 1 ? 7 : n * 4.4 + 5.6,
      header: orderHeader,
      first: (top, _h, multiline) => money(doc, item.line_total, cur, RIGHT - 2.4,
        top + (multiline ? 2.6 + 9 * 0.3528 : 4.6), { bold: true, size: 9.2, color: ORANGE, decimals: true }),
    });
  });
  y += 7;

  // ---- the words about each machine
  y = machineDetails(doc, y, lines);

  // ---- payment summary
  // Only where there is an order total to divide: a receipt written by hand
  // for money received on its own has no share and no balance to show.
  if (hasTotal) {
    y = newPage(doc, y, 4.5 + 6.8 * 4);
    y = section(doc, "Payment summary", M, y, { gap: 4.5 });
    const sw = [CONTENT - 94, 27, 37, 30];
    const xSummaryAmount = M + sw[0] + sw[1] + sw[2];
    cell(doc, "DESCRIPTION", M, y, sw[0], 6.8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    cell(doc, "SHARE", M + sw[0], y, sw[1], 6.8, { fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center" });
    cell(doc, `AMOUNT (${cur})`, M + sw[0] + sw[1], y, sw[2], 6.8, {
      fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center",
    });
    cell(doc, "STATUS", xSummaryAmount, y, sw[3], 6.8, {
      fill: NAVY, bold: true, size: 8.6, color: WHITE, align: "center",
    });
    y += 6.8;

    const summaryRows: [string, string, number, string, boolean][] = [
      ["Total order value (contract value)", "100%", rec.order_total, "—", false],
      [`Upfront payment (this receipt)`, `${amountText(share)}%`, rec.amount_received, "RECEIVED", true],
      ["Balance remaining", `${amountText(balanceShare)}%`, balance, "PENDING", false],
    ];
    for (const [label, shareText, amount, status, strong] of summaryRows) {
      y = newPage(doc, y, 6.8);
      const fill = strong ? CREAM : WHITE;
      cell(doc, label, M, y, sw[0], 6.8, { stroke: LINE, size: 9, bold: strong, fill });
      cell(doc, shareText, M + sw[0], y, sw[1], 6.8, { stroke: LINE, size: 9, align: "center", fill });
      cell(doc, "", M + sw[0] + sw[1], y, sw[2], 6.8, { stroke: LINE, fill });
      money(doc, amount, cur, xSummaryAmount - 2.4, y + 4.6, { bold: strong, size: 9.2, color: strong ? ORANGE : INK, decimals: true });
      cell(doc, status, xSummaryAmount, y, sw[3], 6.8, {
        stroke: LINE, size: 8.4, bold: status !== "—", align: "center", fill,
      });
      y += 6.8;
    }
    y += 2;
  }

  // ---- the terms in a sentence
  const terms = rec.terms || DEFAULT_RECEIPT_TERMS;
  font(doc, "bold", 8.6, INK);
  const termsX = M + doc.getTextWidth("Payment terms:") + 2;
  font(doc, "normal", 8.6, INK);
  const termLines = doc.splitTextToSize(terms, CONTENT - (termsX - M)) as string[];
  const termsH = Math.max(8, termLines.length * 4.1 + 3) + 4;
  y = newPage(doc, y, termsH);
  font(doc, "bold", 8.6, INK);
  doc.text("Payment terms:", M, y + 4);
  font(doc, "normal", 8.6, INK);
  termLines.forEach((line, i) => doc.text(line, termsX, y + 4 + i * 4.1));
  y += termsH;

  // ---- important notes
  const firstLine = (rec.customer_company || rec.customer_name || "the customer").trim();
  const itemWord = lines.length === 1 ? "one (1) item" : `${lines.length} items`;
  const custom = rec.notes.split("\n").map((s) => s.trim()).filter(Boolean);
  const shareClause = hasTotal
    ? ` (${amountText(share)}% of the total order value of ${currencyPrefix(cur)}${amountText(rec.order_total, 2)})`
    : "";
  const noteItems = [
    `${brand.name} confirms receipt of ${currencyPrefix(cur)}${amountText(rec.amount_received, 2)}${shareClause} from ${firstLine} toward ${itemWord} listed above.`,
    ...(hasTotal
      ? [`The remaining balance of ${currencyPrefix(cur)}${amountText(balance, 2)} (${amountText(balanceShare)}%) is due when the goods are ready to ship from our warehouse/factory in China to the destination.`]
      : []),
    "Ownership of the machine transfers fully only after the balance has been paid in full and confirmed by " + brand.name + ".",
    "This is a payment receipt for the deposit received. It is not a final commercial invoice for the full order value.",
    "Shipping, import duties and last-mile delivery (if applicable) are as agreed in the related quotation / proforma invoice for this order.",
    `Please keep this receipt and quote Receipt No. ${rec.receipt_no} in all correspondence regarding this order.`,
    ...custom,
  ];

  const statusHeading = `PAYMENT STATUS: ${hasTotal ? `${amountText(share)}% RECEIVED | ${amountText(balanceShare)}% BALANCE OUTSTANDING` : "RECEIVED"}`;
  // Reserve the sign-off with the notes to avoid an isolated seal on the next page.
  const seal = 34;
  const signatory = "Mr Godwin";
  const title = "Managing Director";
  const leftWidth = CONTENT - seal - 12;
  font(doc, "bold", 8.8, INK);
  const nameLines = doc.splitTextToSize(`Name: ${signatory}`, leftWidth) as string[];
  font(doc, "normal", 8.8, INK);
  const positionLines = doc.splitTextToSize(`Position: ${title}`, leftWidth) as string[];
  const groupHeight = 3.2 + 3.2 + (nameLines.length + positionLines.length) * 4.6;
  const bodyHeight = Math.max(seal, groupHeight);
  const paymentLine = `Payment of ${currencyPrefix(cur)}${amountText(rec.amount_received, 2)} received.`;
  font(doc, "normal", 8.2, MUTED);
  const paymentLines = doc.splitTextToSize(paymentLine, leftWidth) as string[];
  const rowHeight = bodyHeight + 3 + paymentLines.length * 3.8;

  // Reserve the existing cream box's actual height after a continued order,
  // including its section heading (same metrics as creamBox below).
  const noteLineH = 8.2 * 0.3528 * 1.28;
  font(doc, "bold", 9.2, ORANGE);
  const noteHeadingH = doc.splitTextToSize(statusHeading, CONTENT - 6).length * noteLineH;
  font(doc, "normal", 8.2, INK);
  const noteBodyH = noteItems.reduce((h, text) => h + doc.splitTextToSize(text, CONTENT - 10.6).length * noteLineH + 0.9, 0);
  const notesHeight = 4.5 + 6 + noteHeadingH + 2.4 + noteBodyH;
  const signedNotesHeight = notesHeight + 5 + rowHeight;
  y = newPage(doc, y, signedNotesHeight <= BOTTOM - 24 ? signedNotesHeight : notesHeight);
  y = section(doc, "Important notes & terms", M, y, { gap: 4.5 });
  y = creamBox(
    doc,
    statusHeading,
    noteItems,
    M,
    y,
    CONTENT,
    { fill: CREAM, border: GOLD, heading: ORANGE, size: 8.2, leading: 1.28, itemGap: 0.9, pad: 3 }
  );
  y += 5;

  // Centre the name beside the seal; align the acknowledgement and date baselines.
  y = newPage(doc, y, rowHeight);
  let signY = y + (bodyHeight - groupHeight) / 2 + 3.2;
  font(doc, "bold", 9, INK);
  doc.text("Signed:", M, signY);
  signY += 6.4;
  font(doc, "bold", 8.8, INK);
  nameLines.forEach((line) => { doc.text(line, M, signY); signY += 4.6; });
  font(doc, "normal", 8.8, INK);
  positionLines.forEach((line) => { doc.text(line, M, signY); signY += 4.6; });

  if (stamp) {
    const scale = Math.min(seal / stamp.width, seal / stamp.height);
    const w = stamp.width * scale;
    const h = stamp.height * scale;
    doc.addImage(stamp.dataUrl, "PNG", RIGHT - seal + (seal - w) / 2, y + (bodyHeight - h) / 2, w, h);
  }
  const bottomBaseline = y + rowHeight - 1;
  font(doc, "normal", 8.2, MUTED);
  paymentLines.forEach((line, i) => doc.text(line, M, bottomBaseline - (paymentLines.length - 1 - i) * 3.8));
  font(doc, "bold", 8.8, INK);
  doc.text(`Date: ${dashedDate(rec.receipt_date)}`, RIGHT, bottomBaseline, { align: "right" });

  footers(doc, brand, "Thank you for your business. This is an official payment receipt.");
  return doc.output("blob");
}

/** A figure with its symbol for running text; NGN's glyph is not in the PDF
 *  fonts, so running text writes the code instead. */
function currencyPrefix(code: string): string {
  const s = safeSymbol(code);
  return s ? s : `${code} `;
}

/* ---------------- the catalogue ---------------- */

export function cataloguePdf(items: CatalogueItem[], business: Letterhead): Blob {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const brand: Letterhead = { ...BUSINESS, ...business };

  let y = letterhead(doc, brand, "PRODUCT CATALOGUE");

  font(doc, "normal", 8.8, MUTED);
  doc.text(
    "Industrial machinery for milling, processing, packaging and production. Prices are list prices and exclude shipping.",
    M,
    y
  );
  y += 12;

  // Grouped by category, the way a buyer reads a catalogue.
  const groups = new Map<string, CatalogueItem[]>();
  for (const item of items) {
    const key = item.category || "Machinery";
    const list = groups.get(key) ?? [];
    list.push(item);
    groups.set(key, list);
  }

  const widths = [52, 26, 70, 32];
  const xModel = M + widths[0];
  const xSpec = xModel + widths[1];
  const xPrice = xSpec + widths[2];

  for (const [category, group] of groups) {
    y = newPage(doc, y, 24);
    doc.setFillColor(NAVY);
    doc.rect(M, y, CONTENT, 8, "F");
    font(doc, "bold", 9.2, WHITE);
    doc.text(category.toUpperCase(), M + 3, y + 5.6);
    y += 8;

    cell(doc, "MACHINE", M, y, widths[0], 7.5, { fill: BAND, stroke: LINE, bold: true, size: 8, color: NAVY });
    cell(doc, "MODEL", xModel, y, widths[1], 7.5, { fill: BAND, stroke: LINE, bold: true, size: 8, color: NAVY });
    cell(doc, "KEY SPECIFICATIONS", xSpec, y, widths[2], 7.5, {
      fill: BAND, stroke: LINE, bold: true, size: 8, color: NAVY,
    });
    cell(doc, "PRICE", xPrice, y, widths[3], 7.5, { fill: BAND, stroke: LINE, bold: true, size: 8, color: NAVY });
    y += 7.5;

    group.forEach((item, i) => {
      const spec = [item.description, item.specs].filter(Boolean).join("\n");
      const included = (item.included || "").trim();
      const links = QUOTE_LINK_LABELS
        .map(({ label, urlKey }) => ({ label, url: (item[urlKey] || "").trim() }))
        .filter((link) => !!link.url);
      font(doc, "normal", 8.6, INK);
      const nameLines = doc.splitTextToSize(item.name || "—", widths[0] - 5.2) as string[];
      const specLines = doc.splitTextToSize(spec || "—", widths[2] - 5.2) as string[];
      // What comes with the machine is a delivery list, so it reads under the
      // table rather than squeezed into a fifth column beside a price.
      const includedLines = included ? doc.splitTextToSize(included, CONTENT - 9.2) as string[] : [];
      const rh = Math.max(12, Math.max(nameLines.length, specLines.length, 1) * 4.1 + 6);
      const detailH = includedLines.length ? 4.6 + includedLines.length * 3.9 + 2.4 : 0;
      const linkH = links.length ? links.length * 8.6 + 2 : 0;
      y = newPage(doc, y, rh + detailH + linkH);

      const fill = i % 2 ? SOFT : WHITE;
      cell(doc, item.name || "—", M, y, widths[0], rh, { stroke: LINE, size: 9, bold: true, fill });
      cell(doc, item.model || "—", xModel, y, widths[1], rh, { stroke: LINE, size: 8.6, fill });
      cell(doc, spec || "—", xSpec, y, widths[2], rh, { stroke: LINE, size: 8.4, color: MUTED, fill });
      cell(doc, "", xPrice, y, widths[3], rh, { stroke: LINE, fill });
      money(doc, item.price, item.currency || "USD", RIGHT - 2.4, y + rh / 2 + 1.2, {
        bold: true, size: 9.4, color: ORANGE,
      });
      y += rh;

      if (includedLines.length) {
        font(doc, "bold", 7.6, MUTED);
        doc.text("WHAT IS INCLUDED", M + 1.5, y + 4.6);
        font(doc, "normal", 8.2, INK);
        includedLines.forEach((line, n) => doc.text(line, M + 1.5, y + 4.6 + 3.9 + n * 3.9));
        y += 4.6 + includedLines.length * 3.9 + 2.4;
      }
      for (const link of links) {
        font(doc, "bold", 7.8, NAVY);
        const labelWidth = doc.getTextWidth(link.label) + 2;
        doc.text(link.label, M + 1.5, y + 4.4);
        const lines = wrapUrl(doc, link.url, CONTENT - labelWidth - 3);
        lines.forEach((line, n) => {
          const baseline = y + 4.4 + n * 3.8;
          font(doc, "normal", 8, LINK_BLUE);
          doc.text(line, M + 1.5 + labelWidth, baseline);
          const w = doc.getTextWidth(line);
          doc.setDrawColor(LINK_BLUE);
          doc.setLineWidth(0.2);
          doc.line(M + 1.5 + labelWidth, baseline + 0.7, M + 1.5 + labelWidth + w, baseline + 0.7);
          doc.link(M + 1.5 + labelWidth, baseline - 2.4, w, 3.4, { url: link.url });
        });
        y += Math.max(8.6, lines.length * 3.8 + 4);
      }
      if (links.length) y += 2;
    });

    y += 8;
  }

  if (!items.length) {
    paragraph(doc, "No machines have been added to the catalogue yet.", M, y + 4, CONTENT, 10, MUTED);
  }

  footers(doc, brand, "Prices and availability are subject to change without notice.");
  return doc.output("blob");
}

/** Read a local image into something jsPDF can draw without a network call
 *  at draw time. Both the document logo and the receipt stamp go through it. */
export async function loadImageData(src: string): Promise<Letterhead["logo"]> {
  try {
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error(src));
      img.src = src;
    });

    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.drawImage(image, 0, 0);

    return {
      dataUrl: canvas.toDataURL("image/png"),
      width: image.naturalWidth,
      height: image.naturalHeight,
    };
  } catch {
    // Artwork is decoration. A missing image is not a reason to refuse a paper.
    return null;
  }
}

// Documents use the coloured artwork from the approved receipt, not the white website wordmark.
export function loadLogo(src = "/logo-document.png"): Promise<Letterhead["logo"]> {
  return loadImageData(src);
}

/** The circular company seal that goes on a payment receipt. */
export function loadReceiptStamp(): Promise<Letterhead["logo"]> {
  return loadImageData("/receipt-stamp.png");
}
