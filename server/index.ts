import path from 'node:path';
import { createApp } from './app';
import { createDatabase } from './database';

const db = createDatabase(
  process.env.DATABASE_PATH ?? path.resolve(process.cwd(), 'data/libreria.sqlite'),
);
const app = createApp(db);
const port = Number(process.env.PORT ?? 3001);

const server = app.listen(port, '127.0.0.1', () => {
  console.log(`Librería Aurora API en http://127.0.0.1:${port}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
