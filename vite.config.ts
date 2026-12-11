import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {cogitadorProxy} from './cogitador-proxy.ts';
import {vozProxy} from './voz-proxy.ts';
import {archivoProxy, cruzadaProxy} from './archivo-proxy.ts';
import {imagenProxy} from './imagen-proxy.ts';

export default defineConfig(({mode}) => {
  // DEEPSEEK_API_KEY se lee aquí (servidor) y no se expone al navegador: no lleva prefijo VITE_
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss(), cogitadorProxy(env.DEEPSEEK_API_KEY?.trim()),
      // Voces: ElevenLabs (si hay clave) con Amazon Polly de respaldo; claves solo en el servidor
      vozProxy(
        {keyId: env.AWS_ACCESS_KEY_ID?.trim(), secret: env.AWS_SECRET_ACCESS_KEY?.trim(), region: env.AWS_REGION?.trim(), engine: env.POLLY_ENGINE?.trim()},
        {
          key: env.ELEVENLABS_API_KEY?.trim(),
          model: env.ELEVENLABS_MODEL?.trim(),
          modelVivo: env.ELEVENLABS_MODEL_VIVO?.trim(),
          voices: Object.fromEntries(Object.entries(env).filter(([k]) => k.startsWith('ELEVENLABS_VOZ_')).map(([k, v]) => [k.slice(15).toLowerCase(), v])),
        },
      ),
      // Archivo Táctico de las IAs: data/archivo.json (local, fuera de git)
      archivoProxy(process.cwd()),
      // Templo de la Herejía y Cruzada: data/cruzada.json
      cruzadaProxy(process.cwd()),
      // Retratos pintados por Gemini (GEMINI_API_KEY): data/retratos/, uno por personaje
      imagenProxy(process.cwd(), env.GEMINI_API_KEY, env.GEMINI_IMAGE_MODEL),
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
      watch: {ignored: ['**/.voz-cache/**', '**/data/**']},
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
    build: {
      chunkSizeWarningLimit: 1000,
    },
  };
});
