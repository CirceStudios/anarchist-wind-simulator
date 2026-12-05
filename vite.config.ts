import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {cogitadorProxy} from './cogitador-proxy.ts';

export default defineConfig(({mode}) => {
  // DEEPSEEK_API_KEY se lee aquí (servidor) y no se expone al navegador: no lleva prefijo VITE_
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), cogitadorProxy(env.DEEPSEEK_API_KEY?.trim())],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      open: true,
    },
    build: {
      chunkSizeWarningLimit: 1000,
    },
  };
});
