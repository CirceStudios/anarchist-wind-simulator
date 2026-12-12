// Se ejecuta tras `npm run build` (test:browser). Falla si el arranque vuelve a engordar o si la Cruzada deja de ser un trozo aparte.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { test } from 'node:test';

const LIMITE_ARRANQUE_KB = 2200;
const dir = 'dist/assets';

test('CARGA-01: el JS de arranque tiene presupuesto y las pantallas pesadas se cargan aparte', { skip: !existsSync(dir) && 'sin compilar' }, () => {
  const js = readdirSync(dir).filter((f) => f.endsWith('.js') && !f.includes('worker'));
  const kb = (f) => statSync(`${dir}/${f}`).size / 1024;
  const arranque = js.find((f) => f.startsWith('index-'));
  assert.ok(arranque, 'falta el trozo de arranque');
  assert.ok(kb(arranque) < LIMITE_ARRANQUE_KB, `arranque ${kb(arranque).toFixed(0)} kB > ${LIMITE_ARRANQUE_KB} kB`);
  for (const parte of ['Cruzada-', 'App-', 'TutorialMode-']) assert.ok(js.some((f) => f.startsWith(parte)), `${parte} debería ser un trozo aparte`);
});
