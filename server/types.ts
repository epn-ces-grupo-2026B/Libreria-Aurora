export type EventAction = 'CREATE' | 'UPDATE' | 'DELETE' | 'QUERY';

export interface HubEvent {
  source: 'libreria-aurora';
  entity: 'libro' | 'lector' | 'prestamo';
  action: EventAction;
  title: string;
  description: string;
  payload: Record<string, unknown>;
}

export interface BookInput {
  title: string;
  author: string;
  isbn: string;
  category: string;
  publishedYear: number | null;
  totalCopies: number;
}

export interface ReaderInput {
  name: string;
  email: string;
  phone: string | null;
}
