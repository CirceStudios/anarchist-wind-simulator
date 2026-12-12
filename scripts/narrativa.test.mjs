import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';

const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false }, appType: 'custom' });
after(() => server.close());

const estado = await server.ssrLoadModule('/src/play/galaxia/estado.ts');
const inter = await server.ssrLoadModule('/src/play/galaxia/intercom.ts');
const cuento = await server.ssrLoadModule('/src/play/galaxia/cuento.ts');

test('NARR-01: una descarga el mismo día del asalto, tras él, cuenta para Ysolda', () => {
  const g = estado.startGalaxy(7);
  g.turn = 5;
  inter.reportConvoyRaid(g, 'f1', 'Convoy', 'a', 'b', 30);
  inter.reportConvoyDelivery(g, 'f1', 'b');
  g.turn = 6;
  const ys = inter.convoyMeetings(g, (id) => id).find((m) => m.who === 'Ysolda');
  assert.ok(ys, 'Ysolda cita al Rey con la descarga registrada');
  assert.match(ys.text, /nueva descarga|another delivery/i);
  assert.equal(inter.convoyMeetings(g, (id) => id).some((m) => m.who === 'Circe'), false, 'la ruta ya no está bajo fuego');
});

test('NARR-01: las notas del cuaderno se guardan en los dos idiomas y se leen en el activo', () => {
  const g = estado.startGalaxy(7);
  cuento.apunta(g, cuento.bi('Despidió a Ana.', 'Bade farewell to Ana.'));
  cuento.apunta(g, 'nota antigua');
  const [nueva, vieja] = cuento.cuento(g).cuaderno;
  assert.deepEqual({ es: nueva.text, en: nueva.en }, { es: 'Despidió a Ana.', en: 'Bade farewell to Ana.' });
  assert.equal(cuento.notaTexto(nueva), 'Bade farewell to Ana.'); // el idioma por defecto de la prueba es inglés
  assert.equal(cuento.notaTexto(vieja), 'nota antigua');
});
