import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';
import {cogitadorProxy} from './cogitador-proxy.ts';
import {vozProxy} from './voz-proxy.ts';
import {archivoProxy, cruzadaProxy} from './archivo-proxy.ts';
import {imagenProxy} from './imagen-proxy.ts';
import {accesoProxy} from './acceso-proxy.ts';

export default defineConfig(({mode}) => {
  // DEEPSEEK_API_KEY se lee aquí (servidor) y no se expone al navegador: no lleva prefijo VITE_
  const env = loadEnv(mode, process.cwd(), '');
  const lan = (process.env.AW_LAN ?? env.AW_LAN) === '1';
  return {
    plugins: [accesoProxy({...env, ...process.env}), react(), tailwindcss(), cogitadorProxy(env.DEEPSEEK_API_KEY?.trim()),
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
    // solo local por defecto; la red exige `npm run dev:lan` (AW_LAN=1) y un token (ver acceso-proxy.ts)
    server: {
      host: lan ? '0.0.0.0' : '127.0.0.1',
      port: 3000,
      allowedHosts: true,
      watch: {ignored: ['**/.voz-cache/**', '**/data/**']},
    },
    preview: {
      host: lan ? '0.0.0.0' : '127.0.0.1',
      port: 3000,
      allowedHosts: true,
    },
    build: {
      chunkSizeWarningLimit: 1000,
    },
  };
});
