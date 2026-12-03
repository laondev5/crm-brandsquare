import { orgFilePassAction, uploadOrgFileAction } from "@/app/actions/files";
import type { OrgFileCategory } from "@/lib/types";

/**
 * Getting chosen files onto a company record.
 *
 * The bytes go from the browser straight to WordPress, not through the
 * dashboard. A server action is a POST to the dashboard itself, and the host
 * turns away any request body over 4.5 MB before our code runs — which is why
 * a scanned certificate used to end in "the connection was interrupted" on a
 * company that had, in fact, been created. The dashboard stays as a fallback
 * for anything small enough to fit through it.
 */

/** Above this a file cannot cross the dashboard, so the fallback is pointless. */
const THROUGH_DASHBOARD_MAX = 4 * 1024 * 1024;

/** WordPress' own ceiling, and the one the dashboard quotes back. */
const MAX_FILE_BYTES = 20 * 1024 * 1024;

export interface PendingOrgFile {
  category: OrgFileCategory;
  file: File;
}

/**
 * Attach every file to an existing company and return one sentence per file
 * that did not land. An empty array means all of them did.
 */
export async function sendOrgFiles(orgId: number, items: PendingOrgFile[]): Promise<string[]> {
  if (!items.length) return [];

  const tooBig = items.filter((item) => item.file.size > MAX_FILE_BYTES);
  if (tooBig.length) {
    return [
      `Not attached — ${tooBig.map((item) => `${item.file.name} (${humanMb(item.file.size)})`).join(", ")} over the 20 MB limit.`,
    ];
  }

  const pass = await orgFilePassAction(orgId);
  if ("error" in pass) return [pass.error];

  const problems: string[] = [];
  for (const item of items) {
    const error = await sendOne(orgId, pass, item);
    if (error) problems.push(`${item.file.name}: ${error}`);
  }
  return problems.length > 1
    ? ["These files did not attach — the company itself is saved.", ...problems.map((p) => `· ${p}`)]
    : problems;
}

async function sendOne(
  orgId: number,
  pass: { url: string; ticket: string },
  item: PendingOrgFile
): Promise<string | null> {
  const direct = new FormData();
  direct.append("file", item.file, item.file.name);
  direct.append("ticket", pass.ticket);
  direct.append("category", item.category);

  let message = "";
  try {
    const res = await fetch(pass.url, { method: "POST", body: direct });
    if (res.ok) return null;
    const body = await res.json().catch(() => null);
    message = body?.message || `the website refused it (HTTP ${res.status}).`;
  } catch {
    message = "the website could not be reached.";
  }

  // The direct route is the new one. If it fails for a file the dashboard can
  // still carry, spend the second attempt rather than losing the upload.
  if (item.file.size > THROUGH_DASHBOARD_MAX) return message;

  const relay = new FormData();
  relay.append("file", item.file, item.file.name);
  const fallback = await uploadOrgFileAction(orgId, relay, item.category);
  return "error" in fallback ? fallback.error : null;
}

function humanMb(bytes: number) {
  return `${Math.round(bytes / 1024 / 1024)} MB`;
}
