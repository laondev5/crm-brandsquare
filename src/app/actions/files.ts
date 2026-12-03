"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { deleteLeadFile, uploadLeadFile, uploadOrgFile } from "@/lib/queries";
import { orgFilePass, type UploadPass } from "@/lib/wa-upload";
import { ApiError } from "@/lib/api";
import type { LeadFile, OrgFileCategory } from "@/lib/types";

type Result = { files: LeadFile[] } | { error: string };

/**
 * Permission for the browser to hand one company file straight to WordPress.
 *
 * It exists because of a ceiling nobody can raise: the host refuses any request
 * body over 4.5 MB before the dashboard's own code runs. A company's paperwork
 * — a scanned certificate, a logo pack — goes over that easily, and trying to
 * push it through the save button is what produced "the connection was
 * interrupted" on a company that had, in fact, been created.
 */
export async function orgFilePassAction(orgId: number): Promise<UploadPass | { error: string }> {
  const me = await requireUser();
  if (!orgId) return { error: "Save the company before attaching its files." };
  return orgFilePass(orgId, me);
}

/**
 * Uploads are capped here as well as by WordPress.
 *
 * PHP's own limit produces an HTML error page rather than a JSON error, which
 * surfaces as an unhelpful parse failure, and by then the whole file has
 * already crossed the wire. Refusing early costs nothing and can actually say
 * what went wrong.
 */
const MAX_BYTES = 20 * 1024 * 1024;

export async function uploadFileAction(leadId: number, form: FormData): Promise<Result> {
  const me = await requireUser();

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file to attach." };
  }
  if (file.size > MAX_BYTES) {
    return { error: `That file is ${Math.round(file.size / 1024 / 1024)} MB. The limit is 20 MB.` };
  }

  try {
    const res = await uploadLeadFile(leadId, me, file);
    revalidatePath(`/leads/${leadId}`);
    return { files: res.files ?? [] };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    return { error: "Could not attach that file." };
  }
}

/**
 * The fallback route: a company file carried through the dashboard.
 *
 * Only worth trying when the direct upload was refused, and only for something
 * small enough to survive the host's body limit -- which is why the caller
 * checks the size before it bothers.
 */
export async function uploadOrgFileAction(
  orgId: number,
  form: FormData,
  category?: OrgFileCategory
): Promise<Result> {
  const me = await requireUser();

  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a file to attach." };
  }
  if (file.size > MAX_BYTES) {
    return { error: `That file is ${Math.round(file.size / 1024 / 1024)} MB. The limit is 20 MB.` };
  }

  try {
    const res = await uploadOrgFile(orgId, me, file, category);
    revalidatePath(`/organizations/${orgId}`);
    return { files: res.files ?? [] };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    return { error: "Could not attach that file." };
  }
}

export async function deleteOrgFileAction(orgId: number, fileId: number): Promise<Result> {
  const me = await requireUser();
  try {
    const res = await deleteLeadFile(fileId, me);
    revalidatePath(`/organizations/${orgId}`);
    return { files: res.files ?? [] };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    return { error: "Could not remove that file." };
  }
}

export async function deleteFileAction(leadId: number, fileId: number): Promise<Result> {
  const me = await requireUser();
  try {
    const res = await deleteLeadFile(fileId, me);
    revalidatePath(`/leads/${leadId}`);
    return { files: res.files ?? [] };
  } catch (e) {
    if (e instanceof ApiError) return { error: e.message };
    return { error: "Could not remove that file." };
  }
}
