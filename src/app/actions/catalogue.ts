"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { isAdminRole, hasPermission, readMoney, type CatalogueItem } from "@/lib/types";
import {
  addCatalogueItemIfAbsent,
  createCatalogueItem,
  deleteCatalogueItem,
  listCatalogue,
  updateCatalogueItem,
  type CatalogueInput,
} from "@/lib/queries";
import { ApiError } from "@/lib/api";

type Fail = { error: string };

function fail(e: unknown, fallback: string): Fail {
  return { error: e instanceof ApiError ? e.message : fallback };
}

export async function loadDocumentCatalogueAction(): Promise<{ items: CatalogueItem[] } | Fail> {
  await requireUser();
  try {
    const { items } = await listCatalogue({ active: true });
    return { items: items.filter((item) => item.active) };
  } catch {
    return { error: "Could not load the catalogue. Try again, or add a line manually." };
  }
}

function readForm(form: FormData): CatalogueInput {
  const text = (key: string) => String(form.get(key) ?? "").trim();
  return {
    name: text("name"),
    model: text("model"),
    category: text("category"),
    description: text("description"),
    suitable_for: text("suitable_for"),
    specs: text("specs"),
    included: text("included"),
    breakdown_url: text("breakdown_url"),
    product_video_url: text("product_video_url"),
    price: readMoney(text("price")),
    currency: text("currency") || "USD",
    image_url: text("image_url"),
    active: form.get("active") === "1",
    position: Number(form.get("position")) || 0,
  };
}

/** A machine as it stands on one line of a quotation, invoice or receipt. */
export interface DocumentLineMachine {
  name: string;
  model?: string;
  category?: string;
  description?: string;
  suitable_for?: string;
  included?: string;
  specs?: string;
  breakdown_url?: string;
  product_video_url?: string;
  image_url?: string;
  /** As typed on the document, in the document's own currency. */
  price?: string;
  currency?: string;
}

/**
 * The "Add to catalogue" button on a document line.
 *
 * A rep who has just described a machine on a quotation should not have to
 * open the catalogue and type it again, and an admin who fills the machine
 * fields by hand should be able to hand them to the catalogue in one click.
 * Whether the machine is already listed is answered by the plugin, inside a
 * lock, by model first and name second -- so two people pressing the button on
 * the same machine on the same day leave one catalogue entry, not two.
 */
export async function addDocumentLineToCatalogueAction(
  line: DocumentLineMachine
): Promise<{ item: CatalogueItem; existing: boolean } | Fail> {
  const me = await requireUser();
  const selling = isAdminRole(me.role) || (me.role === "subadmin" && hasPermission(me, "add_leads"));
  if (!selling) {
    return { error: "Only an admin or a sales rep who adds leads can put a machine in the catalogue." };
  }

  const name = (line.name || "").trim();
  if (!name) return { error: "This line has no machine name to add to the catalogue." };

  const figure = readMoney(line.price ?? "");
  const input: CatalogueInput = {
    name,
    model: (line.model || "").trim(),
    category: (line.category || "").trim(),
    description: (line.description || "").trim(),
    suitable_for: (line.suitable_for || "").trim(),
    included: (line.included || "").trim(),
    specs: (line.specs || "").trim(),
    breakdown_url: (line.breakdown_url || "").trim(),
    product_video_url: (line.product_video_url || "").trim(),
    image_url: (line.image_url || "").trim(),
    currency: (line.currency || "").trim().toUpperCase() || "USD",
    active: true,
  };
  if (figure > 0) input.price = figure;

  try {
    const res = await addCatalogueItemIfAbsent(me, input);
    if (!res?.item?.id) return { error: "The CRM could not confirm the catalogue changed. Check the catalogue before trying again." };
    revalidatePath("/catalogue");
    revalidatePath(`/catalogue/${res.item.id}`);
    return { item: res.item, existing: res.existing === true };
  } catch (e) {
    return fail(e, "Could not add this machine to the catalogue.");
  }
}

export type CatalogueFormState = { ok?: true; item?: CatalogueItem; existing?: boolean; error?: string } | null;

export async function saveCatalogueAction(
  _prev: CatalogueFormState,
  form: FormData
): Promise<CatalogueFormState> {
  const me = await requireUser();
  const id = Number(form.get("id"));
  // Listing a machine is part of selling; putting it right afterwards is not.
  // A sales rep who adds leads may add one, and the plugin's "already listed?"
  // check runs first, so a duplicate never reaches the sheet.
  const mayAdd = isAdminRole(me.role) || (me.role === "subadmin" && hasPermission(me, "add_leads"));
  if (!mayAdd) return { error: "You do not have permission to change the catalogue." };
  if (id > 0 && !isAdminRole(me.role)) {
    return { error: "Only an admin can change a machine that is already listed." };
  }

  const input = readForm(form);
  if (!input.name) return { error: "Give the machine a name." };

  try {
    const res = id > 0
      ? await updateCatalogueItem(me, id, input)
      : isAdminRole(me.role)
        ? await createCatalogueItem(me, input)
        : await addCatalogueItemIfAbsent(me, input);
    if (!res?.item?.id) return { error: "The CRM could not confirm the machine was saved. Check the catalogue before trying again." };
    revalidatePath("/catalogue");
    revalidatePath(`/catalogue/${res.item.id}`);
    return { ok: true, item: res.item, existing: "existing" in res ? res.existing === true : false };
  } catch (e) {
    return fail(e, "Could not save the catalogue item.");
  }
}

export async function deleteCatalogueAction(id: number): Promise<{ ok: true } | Fail> {
  const me = await requireUser();
  if (!isAdminRole(me.role)) return { error: "Only an admin can change the catalogue." };

  try {
    await deleteCatalogueItem(me, id);
    revalidatePath("/catalogue");
    return { ok: true };
  } catch (e) {
    return fail(e, "Could not remove the catalogue item.");
  }
}
