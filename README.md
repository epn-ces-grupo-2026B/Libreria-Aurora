# Librería Aurora

Aplicación web para administrar libros, lectores, inventario y préstamos. Este repositorio contiene el **frontend** (React + Vite + TypeScript) y la **API REST** (Express + SQLite). La API guarda sus datos en una base propia y envía eventos de auditoría de forma asíncrona al [Event Manager](https://github.com/epn-ces-grupo-2026B/epn-event-manager-mantenimiento) del taller.

## Requisitos

- Node.js 22.12+ (o 20.19+).
- npm.
- El Event Manager en ejecución (puerto `3000`) para registrar auditoría. Si está apagado, la librería sigue funcionando.

## Desarrollo local

1. Inicia el Event Manager desde su repositorio (`npm run start:dev` dentro de `epn-event-manager/`).
2. En este repositorio:

   ```bash
   npm install
   npm run dev
   ```

3. Abre <http://127.0.0.1:5173>.

El frontend se sirve en el puerto `5173`, la API de la librería en `3001` y el Event Manager en `3000`. Vite reenvía `/api` a la API de la librería, y es esta quien llama al Event Manager desde el servidor, por lo que la auditoría no depende de CORS del navegador.

Variables de entorno opcionales:

| Variable | Por defecto | Uso |
|---|---|---|
| `EVENT_HUB_URL` | `http://localhost:3000` | URL del Event Manager |
| `API_URL` | `http://127.0.0.1:3001` | Destino del proxy `/api` de Vite |
| `PORT` | `3001` | Puerto de la API |
| `DATABASE_PATH` | `data/libreria.sqlite` | Archivo de la base SQLite |

La base de datos se crea automáticamente en `data/libreria.sqlite` y no se versiona. No es la misma base que `epn-event-manager/db/events.sqlite`.

## Estructura

```
index.html            Punto de entrada HTML
src/                  Frontend: páginas, cliente HTTP (api.ts), tipos y estilos
server/app.ts         Rutas REST, validación y reglas de negocio
server/database.ts    Esquema SQLite
server/event-hub.ts   Cliente hacia el Event Manager
server/index.ts       Arranque de la API
server/app.test.ts    Pruebas de la API (Vitest + Supertest)
```

## Funcionalidades

- Resumen con títulos, ejemplares, lectores, préstamos activos, vencidos y actividad reciente.
- Catálogo con búsqueda por título, autor o ISBN, filtro de categoría y operaciones de crear, editar y eliminar.
- Registro y edición de lectores; no se envían datos personales al payload de auditoría.
- Préstamos con validación de disponibilidad y fecha, devolución transaccional y actualización automática del inventario.
- Auditoría filtrable por origen y entidad, con estadísticas globales del hub y estado de salud del Event Manager.

## Eventos de auditoría

Todos los eventos usan `source: "libreria-aurora"` y las entidades `libro`, `lector` y `prestamo`. Las operaciones del catálogo y los préstamos envían `CREATE`, `UPDATE` y `DELETE`; las consultas envían `QUERY`.

El envío es de tipo fire-and-forget con timeout: una caída del Event Manager no revierte ni bloquea una operación confirmada en la librería. El servidor informa los fallos de entrega en su consola.

## Pruebas y compilación

```bash
npm test
npm run build
```

Modo producción (sirve el frontend compilado y la API en <http://127.0.0.1:3001>):

```bash
npm run build
npm start
```
