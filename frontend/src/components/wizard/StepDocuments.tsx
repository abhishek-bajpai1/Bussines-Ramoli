'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Upload,
  CheckCircle2,
  Eye,
  Trash2,
  RefreshCw,
  AlertTriangle,
  FileText,
} from 'lucide-react';
import { apiFetch, ApiError, uploadDocumentWithProgress } from '@/lib/api';
import { ChecklistItem } from '@/lib/types';
import { PreviewDialog } from '@/components/ui/PreviewDialog';

interface Props {
  applicationId: string;
  onSaved: () => Promise<void>;
  onBack: () => void;
  onNext: () => void;
}

export function StepDocuments({ applicationId, onSaved, onBack, onNext }: Props) {
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [constitutionLabel, setConstitutionLabel] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [uploadingCode, setUploadingCode] = useState<string | null>(null);
  const [progress, setProgress] = useState<number>(0);
  const [error, setError] = useState<string | null>(null);

  // Preview modal state
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewTitle, setPreviewTitle] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewMime, setPreviewMime] = useState<string | null>(null);

  const loadChecklist = useCallback(async () => {
    try {
      setLoading(true);
      const res = await apiFetch<{
        constitutionLabel: string;
        checklist: ChecklistItem[];
      }>(`/api/applications/${applicationId}/documents`);
      setConstitutionLabel(res.constitutionLabel);
      setChecklist(res.checklist);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load document checklist.');
    } finally {
      setLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    loadChecklist();
  }, [loadChecklist]);

  const handleFileChange = async (categoryCode: string, file: File | undefined) => {
    if (!file) return;
    setError(null);

    if (file.size > 5 * 1024 * 1024) {
      setError('File exceeds the 5 MB size limit. Please upload a smaller file.');
      return;
    }

    setUploadingCode(categoryCode);
    setProgress(0);
    try {
      await uploadDocumentWithProgress(applicationId, categoryCode, file, setProgress);
      await loadChecklist();
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Upload failed. Please check the file format.');
    } finally {
      setUploadingCode(null);
      setProgress(0);
    }
  };

  const handlePreview = async (docId: string, filename: string) => {
    setError(null);
    setPreviewTitle(filename);
    setPreviewUrl(null);
    setPreviewMime(null);
    setPreviewOpen(true);
    try {
      const res = await apiFetch<{ url: string; mimeType: string }>(
        `/api/applications/${applicationId}/documents/${docId}/access`
      );
      setPreviewUrl(res.url);
      setPreviewMime(res.mimeType);
    } catch (err) {
      setPreviewOpen(false);
      setError(err instanceof ApiError ? err.message : 'Unable to preview document.');
    }
  };

  const handleDelete = async (docId: string) => {
    setError(null);
    try {
      await apiFetch(`/api/applications/${applicationId}/documents/${docId}`, {
        method: 'DELETE',
      });
      await loadChecklist();
      await onSaved();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to remove document.');
    }
  };

  if (loading) {
    return <p className="py-8 text-sm text-stone-500">Loading constitution-specific checklist…</p>;
  }

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-950">
        <strong>RBI KYC Document Checklist ({constitutionLabel}):</strong> Upload clear, original{' '}
        <strong>PDF, JPG, or PNG</strong> files (max 5 MB; minimum 300×200px for scans). Each
        document undergoes automated integrity and duplicate-file verification — blank, tampered, or
        duplicate documents across categories are automatically rejected.
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          {error}
        </div>
      )}

      <div className="space-y-4">
        {checklist.map((item) => {
          const uploaded = item.uploadedDocument;
          const isUploading = uploadingCode === item.categoryCode;

          return (
            <div
              key={item.categoryCode}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-2xs"
            >
              <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-stone-900">{item.label}</h3>
                    {item.required ? (
                      <span className="rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                        Required
                      </span>
                    ) : (
                      <span className="rounded-full bg-stone-100 px-2.5 py-0.5 text-[11px] font-medium text-stone-600">
                        Optional
                      </span>
                    )}
                    {uploaded && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Uploaded (v{uploaded.version})
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-600">{item.description}</p>
                </div>

                <div className="shrink-0">
                  <label className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-amber-800/30 bg-amber-50/70 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100/70">
                    {uploaded ? (
                      <>
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Replace File
                      </>
                    ) : (
                      <>
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Upload File
                      </>
                    )}
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                      className="sr-only"
                      disabled={Boolean(uploadingCode)}
                      onChange={(e) => {
                        handleFileChange(item.categoryCode, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>

              {isUploading && (
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-stone-600">
                    <span>Uploading &amp; verifying file…</span>
                    <span>{progress}%</span>
                  </div>
                  <div className="mt-1 h-2 overflow-hidden rounded-full bg-stone-100">
                    <div
                      className="h-full bg-[#b8860b] transition-all"
                      style={{ width: `${progress}%` }}
                    />
                  </div>
                </div>
              )}

              {uploaded && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-stone-200 bg-stone-50 px-4 py-3">
                  <div className="flex items-center gap-2.5 text-xs text-stone-700">
                    <FileText className="h-4 w-4 text-amber-700" aria-hidden="true" />
                    <div>
                      <p className="font-medium text-stone-900">{uploaded.originalFilename}</p>
                      <p className="text-stone-500">
                        {(uploaded.sizeBytes / 1024).toFixed(1)} KB · Uploaded{' '}
                        {new Date(uploaded.uploadedAt).toLocaleString('en-IN')}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handlePreview(uploaded.id, uploaded.originalFilename)}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 hover:bg-stone-100"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(uploaded.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  </div>
                </div>
              )}

              {uploaded?.customerStatus === 'ACTION_REQUIRED' && uploaded.resubmissionInstruction && (
                <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                  <span>
                    <strong>Resubmission requested:</strong> {uploaded.resubmissionInstruction}
                  </span>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap justify-between gap-3 border-t border-stone-200 pt-5">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[48px] rounded-xl border border-stone-300 px-5 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          Back
        </button>
        <button
          type="button"
          onClick={onNext}
          className="min-h-[48px] rounded-xl bg-[#b8860b] px-6 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#9a6f06]"
        >
          Continue to Review &amp; Submit
        </button>
      </div>

      <PreviewDialog
        open={previewOpen}
        title={previewTitle}
        url={previewUrl}
        mimeType={previewMime}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
