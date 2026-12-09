# Librería Aurora — Frontend

Interfaz web (React + Vite + TypeScript) de Librería Aurora para administrar libros, lectores, inventario, préstamos y auditoría.

Este repositorio contiene **solo la parte visual**. La API (Express + SQLite) se mantiene por separado.

## Requisitos

- Node.js 20.19+ o 22.12+.
- npm.

## Desarrollo

```bash
npm install
npm run dev
```

Abre <http://127.0.0.1:5173>.

Las peticiones a `/api` se reenvían a la API de la librería, por defecto en `http://127.0.0.1:3001`. Para usar otra URL:

```powershell
$env:API_URL = "http://localhost:4000"
npm run dev
```

## Compilación

```bash
npm run build
npm run preview
```

Los archivos estáticos quedan en `dist/`.

## Estructura

```
index.html        Punto de entrada HTML
src/main.tsx      Montaje de React
src/App.tsx       Vistas: resumen, catálogo, lectores, préstamos y auditoría
src/api.ts        Cliente HTTP hacia /api
src/types.ts      Tipos compartidos
src/styles.css    Estilos
```
