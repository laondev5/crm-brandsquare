"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteOrgFileAction } from "@/app/actions/files";
import { sendOrgFiles } from "@/lib/org-files-client";
import FileDropzone from "@/components/file-dropzone";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ORG_FILE_CATEGORIES, humanSize, type LeadFile, type OrgFileCategory } from "@/lib/types";

/**
 * The paperwork that belongs to a company rather than to one sale.
 *
 * It is filed under the three questions a company record has to answer: what
 * the company looks like, who signs for it, and whether it is real. A file
 * uploaded here goes straight from the browser to WordPress — the same route
 * the WhatsApp attachments use — because a scanned certificate is bigger than
 * anything the dashboard can be asked to carry.
 */
export default function OrgFiles({
  orgId,
  initial,
  canWrite,
}: {
  orgId: number;
  initial: LeadFile[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [files, setFiles] = useState<LeadFile[]>(initial);
  const [shownFrom, setShownFrom] = useState(initial);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, startTransition] = useTransition();
  const [preview, setPreview] = useState<LeadFile | null>(null);
  const [queued, setQueued] = useState<Record<OrgFileCategory, File[]>>({
    document: [],
    profile: [],
    contact: [],
    verification: [],
  });
  const [sending, setSending] = useState<OrgFileCategory | null>(null);

  // A file uploaded straight to WordPress is invisible here until the server
  // re-renders, so a refresh replaces the list — and only then, or a delete
  // would be undone by the next render.
  if (shownFrom !== initial) {
    setShownFrom(initial);
    setFiles(initial);
  }

  const attach = (category: OrgFileCategory, list: File[]) => {
    if (!list.length) return;
    setErrors([]);
    setQueued((all) => ({ ...all, [category]: list }));
    setSending(category);
    startTransition(async () => {
      const problems = await sendOrgFiles(orgId, list.map((file) => ({ category, file })));
      setErrors(problems);
      setQueued((all) => ({ ...all, [category]: [] }));
      setSending(null);
      // The browser spoke to WordPress directly, so only a fresh render from the
      // server knows which of them actually landed.
      router.refresh();
    });
  };

  const remove = (f: LeadFile) => {
    if (!confirm(`Remove ${f.name}? This deletes the file itself, not just the link to it.`)) return;
    setErrors([]);
    startTransition(async () => {
      const res = await deleteOrgFileAction(orgId, f.id);
      if ("error" in res) setErrors([res.error]);
      else setFiles(res.files);
    });
  };

  return (
    <div className="card">
      <div className="row">
        <h2 style={{ margin: 0 }}>Company files</h2>
        <div style={{ flex: 1 }} />
        <small style={{ color: "var(--muted)" }}>
          {files.length} {files.length === 1 ? "file" : "files"}
        </small>
      </div>

      {errors.length > 0 && (
        <div className="msg err">
          {errors.map((line) => (
            <div key={line}>{line}</div>
          ))}
        </div>
      )}

      {ORG_FILE_CATEGORIES.map((group) => {
        const mine = files.filter((f) => (f.category || "document") === group.key);
        return (
          <section key={group.key} className="org-files__group">
            <div className="row" style={{ gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: 13.5 }}>{group.label}</h3>
              <div style={{ flex: 1 }} />
              <small style={{ color: "var(--muted)" }}>
                {mine.length} {mine.length === 1 ? "file" : "files"}
              </small>
            </div>
            <p style={{ margin: "4px 0 8px", fontSize: 12.5, color: "var(--muted)" }}>{group.note}</p>

            {canWrite && (
              <FileDropzone
                bare
                accept={group.key === "profile" ? "image/*,application/pdf" : undefined}
                files={queued[group.key]}
                busy={sending === group.key}
                disabled={busy && sending !== group.key}
                onAdd={(added) => attach(group.key, added)}
                onRemove={(file) =>
                  setQueued((all) => ({
                    ...all,
                    [group.key]: all[group.key].filter((f) => f !== file),
                  }))
                }
              />
            )}

            {mine.length === 0 ? (
              <p className="empty" style={{ margin: "8px 0 0", padding: "2px 0 6px" }}>
                Nothing here yet.
              </p>
            ) : (
              <ul className="filelist" style={{ marginTop: canWrite ? 10 : 0 }}>
                {mine.map((f) => (
                  <li key={f.id} className="org-files__row">
                    {/^image\/(png|jpeg|gif|webp)$/i.test(f.mime || "") ? (
                      <img
                        src={`/api/org-files/${f.id}`}
                        alt=""
                        className="org-files__thumb"
                        aria-hidden
                      />
                    ) : (
                      <span className="org-files__thumb org-files__thumb--doc" aria-hidden>
                        {/pdf/i.test(f.mime || "") || /\.pdf$/i.test(f.name) ? "PDF" : "DOC"}
                      </span>
                    )}
                    <button
                      type="button"
                      className="org-files__name"
                      onClick={() => setPreview(f)}
                      title={`Preview ${f.name}`}
                    >
                      {f.name}
                    </button>
                    <small>
                      {humanSize(f.size_bytes)}
                      {f.uploaded_by_name ? ` · ${f.uploaded_by_name}` : ""} · {fmt(f.created_at)}
                    </small>
                    <span className="org-files__actions">
                      <a href={f.url} target="_blank" rel="noopener noreferrer" className="btn ghost sm">
                        Download
                      </a>
                      {canWrite && (
                        <button
                          className="btn ghost sm"
                          disabled={busy}
                          onClick={() => remove(f)}
                          aria-label={`Remove ${f.name}`}
                        >
                          ✕
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        );
      })}

      <Dialog open={!!preview} onOpenChange={(open) => !open && setPreview(null)}>
        <DialogContent className="org-preview">
          <DialogHeader>
            <DialogTitle>{preview?.name}</DialogTitle>
          </DialogHeader>
          {preview && <Preview file={preview} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/**
 * Shown from the dashboard's own address.
 *
 * The file lives on WordPress at a URL that needs a ticket, and a ticket in a
 * page the browser renders is a link anyone could hand on. `/api/org-files`
 * streams it in place instead, so the preview needs nothing but a session.
 */
function Preview({ file }: { file: LeadFile }) {
  const src = `/api/org-files/${file.id}`;
  const kind = previewKind(file);

  if (kind === "none") {
    return (
      <p style={{ margin: 0, fontSize: 13 }}>
        A {file.mime || "file"} cannot be shown here.{" "}
        <a href={file.url} target="_blank" rel="noopener noreferrer">
          Download it
        </a>
        .
      </p>
    );
  }

  return kind === "image" ? (
    <img src={src} alt={file.name} className="org-preview__image" />
  ) : (
    <iframe src={src} title={file.name} className="org-preview__pdf" />
  );
}

function previewKind(file: LeadFile): "image" | "pdf" | "none" {
  if (/^image\/(png|jpeg|gif|webp)$/i.test(file.mime || "")) return "image";
  if (/pdf/i.test(file.mime || "") || /\.pdf$/i.test(file.name)) return "pdf";
  return "none";
}

function fmt(d: string) {
  const dt = new Date(d.replace(" ", "T"));
  return isNaN(dt.getTime())
    ? d
    : dt.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
}
