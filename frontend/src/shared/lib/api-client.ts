import { env } from '@/shared/config/env';
import { supabase } from '@/shared/lib/supabase';

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function getAccessToken(): Promise<string> {
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session?.access_token) {
    throw new ApiError(401, 'Tu sesion expiro. Inicia sesion nuevamente.');
  }
  return data.session.access_token;
}

async function parseErrorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: string };
    if (typeof body.detail === 'string') return body.detail;
  } catch {
    // Respuesta no JSON
  }
  return `Error del servidor (${response.status})`;
}

export const apiClient = {
  async get<T>(path: string): Promise<T> {
    const token = await getAccessToken();
    const res = await fetch(`${env.VITE_API_URL}${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      throw new ApiError(res.status, await parseErrorMessage(res));
    }
    return (await res.json()) as T;
  },

  async post<TResponse, TBody = unknown>(path: string, body?: TBody): Promise<TResponse> {
    const token = await getAccessToken();
    const res = await fetch(`${env.VITE_API_URL}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    if (!res.ok) {
      throw new ApiError(res.status, await parseErrorMessage(res));
    }
    return (await res.json()) as TResponse;
  },

  async downloadFile(path: string, fallbackFilename: string): Promise<void> {
    const token = await getAccessToken();
    const res = await fetch(`${env.VITE_API_URL}${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) {
      throw new ApiError(res.status, await parseErrorMessage(res));
    }

    const disposition = res.headers.get('Content-Disposition') ?? '';
    const match = disposition.match(/filename="([^"]+)"/);
    const filename = match?.[1] ?? fallbackFilename;

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};