export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  (process.env.NODE_ENV === 'production' ? '' : 'http://localhost:5050');

export class ApiError extends Error {
  status: number;
  fieldErrors?: Record<string, string>;
  details?: unknown;

  constructor(message: string, status: number, fieldErrors?: Record<string, string>, details?: unknown) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.details = details;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers: Record<string, string> = {
    ...(options.headers as Record<string, string> | undefined),
  };

  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(
      data.error || 'Request failed. Please try again.',
      res.status,
      data.fieldErrors,
      data.details
    );
  }

  return data as T;
}

/**
 * Uploads a document with live percentage progress tracking.
 */
export function uploadDocumentWithProgress(
  applicationId: string,
  categoryCode: string,
  file: File,
  onProgress: (percent: number) => void
): Promise<{ document: unknown }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE_URL}/api/applications/${applicationId}/documents`);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(new ApiError(parsed.error || 'Upload failed.', xhr.status));
        }
      } catch {
        reject(new ApiError('Unexpected response while uploading document.', xhr.status));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError('Network error during document upload.', 0));
    };

    const formData = new FormData();
    formData.append('categoryCode', categoryCode);
    formData.append('file', file);
    xhr.send(formData);
  });
}
