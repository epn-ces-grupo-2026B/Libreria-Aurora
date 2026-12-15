import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import type Database from 'better-sqlite3';
import { createApp } from './app';
import { createDatabase } from './database';

describe('Librería Aurora API', () => {
  let db: Database.Database;
  let audit: ReturnType<typeof vi.fn>;
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = createDatabase(':memory:');
    audit = vi.fn();
    app = createApp(db, audit);
  });

  afterEach(() => db.close());

  it('creates, searches, updates and deletes a book with matching audit events', async () => {
    const created = await request(app)
      .post('/api/books')
      .send({
        title: 'El nombre del viento',
        author: 'Patrick Rothfuss',
        isbn: '9788401352836',
        category: 'Fantasía',
        publishedYear: 2007,
        totalCopies: 3,
      })
      .expect(201);

    expect(created.body.available_copies).toBe(3);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CREATE', entity: 'libro' }),
    );

    const search = await request(app).get('/api/books?q=viento').expect(200);
    expect(search.body).toHaveLength(1);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'QUERY', entity: 'libro' }),
    );

    await request(app)
      .put(`/api/books/${created.body.id}`)
      .send({
        title: 'El nombre del viento',
        author: 'Patrick Rothfuss',
        isbn: '9788401352836',
        category: 'Fantasía',
        publishedYear: 2007,
        totalCopies: 4,
      })
      .expect(200);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'UPDATE', entity: 'libro' }),
    );

    await request(app).delete(`/api/books/${created.body.id}`).expect(204);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DELETE', entity: 'libro' }),
    );
  });

  it('changes available copies atomically when a loan is created and returned', async () => {
    const book = await request(app)
      .post('/api/books')
      .send({
        title: 'El Hobbit',
        author: 'J. R. R. Tolkien',
        isbn: '9788445071405',
        category: 'Fantasía',
        publishedYear: 1937,
        totalCopies: 1,
      })
      .expect(201);
    const reader = await request(app)
      .post('/api/readers')
      .send({ name: 'Mateo', email: 'mateo@example.com' })
      .expect(201);

    const loan = await request(app)
      .post('/api/loans')
      .send({
        bookId: book.body.id,
        readerId: reader.body.id,
        dueAt: new Date(Date.now() + 86400000 * 7).toISOString(),
      })
      .expect(201);

    const unavailable = await request(app).post('/api/loans').send({
      bookId: book.body.id,
      readerId: reader.body.id,
      dueAt: new Date(Date.now() + 86400000 * 7).toISOString(),
    });
    expect(unavailable.status).toBe(409);

    await request(app).post(`/api/loans/${loan.body.id}/return`).expect(200);
    const restored = await request(app).get(`/api/books/${book.body.id}`).expect(200);
    expect(restored.body.available_copies).toBe(1);
  });

  it('accepts a due date of today and stores it through the end of that day', async () => {
    const book = await request(app)
      .post('/api/books')
      .send({
        title: 'El principito',
        author: 'Antoine de Saint-Exupéry',
        isbn: '9780156012195',
        category: 'Literatura',
        publishedYear: 1943,
        totalCopies: 1,
      })
      .expect(201);
    const reader = await request(app)
      .post('/api/readers')
      .send({ name: 'Sofía', email: 'sofia@example.com' })
      .expect(201);

    const today = new Date().toISOString().slice(0, 10);
    const loan = await request(app)
      .post('/api/loans')
      .send({ bookId: book.body.id, readerId: reader.body.id, dueAt: today })
      .expect(201);

    expect(loan.body.due_at).toBe(`${today}T23:59:59.999Z`);
  });

  it('rejects invalid book data and prevents deleting books with loan history', async () => {
    await request(app)
      .post('/api/books')
      .send({ title: '', totalCopies: -1 })
      .expect(400);

    const book = await request(app)
      .post('/api/books')
      .send({
        title: 'Dune',
        author: 'Frank Herbert',
        isbn: '9780441172719',
        category: 'Ciencia ficción',
        publishedYear: 1965,
        totalCopies: 1,
      })
      .expect(201);
    const reader = await request(app)
      .post('/api/readers')
      .send({ name: 'Ana', email: 'ana@example.com' })
      .expect(201);
    await request(app)
      .post('/api/loans')
      .send({
        bookId: book.body.id,
        readerId: reader.body.id,
        dueAt: new Date(Date.now() + 86400000 * 7).toISOString(),
      })
      .expect(201);

    await request(app).delete(`/api/books/${book.body.id}`).expect(409);
  });
});
