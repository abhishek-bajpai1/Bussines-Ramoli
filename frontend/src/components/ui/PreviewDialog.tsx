'use client';

import { useEffect, useRef } from 'react';
import { X, ExternalLink } from 'lucide-react';

interface PreviewDialogProps {
  open: boolean;
  title: string;
  url: string | null;
  mimeType: string | null;
  onClose: () => void;
}

/**
 * Native modal <dialog> opened via showModal() for built-in top-layer, Esc dismissal,
 * inert background, and focus restoration.
 */
export function PreviewDialog({ open, title, url, mimeType, onClose }: PreviewDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="doc-preview-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[94vw] max-w-4xl rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
        <h2 id="doc-preview-title" className="truncate text-base font-semibold text-slate-900">
          {title}
        </h2>
        <div className="flex items-center gap-2">
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              Open in new tab
            </a>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className="flex max-h-[75vh] min-h-[360px] items-center justify-center overflow-auto bg-slate-100 p-4">
        {!url ? (
          <p className="text-sm text-slate-500">Loading secure document preview…</p>
        ) : mimeType?.startsWith('image/') ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={url}
            alt={title}
            className="max-h-[68vh] max-w-full rounded-lg border border-slate-200 bg-white object-contain shadow-sm"
          />
        ) : (
          <iframe
            src={url}
            title={title}
            className="h-[68vh] w-full rounded-lg border border-slate-200 bg-white"
          />
        )}
      </div>
    </dialog>
  );
}
