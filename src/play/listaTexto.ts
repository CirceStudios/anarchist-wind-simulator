// 📋 Listas como texto para compartirlas: un resumen legible (unidades, equipo, mejoras) y, al final, una línea con
// el código exacto de la lista (AW1:…) para volver a importarla tal cual. Al importar vale el texto entero, solo el
// código, el JSON de la lista o un texto escrito a mano con una unidad por línea («Legionaries (10)»).
import { CATALOGO, FACCION_NOMBRE, fichasDe } from '../data/catalogo/catalogo';
import { destacamento, mejoras, puntosLista, type Lista, type UnidadLista } from '../data/catalogo/listas';
import type { Faccion } from '../data/catalogo/tipos';
import type { Formato } from '../data/catalogo/listas';
import { L } from '../i18n';
import { nuevoId } from './listasGuardadas';

const b64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const unb64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

/** La lista como texto legible + el código para reimportarla. */
export function listaATexto(l: Lista): string {
  const ms = mejoras(l.faction, l.detachments);
  const nombre = (uid?: string) => {
    const u = l.units.find((x) => x.uid === uid);
    return u ? CATALOGO[u.ficha]?.name ?? u.ficha : '';
  };
  const out: string[] = [];
  out.push(`${l.faction === 'csm' ? '☠' : '⚜'} ${l.name}`);
  out.push(`${FACCION_NOMBRE[l.faction]} · ${l.format} pts (${puntosLista(l)} pts)`);
  out.push(`${L('Destacamentos', 'Detachments')}: ${l.detachments.map((d) => destacamento(l.faction, d)?.name ?? d).join(', ')}`);
  out.push('');
  for (const u of l.units) {
    const f = CATALOGO[u.ficha];
    if (!f) continue;
    const extra = [
      u.warlord ? L('Señor de la Guerra', 'Warlord') : '',
      u.enhancement ? `${L('mejora', 'enhancement')}: ${ms.find((m) => m.id === u.enhancement)?.name ?? u.enhancement}` : '',
      u.joins ? `${L('con', 'with')} ${nombre(u.joins)}` : '',
    ].filter(Boolean);
    out.push(`- ${f.name} (${u.models})${extra.length ? ` · ${extra.join(' · ')}` : ''}`);
    for (const p of u.picks) {
      const c = f.options?.choices.find((x) => x.id === p.option);
      const w = p.weapon ? [...f.weapons, ...(f.options?.weapons ?? [])].find((x) => x.id === p.weapon)?.name : undefined;
      out.push(`    · ${w ?? c?.label ?? p.option} ×${p.models}`);
    }
  }
  if (l.why) out.push('', `«${l.why}»`);
  out.push('', `AW1:${b64(JSON.stringify({ n: l.name, f: l.faction, fm: l.format, d: l.detachments, u: l.units }))}`);
  return out.join('\n');
}

/** Lee una lista compartida. Devuelve la lista (con id nuevo) o el motivo por el que no se pudo leer. */
export function textoALista(t: string): { lista?: Lista; error?: string; avisos?: string[] } {
  const txt = t.trim();
  if (!txt) return { error: L('El texto está vacío.', 'The text is empty.') };
  // 1) el código exacto
  const code = /AW1:([A-Za-z0-9+/=]+)/.exec(txt);
  let raw: { n?: string; f?: Faccion; fm?: Formato; d?: string[]; u?: UnidadLista[]; name?: string; faction?: Faccion; format?: Formato; detachments?: string[]; units?: UnidadLista[] } | null = null;
  try {
    if (code) raw = JSON.parse(unb64(code[1]));
    else if (txt.startsWith('{')) raw = JSON.parse(txt);
  } catch {
    return { error: L('El código de la lista está roto o incompleto.', 'The list code is broken or incomplete.') };
  }
  if (raw) {
    const faction = raw.f ?? raw.faction;
    const units = (raw.u ?? raw.units ?? []).filter((u) => u && CATALOGO[u.ficha]);
    if (faction !== 'csm' && faction !== 'sm') return { error: L('No sé de qué facción es la lista.', 'Unknown faction.') };
    const lost = (raw.u ?? raw.units ?? []).length - units.length;
    return {
      lista: { id: nuevoId(), name: raw.n ?? raw.name ?? L('Lista importada', 'Imported list'), faction, format: ([1000, 2000, 3000] as const).find((x) => x === Number(raw.fm ?? raw.format)) ?? 1000, detachments: raw.d ?? raw.detachments ?? [], units, author: 'jugador' },
      avisos: lost > 0 ? [L(`${lost} unidad(es) no están en el catálogo y se han quitado.`, `${lost} unit(s) are not in the catalog and were dropped.`)] : [],
    };
  }
  // 2) texto a mano: una unidad por línea, con su número de miniaturas entre paréntesis
  const lines = txt.split('\n').map((x) => x.trim()).filter(Boolean);
  const isChaos = /chaos|caos|☠|heretic|legionar|cultist/i.test(txt);
  const faction: Faccion = isChaos ? 'csm' : 'sm';
  const fichas = fichasDe(faction);
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const units: UnidadLista[] = [];
  const avisos: string[] = [];
  for (const line of lines) {
    if (/^(destacamentos?|detachments?)\s*:/i.test(line) || /\bpts\b/i.test(line) || line.startsWith('·') || line.startsWith('«')) continue;
    const m = /^[-*•]?\s*(?:(\d+)\s*[x×]\s*)?(.+?)(?:\s*\((\d+)\))?(?:\s*·.*)?$/.exec(line);
    if (!m) continue;
    const n = norm(m[2]);
    const f = fichas.find((x) => norm(x.name) === n) ?? fichas.find((x) => norm(x.name).startsWith(n) || n.startsWith(norm(x.name)));
    if (!f) {
      if (/^[-*•]/.test(line)) avisos.push(L(`No reconozco «${m[2]}».`, `Unknown unit "${m[2]}".`));
      continue;
    }
    const want = Number(m[3] ?? m[1] ?? f.sizes[0].models);
    const size = f.sizes.find((s) => s.models === want) ?? f.sizes[0];
    if (size.models !== want) avisos.push(L(`${f.name}: no admite ${want} miniaturas, pongo ${size.models}.`, `${f.name}: ${want} models not allowed, using ${size.models}.`));
    let k = 1;
    const base = f.id.replace(/^(sm|csm)_/, '');
    while (units.some((u) => u.uid === `${base}${k > 1 ? k : ''}`)) k++;
    units.push({ uid: `${base}${k > 1 ? k : ''}`, ficha: f.id, models: size.models, picks: [], ...(/warlord|señor de la guerra/i.test(line) ? { warlord: true } : {}) });
  }
  if (!units.length) return { error: L('No encuentro ninguna unidad del catálogo en el texto.', 'No catalog units found in the text.') };
  const fmt = /3000/.test(txt) ? 3000 : /2000/.test(txt) ? 2000 : 1000;
  return {
    lista: { id: nuevoId(), name: lines[0].replace(/^[☠⚜]\s*/, '').slice(0, 60), faction, format: fmt, detachments: [faction === 'csm' ? 'renegade_raiders' : 'devastator_b'], units, author: 'jugador' },
    avisos: [L('Importada desde texto: el equipo y las mejoras van por defecto; revísalos.', 'Imported from plain text: wargear and enhancements are default; check them.'), ...avisos],
  };
}
