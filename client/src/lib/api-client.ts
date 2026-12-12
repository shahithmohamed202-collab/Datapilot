import type { ApiErrorResponse, ApiSuccessResponse } from '@/types/api';
import { clientEnv } from './env';

export class ApiClientError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode: number, code: string, details?: unknown) {
    super(message);
    this.name = 'ApiClientError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function buildApiUrl(path: string): string {
  const baseUrl = clientEnv.VITE_API_BASE_URL.replace(/\/+$/, '');
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  return `${baseUrl}${normalizedPath}`;
}

let refreshPromise: Promise<boolean> | null = null;

async function attemptSessionRefresh(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = fetch(buildApiUrl('/auth/refresh'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
    })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

const SKIP_REFRESH_PATHS = ['/auth/login', '/auth/register', '/auth/refresh'];

export async function apiRequest<T>(
  path: string,
  init?: RequestInit,
  allowRefresh = true,
): Promise<ApiSuccessResponse<T>> {
  const url = buildApiUrl(path);

  const response = await fetch(url, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (
    response.status === 401 &&
    allowRefresh &&
    !SKIP_REFRESH_PATHS.some((skip) => path.startsWith(skip))
  ) {
    const refreshed = await attemptSessionRefresh();
    if (refreshed) {
      return apiRequest<T>(path, init, false);
    }
  }

  const payload = (await response.json()) as ApiSuccessResponse<T> | ApiErrorResponse;

  if (!response.ok || !payload.success) {
    const errPayload = payload as ApiErrorResponse;
    throw new ApiClientError(
      errPayload?.error?.message ?? `Request failed with status ${response.status}`,
      response.status,
      errPayload?.error?.code ?? 'REQUEST_FAILED',
      errPayload?.error?.details,
    );
  }

  return payload;
}

export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<ApiSuccessResponse<T>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', buildApiUrl(path), true);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && onProgress) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      try {
        const payload = JSON.parse(xhr.responseText) as ApiSuccessResponse<T> | ApiErrorResponse;
        if (xhr.status >= 200 && xhr.status < 300 && payload.success) {
          resolve(payload);
        } else {
          const errPayload = payload as ApiErrorResponse;
          reject(
            new ApiClientError(
              errPayload?.error?.message ?? `Upload failed (${xhr.status})`,
              xhr.status,
              errPayload?.error?.code ?? 'UPLOAD_FAILED',
              errPayload?.error?.details,
            ),
          );
        }
      } catch {
        reject(new ApiClientError('Invalid server response during upload', xhr.status, 'UPLOAD_FAILED'));
      }
    };

    xhr.onerror = () => {
      reject(new ApiClientError('Network error during file upload', 0, 'NETWORK_ERROR'));
    };

    xhr.send(formData);
  });
}

export async function downloadApiFile(path: string, fallbackFilename: string): Promise<void> {
  const response = await fetch(buildApiUrl(path), { credentials: 'include' });
  if (!response.ok) {
    throw new ApiClientError(`Download failed (${response.status})`, response.status, 'DOWNLOAD_FAILED');
  }
  const blob = await response.blob();
  const disposition = response.headers.get('content-disposition') ?? '';
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const filename = match?.[1] ?? fallbackFilename;
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}
