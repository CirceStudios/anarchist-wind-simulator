import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { escribirAtomico, indiceDeVariantes, parseSeleccion } from './medios-util.mjs';

test('MEDIA-01: el índice solo lista las variantes que existen, también con un hueco intermedio', () => {
  assert.deepEqual(indiceDeVariantes(['bolter-1.mp3', 'bolter-3.mp3', 'alarma-2.mp3', 'index.json', 'raro.txt']), { alarma: [2], bolter: [1, 3] });
});

test('MEDIA-01: los argumentos de «guardar» se validan con un mensaje claro', () => {
  assert.deepEqual(parseSeleccion('circe-es=2'), { k: 'circe-es', papel: 'circe', lang: 'es', src: 'circe-es', n: 2 });
  assert.equal(parseSeleccion('circe-en=circe-es-3').src, 'circe-es');
  assert.throws(() => parseSeleccion('circe-es'), /falta «=»/);
  assert.throws(() => parseSeleccion('circe-es=x'), /muestra debe ser/);
  assert.throws(() => parseSeleccion('circe-fr=1'), /papel-es o papel-en/);
});

test('MEDIA-01: la escritura atómica no deja temporales', () => {
  const dir = mkdtempSync(join(tmpdir(), 'aw-medios-'));
  try {
    escribirAtomico(join(dir, 'index.json'), '{"a":[1]}');
    assert.deepEqual(readdirSync(dir), ['index.json']);
    assert.equal(readFileSync(join(dir, 'index.json'), 'utf8'), '{"a":[1]}');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('MEDIA-01: «guardar» con un argumento inválido sale con error antes de llamar al proveedor', () => {
  const r = spawnSync(process.execPath, ['scripts/voces-elevenlabs.mjs', 'guardar', 'circe-es'], { env: { ...process.env, ELEVENLABS_API_KEY: 'falsa', HTTPS_PROXY: 'http://127.0.0.1:9' }, encoding: 'utf8', timeout: 20_000 });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /falta «=»/);
});
