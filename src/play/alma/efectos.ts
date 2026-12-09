// 🗝 Turbopepino, fase 3: lo que gana el Rey en la partida cuando un personaje le cuenta un secreto con efecto.
// Lo llaman los canales de la Cruzada; el Templo aplica el favor de los dioses con la misma función.

import { L, getLang } from '../../i18n';
import { ag } from '../galaxia/agentes';
import { dip, LEADER } from '../galaxia/diplomacia';
import { emp } from '../galaxia/empireo';
import { GRES_INFO, log, type GState } from '../galaxia/estado';
import { GOD_INFO, saveTemple, temple } from '../templo';
import type { EfectoSecreto, Secreto } from './alma';

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const num = (n: number) => n.toLocaleString(getLang() === 'en' ? 'en-US' : 'es-ES');

/** Lo que hará el secreto, en una línea (para el Dosier). */
export function efectoTexto(e?: EfectoSecreto): string | null {
  if (!e) return null;
  switch (e.k) {
    case 'res':
      return `+${num(e.n)} ${GRES_INFO[e.res].name.toLowerCase()}`;
    case 'saber':
      return L(`+${e.n} de conocimiento`, `+${e.n} knowledge`);
    case 'plan':
      return L(`descubres el plan de ${LEADER[e.f].name}`, `you learn ${LEADER[e.f].name}'s plan`);
    case 'amenaza':
      return L(`−${e.n} de Amenaza`, `−${e.n} Threat`);
    case 'actitud':
      return L(`+${e.n} de actitud de ${LEADER[e.f].name}`, `+${e.n} attitude from ${LEADER[e.f].name}`);
    case 'favor':
      return L(`+${e.n} de favor de ${GOD_INFO[e.dios].name}`, `+${e.n} favour with ${GOD_INFO[e.dios].name}`);
  }
}

/** Aplica el efecto de un secreto recién contado. Devuelve la nota para el jugador (o null si no tiene efecto). */
export function aplicarSecreto(g: GState | null, s: Secreto, quien: string): string | null {
  const e = s.efecto;
  if (!e) return null;
  if (e.k === 'favor') {
    const d = temple();
    d.favor[e.dios] = clamp((d.favor[e.dios] ?? 0) + e.n, 0, 100);
    saveTemple();
  } else {
    if (!g) return null;
    if (e.k === 'res') g.res[e.res] = (g.res[e.res] ?? 0) + e.n;
    else if (e.k === 'saber') emp(g).research += e.n;
    else if (e.k === 'amenaza') g.threat = Math.max(0, g.threat - e.n);
    else if (e.k === 'actitud') dip(g).rel[e.f].att = clamp(dip(g).rel[e.f].att + e.n, -100, 100);
    else if (e.k === 'plan') {
      const p = ag(g).plan[e.f];
      if (p && !p.done) p.read = true;
      else {
        // sin plan en marcha: lo que cuenta vale como información
        emp(g).research += 15;
        const nota = L(`🗝 ${quien} te cuenta lo que trama ${LEADER[e.f].name}, aunque ahora no tiene plan en marcha: +15 de conocimiento.`, `🗝 ${quien} tells you what ${LEADER[e.f].name} is up to, though no plan is underway: +15 knowledge.`);
        log(g, 'sistema', nota);
        return nota;
      }
    }
  }
  const nota = L(`🗝 Secreto de ${quien}: ${efectoTexto(e)}.`, `🗝 ${quien}'s secret: ${efectoTexto(e)}.`);
  if (g) log(g, 'sistema', nota);
  return nota;
}
