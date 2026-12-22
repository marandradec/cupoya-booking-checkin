import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Puerto fijo: la API solo acepta CORS desde http://localhost:5173 (ORIGENES_CORS en api/.env).
  // Si estuviera ocupado, Vite elegiría otro puerto y todas las peticiones fallarían por CORS.
  server: { port: 5173, strictPort: true },
});
