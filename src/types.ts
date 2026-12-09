export interface Book {
  id: number;
  title: string;
  author: string;
  isbn: string;
  category: string;
  published_year: number | null;
  total_copies: number;
  available_copies: number;
  created_at: string;
  updated_at: string;
}

export interface Reader {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  created_at: string;
}

export interface Loan {
  id: number;
  book_id: number;
  reader_id: number;
  borrowed_at: string;
  due_at: string;
  returned_at: string | null;
  status: 'active' | 'returned';
  book_title: string;
  reader_name: string;
}

export interface Dashboard {
  books: {
    titles: number;
    total_copies: number;
    available_copies: number;
  };
  readers: number;
  activeLoans: number;
  overdueLoans: number;
}

export interface HubStats {
  create: number;
  update: number;
  delete: number;
  query: number;
  total: number;
}

export interface HubEvent {
  id?: number;
  source: string;
  entity: string;
  action: string;
  title?: string;
  description?: string;
  payload?: string | Record<string, unknown>;
  occurredAt?: string;
  recorded_at?: string;
  timestamp?: string;
  createdAt?: string;
  event_date?: string;
  _table?: string;
}

export type Section = 'overview' | 'books' | 'readers' | 'loans' | 'audit';
