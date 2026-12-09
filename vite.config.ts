import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// La API (backend) vive en otro repositorio. En desarrollo, Vite reenvía /api
// a la URL indicada en API_URL (por defecto http://127.0.0.1:3001).
const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:3001';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': apiUrl,
    },
  },
});
