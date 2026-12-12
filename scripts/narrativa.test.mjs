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

test('Fase 12: una unidad que se une a la legión estrena su veteranía y puede ascender', async () => {
  const store = {};
  globalThis.localStorage = { getItem: (k) => store[k] ?? null, setItem: (k, v) => void (store[k] = v), removeItem: (k) => void delete store[k] };
  globalThis.window = globalThis;
  const vet = await server.ssrLoadModule('/src/play/veteranos.ts');
  const { SIEGE_IDS } = await server.ssrLoadModule('/src/data/siegeLegion.ts');
  const id = SIEGE_IDS[0];
  assert.equal(vet.legion()[id], undefined);
  const v = vet.vetOf(id);
  assert.ok(v && v.xp === 0 && !v.fallen);
  assert.ok(vet.legionIds().includes(id));
  assert.equal(vet.vetOf('no_existe'), undefined);
});

test('Tarantino: sanea desnudez y la Dama solo sale si el pasaje la nombra', async () => {
  const { sanea, dentro } = await server.ssrLoadModule('/src/play/tarantino.ts');
  assert.equal(sanea('the Lady, half-dressed and naked').includes('naked'), false);
  const b = { reparto: [{ key: 'rey' }, { key: 'dama-recuerdo' }, { key: 'llama' }] };
  assert.deepEqual(dentro(b, 'wide shot', ['rey', 'dama-recuerdo', 'x'], 'El Rey brinda'), ['rey']);
  assert.deepEqual(dentro(b, 'wide shot', ['rey', 'dama-recuerdo'], 'La Dama escribe'), ['rey', 'dama-recuerdo']);
  assert.equal(dentro(b, 'close-up', ['rey', 'llama', 'dama-recuerdo'], 'dama').length, 2);
});

test('Tarantino: en los aposentos no se filtra la desnudez', async () => {
  const { sanea } = await server.ssrLoadModule('/src/play/tarantino.ts');
  assert.ok(sanea('naked by candlelight', true).includes('naked'));
  assert.ok(!sanea('naked by candlelight').includes('naked'));
});

test('Tarantino: la auditoría de planos detecta lo que no cuadra', async () => {
  const { fallosDePlano } = await server.ssrLoadModule('/src/play/tarantino.ts');
  const b = { reparto: [{ key: 'rey', nombre: 'El Rey' }, { key: 'dama-recuerdo', nombre: 'La Dama' }] };
  const bien = { plano: 'establishing wide shot', salen: ['rey'], accion: 'The King raises his goblet at the head of the long table while the candles gutter.', puesta: '', camara: '' };
  assert.deepEqual(fallosDePlano(b, bien, 'El Rey brinda', true), []);
  assert.ok(fallosDePlano(b, { ...bien, plano: 'close-up' }, 'El Rey brinda', true).length);
  assert.ok(fallosDePlano(b, { ...bien, salen: ['dama-recuerdo'] }, 'El Rey brinda', false).length);
  assert.ok(fallosDePlano(b, { ...bien, accion: 'The King sits, a half-naked woman beside him at the banquet table.' }, 'El Rey', false).length);
});

test('Estancias: fichas fijas de sala', async () => {
  const { fichaEstancia } = await server.ssrLoadModule('/src/play/estancias.ts');
  for (const k of ['comedor', 'aposentos', 'jardin', 'biblioteca', 'trono']) assert.ok(fichaEstancia(k).lugar.length > 100 && fichaEstancia(k).planta.length > 40);
  assert.match(fichaEstancia('comedor').lugar, /EMPTY of people/);
  assert.equal(fichaEstancia('desconocida'), undefined);
});
