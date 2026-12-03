"use client";

import { useState, useTransition, type FormEvent } from "react";
import { useRouter, unstable_rethrow } from "next/navigation";
import { saveOrganizationAction } from "@/app/actions/organizations";
import { sendOrgFiles, type PendingOrgFile } from "@/lib/org-files-client";
import FileDropzone from "@/components/file-dropzone";
import { useToast } from "@/components/toast-provider";
import { ORG_STATUSES, ORG_TYPES, type DashUser, type Organization, type OrgFileCategory, type OrgType } from "@/lib/types";

/** The create form files, filed under the three profiles a company is built on. */
const FILE_GROUPS: { category: OrgFileCategory; label: string; note: string; accept?: string }[] = [
  {
    category: "profile",
    label: "Company profile",
    note: "The logo that goes on your documents, plus letterhead or brochure if they have them.",
    accept: "image/*,application/pdf",
  },
  {
    category: "contact",
    label: "Contact person profile",
    note: "The signature, ID or business card of the person who signs.",
  },
  {
    category: "verification",
    label: "Verification documents",
    note: "Registration, KYC, tax identification — what you check before a deal is signed.",
  },
];

export default function OrganizationForm({
  organization = null,
  owners = [],
  canAssignOwner = false,
}: {
  organization?: Organization | null;
  owners?: DashUser[];
  canAssignOwner?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [attaching, setAttaching] = useState(false);
  const { notify, dismiss } = useToast();
  const [kind, setKind] = useState<OrgType>(organization?.org_type ?? "partner");
  const [picked, setPicked] = useState<Record<OrgFileCategory, File[]>>({
    document: [],
    profile: [],
    contact: [],
    verification: [],
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = new FormData(event.currentTarget);

    // The files are held back and sent once the company exists, so the record
    // itself crosses the wire as text — file bytes never ride the request body
    // up to the host's 4.5 MB ceiling.
    const queued: PendingOrgFile[] = organization
      ? []
      : FILE_GROUPS.flatMap((group) => picked[group.category].map((file) => ({ category: group.category, file })));

    dismiss();
    startTransition(async () => {
      try {
        const result = await saveOrganizationAction(null, form);
        if (result?.error) {
          notify(result.error);
          return;
        }
        if (!result?.ok || !result.organization?.id) {
          notify("The CRM could not confirm the save. Your details are still here. Check Companies before trying again.");
          return;
        }

        const id = result.organization.id;
        setAttaching(true);
        const problems = organization ? [] : await sendOrgFiles(id, queued);
        setAttaching(false);

        const saved = organization ? "Company updated." : "Company created.";
        notify(
          problems.length ? `${saved} These did not attach: ${problems.join(" ")} Add them from the company page.` : saved,
          problems.length ? "warning" : "success"
        );
        if (!organization) router.replace(`/organizations/${id}`);
        else router.refresh();
      } catch (error) {
        unstable_rethrow(error);
        setAttaching(false);
        notify("The connection was interrupted. Your details are still here. Check Companies before trying again to avoid a duplicate.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="card qt-form" aria-busy={pending}>
      <input type="hidden" name="id" value={organization?.id ?? ""} />

      <h2>{organization ? "Company details" : "Create company"}</h2>
      <p style={{ fontSize: 12.5, color: "var(--muted)", margin: "0 0 14px", lineHeight: 1.5 }}>
        Maintain company information, contact details and ownership for related sales and documents.
      </p>

      <div className="qt-grid">
        <label className="f">
          <span>
            Name <b style={{ color: "var(--p)" }}>*</b>
          </span>
          <input type="text" name="name" required defaultValue={organization?.name ?? ""} placeholder="Namdi Agro Ltd" />
        </label>
        <label className="f">
          <span>Kind</span>
          <select name="org_type" value={kind} onChange={(e) => setKind(e.target.value as OrgType)}>
            {ORG_TYPES.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        {kind === "other" && (
          <label className="f">
            <span>Kind of partnership</span>
            <input
              type="text"
              name="org_type_other"
              required
              maxLength={60}
              defaultValue={organization?.org_type_other ?? ""}
              placeholder="Logistics partner, franchisee, distributor…"
            />
          </label>
        )}
        <label className="f">
          <span>Status</span>
          <select name="status" defaultValue={organization?.status ?? "prospect"}>
            {ORG_STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="f">
          <span>Sector</span>
          <input type="text" name="sector" defaultValue={organization?.sector ?? ""} placeholder="Agro-processing" />
        </label>
        <label className="f">
          <span>Website</span>
          <input type="text" name="website" defaultValue={organization?.website ?? ""} placeholder="namdiagro.com" />
        </label>
        <label className="f">
          <span>Country</span>
          <input type="text" name="country" defaultValue={organization?.country ?? ""} placeholder="Nigeria" />
        </label>
        <label className="f">
          <span>Location</span>
          <input type="text" name="location" defaultValue={organization?.location ?? ""} placeholder="Port Harcourt, Rivers" />
        </label>
        <label className="f">
          <span>Company source</span>
          <input type="text" name="source" defaultValue={organization?.source ?? ""} placeholder="Referral, exhibition, website" />
        </label>
      </div>

      <h2 style={{ marginTop: 18 }}>Primary contact</h2>
      <div className="qt-grid">
        <label className="f">
          <span>Contact name</span>
          <input type="text" name="contact_name" defaultValue={organization?.contact_name ?? ""} placeholder="Peter Namdi" />
        </label>
        <label className="f">
          <span>Phone</span>
          <input type="text" name="contact_phone" defaultValue={organization?.contact_phone ?? ""} placeholder="+234 801 234 5678" />
        </label>
        <label className="f">
          <span>Email</span>
          <input type="text" name="contact_email" defaultValue={organization?.contact_email ?? ""} placeholder="name@company.com" />
        </label>
        {canAssignOwner && (
          <label className="f">
            <span>Owner</span>
            <select name="assigned_to" defaultValue={organization?.assigned_to ?? ""}>
              <option value="">Unassigned</option>
              {owners.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>

      <label className="f" style={{ marginTop: 8 }}>
        <span>Notes</span>
        <textarea
          name="notes"
          rows={4}
          defaultValue={organization?.notes ?? ""}
          placeholder="What they buy, volumes, who signs off, anything the next person should know."
        />
      </label>

      {!organization && (
        <>
          <h2 style={{ marginTop: 22 }}>Files</h2>
          <p style={{ fontSize: 12.5, color: "var(--muted)", margin: "0 0 12px", lineHeight: 1.5 }}>
            Optional. Each kind of paperwork has its own place, so a logo cannot end up filed as a tax
            certificate. They go up once the company is created; you can add more, or preview what is
            here, from the Files tab afterwards.
          </p>
          {FILE_GROUPS.map((group) => (
            <FileDropzone
              key={group.category}
              label={group.label}
              note={group.note}
              accept={group.accept}
              files={picked[group.category]}
              disabled={pending}
              busy={attaching}
              onAdd={(added) =>
                setPicked((all) => ({ ...all, [group.category]: [...all[group.category], ...added] }))
              }
              onRemove={(file) =>
                setPicked((all) => ({
                  ...all,
                  [group.category]: all[group.category].filter((f) => f !== file),
                }))
              }
            />
          ))}
        </>
      )}

      <div className="row" style={{ gap: 10, marginTop: 8 }}>
        <button className="btn" disabled={pending}>
          {attaching
            ? "Uploading files…"
            : pending
              ? "Saving…"
              : organization
                ? "Save changes"
                : "Create company"}
        </button>
        {organization && (
          <small style={{ color: "var(--muted)" }}>
            An organisation cannot be deleted while its documents still point at it.
          </small>
        )}
      </div>
    </form>
  );
}
