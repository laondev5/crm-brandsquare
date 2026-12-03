"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Upload, X } from "lucide-react";
import { humanSize } from "@/lib/types";

/**
 * One place to put a company's paperwork.
 *
 * The three profiles a company record keeps — what it looks like, who signs
 * for it, whether it is real — each get their own drop area with what was
 * chosen shown underneath, so nobody has to guess which picker a logo went
 * into. A thumbnail is drawn from the chosen file itself, before it is sent.
 */
export default function FileDropzone({
  label,
  note,
  files,
  onAdd,
  onRemove,
  disabled = false,
  busy = false,
  accept,
  bare = false,
}: {
  label?: string;
  note?: string;
  files: File[];
  onAdd: (files: File[]) => void;
  onRemove: (file: File) => void;
  disabled?: boolean;
  busy?: boolean;
  accept?: string;
  /** Just the zone and the chosen files, for a section that already has its
   *  own heading. */
  bare?: boolean;
}) {
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const take = (list: FileList | null) => {
    const picked = Array.from(list ?? []).filter((file) => file.size > 0);
    if (picked.length) onAdd(picked);
  };

  const zone = (
    <label
      className={`dropzone__zone${over ? " is-over" : ""}${disabled || busy ? " is-off" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && !busy) setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (disabled || busy) return;
        take(e.dataTransfer.files);
      }}
    >
      <input
        ref={input}
        type="file"
        multiple
        hidden
        accept={accept}
        disabled={disabled || busy}
        onChange={(e) => {
          take(e.target.files);
          // The same file chosen twice fires no change event unless the picker
          // is emptied first.
          if (input.current) input.current.value = "";
        }}
      />
      <span className="dropzone__icon" aria-hidden>
        <Upload className="size-4" />
      </span>
      <span className="dropzone__prompt">
        {busy ? "Uploading…" : "Drop files here, or click to choose"}
      </span>
      <small className="dropzone__hint">
        {accept === "image/*,application/pdf" ? "PNG, JPG or PDF" : "PDF, images or documents"} · up to 20 MB each
      </small>
    </label>
  );

  return (
    <section className={bare ? "dropzone is-bare" : "dropzone"}>
      {(label || note) && !bare && (
        <header className="dropzone__head">
          {label && <h3>{label}</h3>}
          {note && <p>{note}</p>}
        </header>
      )}
      {zone}
      {files.length > 0 && (
        <ul className="dropzone__picked">
          {files.map((file) => (
            <li key={`${file.name}-${file.size}-${file.lastModified}`}>
              <Thumb file={file} />
              <span className="dropzone__name">{file.name}</span>
              <small>{humanSize(file.size)}</small>
              <button
                type="button"
                className="dropzone__remove"
                onClick={() => onRemove(file)}
                disabled={busy}
                aria-label={`Remove ${file.name}`}
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** A picture of the file that is about to be sent, made from the file itself. */
function Thumb({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file.type.startsWith("image/")) return;
    const object = URL.createObjectURL(file);
    setUrl(object);
    return () => URL.revokeObjectURL(object);
  }, [file]);

  if (url) return <img src={url} alt="" className="dropzone__thumb" />;
  return (
    <span className="dropzone__thumb dropzone__thumb--icon" aria-hidden>
      <FileText className="size-4" />
    </span>
  );
}
