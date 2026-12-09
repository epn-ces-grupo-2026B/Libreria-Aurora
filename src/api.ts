import type {
  Book,
  Dashboard,
  HubEvent,
  HubStats,
  Loan,
  Reader,
} from './types';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
  });

  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as
      | { message?: string }
      | null;
    throw new Error(body?.message ?? `La solicitud falló (${response.status}).`);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  dashboard: () => request<Dashboard>('/api/dashboard'),
  books: (query = '', category = '') => {
    const params = new URLSearchParams();
    if (query) params.set('q', query);
    if (category) params.set('category', category);
    const suffix = params.toString();
    return request<Book[]>(`/api/books${suffix ? `?${suffix}` : ''}`);
  },
  book: (id: number) => request<Book>(`/api/books/${id}`),
  createBook: (body: object) =>
    request<Book>('/api/books', { method: 'POST', body: JSON.stringify(body) }),
  updateBook: (id: number, body: object) =>
    request<Book>(`/api/books/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteBook: (id: number) =>
    request<void>(`/api/books/${id}`, { method: 'DELETE' }),
  readers: () => request<Reader[]>('/api/readers'),
  createReader: (body: object) =>
    request<Reader>('/api/readers', { method: 'POST', body: JSON.stringify(body) }),
  updateReader: (id: number, body: object) =>
    request<Reader>(`/api/readers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  deleteReader: (id: number) =>
    request<void>(`/api/readers/${id}`, { method: 'DELETE' }),
  loans: (status = '') =>
    request<Loan[]>(`/api/loans${status ? `?status=${status}` : ''}`),
  createLoan: (body: object) =>
    request<Loan>('/api/loans', { method: 'POST', body: JSON.stringify(body) }),
  returnLoan: (id: number) =>
    request<Loan>(`/api/loans/${id}/return`, { method: 'POST' }),
  auditHealth: () => request<{ status: string; database?: string }>('/api/audit/health'),
  auditStats: () => request<HubStats>('/api/audit/stats'),
  auditEvents: (entity = '', scope: 'app' | 'all' = 'app') => {
    const params = new URLSearchParams({ scope });
    if (entity) params.set('entity', entity);
    return request<HubEvent[]>(`/api/audit/events?${params}`);
  },
};

export function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Ocurrió un error inesperado.';
}
