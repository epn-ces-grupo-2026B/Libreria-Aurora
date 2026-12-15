import express, { type ErrorRequestHandler, type Request, type Response } from 'express';
import type Database from 'better-sqlite3';
import path from 'node:path';
import type { BookInput, HubEvent, ReaderInput } from './types';
import { sendHubEvent } from './event-hub';

type AuditSender = (event: HubEvent) => void;

interface BookRow {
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

interface ReaderRow {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  created_at: string;
}

interface LoanRow {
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

function badRequest(message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status: 400 });
}

function notFound(message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status: 404 });
}

function conflict(message: string): Error & { status: number } {
  return Object.assign(new Error(message), { status: 409 });
}

function requireText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw badRequest(`${label} es obligatorio.`);
  }
  const result = value.trim();
  if (result.length > maxLength) {
    throw badRequest(`${label} no puede superar ${maxLength} caracteres.`);
  }
  return result;
}

function parseBookInput(value: unknown, existing?: BookRow): BookInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw badRequest('El cuerpo debe ser un objeto JSON.');
  }
  const body = value as Record<string, unknown>;
  const totalCopies = body.totalCopies;
  if (!Number.isInteger(totalCopies) || Number(totalCopies) < 0) {
    throw badRequest('La cantidad total debe ser un entero igual o mayor a cero.');
  }

  const publishedYear =
    body.publishedYear === '' || body.publishedYear == null
      ? null
      : Number(body.publishedYear);
  if (
    publishedYear !== null &&
    (!Number.isInteger(publishedYear) ||
      publishedYear < 0 ||
      publishedYear > new Date().getFullYear())
  ) {
    throw badRequest('El año de publicación no es válido.');
  }

  const borrowedCopies = existing
    ? existing.total_copies - existing.available_copies
    : 0;
  if (Number(totalCopies) < borrowedCopies) {
    throw badRequest('La cantidad total no puede ser menor que los ejemplares prestados.');
  }

  return {
    title: requireText(body.title, 'El título', 160),
    author: requireText(body.author, 'El autor', 120),
    isbn: requireText(body.isbn, 'El ISBN', 20),
    category: requireText(body.category, 'La categoría', 80),
    publishedYear,
    totalCopies: Number(totalCopies),
  };
}

function parseReaderInput(value: unknown): ReaderInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw badRequest('El cuerpo debe ser un objeto JSON.');
  }
  const body = value as Record<string, unknown>;
  const email = requireText(body.email, 'El correo', 160).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw badRequest('El correo no tiene un formato válido.');
  }
  return {
    name: requireText(body.name, 'El nombre', 120),
    email,
    phone:
      body.phone == null || body.phone === ''
        ? null
        : requireText(body.phone, 'El teléfono', 30),
  };
}

function sendAudit(
  audit: AuditSender,
  entity: HubEvent['entity'],
  action: HubEvent['action'],
  title: string,
  description: string,
  payload: Record<string, unknown>,
): void {
  audit({
    source: 'libreria-aurora',
    entity,
    action,
    title,
    description,
    payload,
  });
}

function handleAsync(
  handler: (request: Request, response: Response) => Promise<void> | void,
) {
  return (request: Request, response: Response, next: (error?: unknown) => void) =>
    Promise.resolve(handler(request, response)).catch(next);
}

export function createApp(
  db: Database.Database,
  audit: AuditSender = sendHubEvent,
) {
  const app = express();
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_request, response) => {
    response.json({ status: 'ok', database: 'up' });
  });

  app.get(
    '/api/dashboard',
    handleAsync((_request, response) => {
      const books = db
        .prepare(
          `SELECT COUNT(*) AS titles,
                  COALESCE(SUM(total_copies), 0) AS total_copies,
                  COALESCE(SUM(available_copies), 0) AS available_copies
           FROM books`,
        )
        .get() as {
        titles: number;
        total_copies: number;
        available_copies: number;
      };
      const readers = db.prepare('SELECT COUNT(*) AS count FROM readers').get() as {
        count: number;
      };
      const loans = db
        .prepare(
          `SELECT
             SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) AS active,
             SUM(CASE WHEN status = 'active' AND due_at < ? THEN 1 ELSE 0 END) AS overdue
           FROM loans`,
        )
        .get(new Date().toISOString()) as { active: number | null; overdue: number | null };
      response.json({
        books,
        readers: readers.count,
        activeLoans: loans.active ?? 0,
        overdueLoans: loans.overdue ?? 0,
      });
    }),
  );

  app.get(
    '/api/books',
    handleAsync((request, response) => {
      const query = typeof request.query.q === 'string' ? request.query.q.trim() : '';
      const category =
        typeof request.query.category === 'string' ? request.query.category.trim() : '';
      const rows = db
        .prepare(
          `SELECT * FROM books
           WHERE (? = '' OR title LIKE ? OR author LIKE ? OR isbn LIKE ?)
             AND (? = '' OR category = ?)
           ORDER BY title COLLATE NOCASE`,
        )
        .all(
          query,
          `%${query}%`,
          `%${query}%`,
          `%${query}%`,
          category,
          category,
        ) as BookRow[];
      sendAudit(
        audit,
        'libro',
        'QUERY',
        query || category ? 'Búsqueda del catálogo' : 'Consulta del catálogo',
        'Se consultó el catálogo de libros.',
        { query: query || undefined, category: category || undefined, resultCount: rows.length },
      );
      response.json(rows);
    }),
  );

  app.post(
    '/api/books',
    handleAsync((request, response) => {
      const input = parseBookInput(request.body);
      const now = new Date().toISOString();
      const result = db
        .prepare(
          `INSERT INTO books
             (title, author, isbn, category, published_year, total_copies, available_copies, created_at, updated_at)
           VALUES
             (@title, @author, @isbn, @category, @publishedYear, @totalCopies, @totalCopies, @now, @now)`,
        )
        .run({ ...input, now });
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(result.lastInsertRowid) as BookRow;
      sendAudit(audit, 'libro', 'CREATE', 'Libro agregado', `Se agregó "${book.title}" al catálogo.`, {
        bookId: book.id,
        isbn: book.isbn,
        category: book.category,
        totalCopies: book.total_copies,
      });
      response.status(201).json(book);
    }),
  );

  app.get(
    '/api/books/:id',
    handleAsync((request, response) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(request.params.id) as BookRow | undefined;
      if (!book) throw notFound('No se encontró el libro.');
      sendAudit(audit, 'libro', 'QUERY', 'Detalle de libro', 'Se consultó un libro del catálogo.', {
        bookId: book.id,
      });
      response.json(book);
    }),
  );

  app.put(
    '/api/books/:id',
    handleAsync((request, response) => {
      const existing = db.prepare('SELECT * FROM books WHERE id = ?').get(request.params.id) as BookRow | undefined;
      if (!existing) throw notFound('No se encontró el libro.');
      const input = parseBookInput(request.body, existing);
      const now = new Date().toISOString();
      db.prepare(
        `UPDATE books SET title=@title, author=@author, isbn=@isbn, category=@category,
         published_year=@publishedYear, total_copies=@totalCopies,
         available_copies=available_copies + @copyDelta, updated_at=@now WHERE id=@id`,
      ).run({
        ...input,
        now,
        id: existing.id,
        copyDelta: input.totalCopies - existing.total_copies,
      });
      const updated = db.prepare('SELECT * FROM books WHERE id = ?').get(existing.id) as BookRow;
      sendAudit(audit, 'libro', 'UPDATE', 'Libro actualizado', `Se actualizó "${updated.title}".`, {
        bookId: updated.id,
        isbn: updated.isbn,
        changedFields: Object.keys(request.body as object),
      });
      response.json(updated);
    }),
  );

  app.delete(
    '/api/books/:id',
    handleAsync((request, response) => {
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(request.params.id) as BookRow | undefined;
      if (!book) throw notFound('No se encontró el libro.');
      const hasLoans = db.prepare('SELECT 1 FROM loans WHERE book_id = ? LIMIT 1').get(book.id);
      if (hasLoans) throw conflict('No se puede eliminar un libro con historial de préstamos.');
      db.prepare('DELETE FROM books WHERE id = ?').run(book.id);
      sendAudit(audit, 'libro', 'DELETE', 'Libro eliminado', `Se eliminó "${book.title}" del catálogo.`, {
        bookId: book.id,
        isbn: book.isbn,
      });
      response.status(204).end();
    }),
  );

  app.get(
    '/api/readers',
    handleAsync((_request, response) => {
      const readers = db
        .prepare('SELECT * FROM readers ORDER BY name COLLATE NOCASE')
        .all() as ReaderRow[];
      sendAudit(audit, 'lector', 'QUERY', 'Consulta de lectores', 'Se consultó el directorio de lectores.', {
        resultCount: readers.length,
      });
      response.json(readers);
    }),
  );

  app.post(
    '/api/readers',
    handleAsync((request, response) => {
      const input = parseReaderInput(request.body);
      const result = db
        .prepare('INSERT INTO readers (name, email, phone, created_at) VALUES (?, ?, ?, ?)')
        .run(input.name, input.email, input.phone, new Date().toISOString());
      const reader = db.prepare('SELECT * FROM readers WHERE id = ?').get(result.lastInsertRowid) as ReaderRow;
      sendAudit(audit, 'lector', 'CREATE', 'Lector registrado', 'Se registró un lector.', {
        readerId: reader.id,
      });
      response.status(201).json(reader);
    }),
  );

  app.put(
    '/api/readers/:id',
    handleAsync((request, response) => {
      const existing = db.prepare('SELECT * FROM readers WHERE id = ?').get(request.params.id) as ReaderRow | undefined;
      if (!existing) throw notFound('No se encontró el lector.');
      const input = parseReaderInput(request.body);
      db.prepare('UPDATE readers SET name = ?, email = ?, phone = ? WHERE id = ?').run(
        input.name,
        input.email,
        input.phone,
        existing.id,
      );
      const reader = db.prepare('SELECT * FROM readers WHERE id = ?').get(existing.id) as ReaderRow;
      sendAudit(audit, 'lector', 'UPDATE', 'Lector actualizado', 'Se actualizaron los datos de un lector.', {
        readerId: reader.id,
      });
      response.json(reader);
    }),
  );

  app.delete(
    '/api/readers/:id',
    handleAsync((request, response) => {
      const reader = db.prepare('SELECT * FROM readers WHERE id = ?').get(request.params.id) as ReaderRow | undefined;
      if (!reader) throw notFound('No se encontró el lector.');
      const hasLoans = db.prepare('SELECT 1 FROM loans WHERE reader_id = ? LIMIT 1').get(reader.id);
      if (hasLoans) throw conflict('No se puede eliminar un lector con historial de préstamos.');
      db.prepare('DELETE FROM readers WHERE id = ?').run(reader.id);
      sendAudit(audit, 'lector', 'DELETE', 'Lector eliminado', 'Se eliminó un lector.', {
        readerId: reader.id,
      });
      response.status(204).end();
    }),
  );

  app.get(
    '/api/loans',
    handleAsync((request, response) => {
      const status = request.query.status;
      const filter = status === 'active' || status === 'returned' ? status : '';
      const loans = db
        .prepare(
          `SELECT loans.*, books.title AS book_title, readers.name AS reader_name
           FROM loans
           JOIN books ON books.id = loans.book_id
           JOIN readers ON readers.id = loans.reader_id
           WHERE (? = '' OR loans.status = ?)
           ORDER BY loans.borrowed_at DESC`,
        )
        .all(filter, filter) as LoanRow[];
      sendAudit(audit, 'prestamo', 'QUERY', 'Consulta de préstamos', 'Se consultó el historial de préstamos.', {
        status: filter || undefined,
        resultCount: loans.length,
      });
      response.json(loans);
    }),
  );

  app.post(
    '/api/loans',
    handleAsync((request, response) => {
      const body = request.body as Record<string, unknown>;
      const bookId = Number(body?.bookId);
      const readerId = Number(body?.readerId);
      const dueAt = typeof body?.dueAt === 'string' ? body.dueAt : '';
      if (!Number.isInteger(bookId) || bookId < 1 || !Number.isInteger(readerId) || readerId < 1) {
        throw badRequest('Selecciona un libro y un lector válidos.');
      }
      const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dueAt);
      const parsedDay = dateOnly ? new Date(`${dueAt}T00:00:00.000Z`) : null;
      if (
        !dueAt ||
        (dateOnly &&
          (!parsedDay ||
            Number.isNaN(parsedDay.getTime()) ||
            parsedDay.toISOString().slice(0, 10) !== dueAt))
      ) {
        throw badRequest('La fecha de devolución no es válida.');
      }
      const dueDate = dateOnly
        ? new Date(`${dueAt}T23:59:59.999Z`)
        : new Date(dueAt);
      if (Number.isNaN(dueDate.getTime()) || dueDate.getTime() < Date.now()) {
        throw badRequest('La fecha de devolución debe ser hoy o posterior.');
      }
      const book = db.prepare('SELECT * FROM books WHERE id = ?').get(bookId) as BookRow | undefined;
      const reader = db.prepare('SELECT * FROM readers WHERE id = ?').get(readerId) as ReaderRow | undefined;
      if (!book) throw notFound('No se encontró el libro.');
      if (!reader) throw notFound('No se encontró el lector.');
      if (book.available_copies < 1) throw conflict('No hay ejemplares disponibles.');

      const createLoan = db.transaction(() => {
        const now = new Date().toISOString();
        const result = db
          .prepare(
            `INSERT INTO loans (book_id, reader_id, borrowed_at, due_at, status)
             VALUES (?, ?, ?, ?, 'active')`,
          )
          .run(bookId, readerId, now, dueDate.toISOString());
        db.prepare(
          'UPDATE books SET available_copies = available_copies - 1, updated_at = ? WHERE id = ?',
        ).run(now, bookId);
        return db
          .prepare(
            `SELECT loans.*, books.title AS book_title, readers.name AS reader_name
             FROM loans JOIN books ON books.id = loans.book_id
             JOIN readers ON readers.id = loans.reader_id WHERE loans.id = ?`,
          )
          .get(result.lastInsertRowid) as LoanRow;
      });
      const loan = createLoan();
      sendAudit(audit, 'prestamo', 'CREATE', 'Préstamo registrado', `Se prestó "${book.title}".`, {
        loanId: loan.id,
        bookId,
        readerId,
        dueAt: loan.due_at,
      });
      sendAudit(audit, 'libro', 'UPDATE', 'Inventario actualizado', `Se prestó un ejemplar de "${book.title}".`, {
        bookId,
        availableCopies: book.available_copies - 1,
      });
      response.status(201).json(loan);
    }),
  );

  app.post(
    '/api/loans/:id/return',
    handleAsync((request, response) => {
      const current = db
        .prepare(
          `SELECT loans.*, books.title AS book_title, readers.name AS reader_name
           FROM loans JOIN books ON books.id = loans.book_id
           JOIN readers ON readers.id = loans.reader_id WHERE loans.id = ?`,
        )
        .get(request.params.id) as LoanRow | undefined;
      if (!current) throw notFound('No se encontró el préstamo.');
      if (current.status !== 'active') throw conflict('Este préstamo ya fue devuelto.');

      const returnLoan = db.transaction(() => {
        const returnedAt = new Date().toISOString();
        const update = db
          .prepare(
            "UPDATE loans SET status = 'returned', returned_at = ? WHERE id = ? AND status = 'active'",
          )
          .run(returnedAt, current.id);
        if (update.changes !== 1) {
          throw conflict('Este préstamo ya fue devuelto.');
        }
        db.prepare(
          'UPDATE books SET available_copies = available_copies + 1, updated_at = ? WHERE id = ?',
        ).run(returnedAt, current.book_id);
        return db
          .prepare(
            `SELECT loans.*, books.title AS book_title, readers.name AS reader_name
             FROM loans JOIN books ON books.id = loans.book_id
             JOIN readers ON readers.id = loans.reader_id WHERE loans.id = ?`,
          )
          .get(current.id) as LoanRow;
      });
      const loan = returnLoan();
      sendAudit(audit, 'prestamo', 'UPDATE', 'Devolución registrada', `Se devolvió "${current.book_title}".`, {
        loanId: current.id,
        bookId: current.book_id,
        returnedAt: loan.returned_at,
      });
      sendAudit(audit, 'libro', 'UPDATE', 'Inventario actualizado', `Se devolvió "${current.book_title}".`, {
        bookId: current.book_id,
      });
      response.json(loan);
    }),
  );

  app.get(
    '/api/audit/events',
    handleAsync(async (request, response) => {
      const base = (process.env.EVENT_HUB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
      const entity = typeof request.query.entity === 'string' ? request.query.entity : '';
      const scope = request.query.scope === 'all' ? 'all' : 'app';
      const path = scope === 'all'
        ? '/events'
        : entity
          ? `/events/entity/${encodeURIComponent(entity)}`
          : '/events/source/libreria-aurora';
      const upstream = await fetch(`${base}${path}`, {
        signal: AbortSignal.timeout(2500),
      });
      if (!upstream.ok) throw Object.assign(new Error('Event Manager no disponible.'), { status: 502 });
      const events = (await upstream.json()) as Array<Record<string, unknown>>;
      response.json(events.filter((event) =>
        (scope === 'all' || event.source === 'libreria-aurora') &&
        (!entity || event.entity === entity),
      ));
    }),
  );

  app.get(
    '/api/audit/stats',
    handleAsync(async (_request, response) => {
      const base = (process.env.EVENT_HUB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
      const upstream = await fetch(`${base}/stats`, {
        signal: AbortSignal.timeout(2500),
      });
      if (!upstream.ok) throw Object.assign(new Error('Event Manager no disponible.'), { status: 502 });
      response.json(await upstream.json());
    }),
  );

  app.get(
    '/api/audit/health',
    handleAsync(async (_request, response) => {
      const base = (process.env.EVENT_HUB_URL ?? 'http://localhost:3000').replace(/\/$/, '');
      const upstream = await fetch(`${base}/health`, {
        signal: AbortSignal.timeout(2500),
      });
      if (!upstream.ok) throw Object.assign(new Error('Event Manager no disponible.'), { status: 502 });
      response.json(await upstream.json());
    }),
  );

  const webDirectory = path.resolve(process.cwd(), 'dist');
  app.use(express.static(webDirectory));
  app.get('*', (request, response, next) => {
    if (request.path.startsWith('/api/')) {
      next();
      return;
    }
    response.sendFile(path.join(webDirectory, 'index.html'), (error) => {
      if (error) next(error);
    });
  });

  const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
    let status =
      typeof error === 'object' && error !== null && 'status' in error
        ? Number(error.status)
        : 500;
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      typeof error.code === 'string' &&
      error.code.startsWith('SQLITE_CONSTRAINT')
    ) {
      status = 409;
    }
    if (status >= 500) console.error('[api]', error);
    response.status(status).json({
      message: error instanceof Error ? error.message : 'Error interno del servidor.',
    });
  };
  app.use(errorHandler);

  return app;
}
