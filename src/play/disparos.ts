// 🔫 Disparos visibles y audibles en el tablero: de cada tirada de ataque sale qué armas suenan (muestras de
// ElevenLabs, public/sfx) y qué proyectiles se dibujan entre el atacante y el blanco (TutorialBoard ShotFx).
import type { RollResult } from '../tutorial/dice';
import { shotMs, type ShotGun } from '../tutorial/TutorialBoard';
import * as sfx from './sfx';

interface Kind {
  style: ShotGun['style'];
  sound: string;
}
/** Qué es un arma por su nombre (las de la lista de Circe y las de los rivales). */
export function weaponKind(name: string, melee: boolean): Kind {
  const n = name.toLowerCase();
  if (melee) {
    if (/fist|puño|claw|garra|hammer|martillo|chainfist|klaw/.test(n)) return { style: 'bala', sound: 'puno' };
    if (/accursed|maldit|daemon|demon/.test(n)) return { style: 'bala', sound: 'arma_maldita' };
    return { style: 'bala', sound: 'espada_sierra' };
  }
  if (/flam|llama|burna|skorcha|fuego/.test(n)) return { style: 'fuego', sound: 'lanzallamas' };
  if (/melta|fusion|fusión/.test(n)) return { style: 'melta', sound: 'melta' };
  if (/plasma|ion|pulse|pulso/.test(n)) return { style: 'plasma', sound: 'plasma' };
  if (/las(cannon|cañ)|lascan|laser|láser|lance|lanza/.test(n)) return { style: 'laser', sound: 'lascannon' };
  if (/missile|misil|rocket|cohete|krak|frag missile|seeker/.test(n)) return { style: 'misil', sound: 'misil' };
  if (/grenade|granad|launcher|lanzagr/.test(n)) return { style: 'misil', sound: 'lanzagranadas' };
  if (/chaincannon|reaper|minigun|rotary|gatling|assault cannon/.test(n)) return { style: 'pesada', sound: 'chaincannon' };
  if (/autocannon|autocañ|battle cannon|cannon|cañón/.test(n)) return { style: 'pesada', sound: 'autocanon' };
  if (/heavy bolter|bólter pesado|bolter pesado|big shoota/.test(n)) return { style: 'pesada', sound: 'bolter_pesado' };
  if (/combi|twin|storm bolter/.test(n)) return { style: 'bala', sound: 'combi_bolter' };
  if (/pistol|pistola|slugga/.test(n)) return { style: 'bala', sound: 'pistola' };
  if (/rail|riel/.test(n)) return { style: 'laser', sound: 'riel_naval' };
  return { style: 'bala', sound: 'bolter' };
}

export interface Volley {
  guns: ShotGun[];
  melee: boolean;
  ms: number;
  sounds: { name: string; at: number }[]; // ms desde el inicio
}
/** La andanada de una tirada de ataque (null si no es un ataque). */
export function volleyOf(r: RollResult): Volley | null {
  const c = r.ctx;
  if (!c || c.kind !== 'attack') return null;
  const melee = c.type === 'MELEE';
  const list = (r.perWeapon ?? []).filter((t) => t.attacks > 0);
  const kinds = list.map((t) => weaponKind(t.name, melee));
  const guns: ShotGun[] = list.map((t, i) => ({ style: kinds[i].style, n: Math.max(1, Math.min(10, t.attacks)) }));
  const ms = melee ? 900 : guns.length ? shotMs(guns) : 600;
  const sounds = kinds.slice(0, 4).map((k, i) => ({ name: k.sound, at: i * 160 }));
  if (!sounds.length) sounds.push({ name: melee ? 'espada_sierra' : 'bolter', at: 0 });
  return { guns, melee, ms, sounds };
}

/** Suena la andanada: cada arma una vez (con su variante) y, si no hiere, el rebote en la armadura. */
export function playVolley(v: Volley, hurt: boolean, pan = 0) {
  for (const s of v.sounds) void sfx.sample(s.name, { delay: s.at / 1000, vol: 0.75, pan });
  if (!hurt && !v.melee) void sfx.sample('rebote', { delay: v.ms / 1000 - 0.2, vol: 0.6, pan: -pan });
}

/** Grito al cargar, según quién carga. */
export function chargeCry(faction: string | null) {
  const f = faction ?? '';
  const name = /ork/i.test(f) ? 'grito_orko' : /t'?au/i.test(f) ? 'grito_xenos' : /militarum|guard|pirat/i.test(f) ? 'grito_carga_humano' : 'grito_carga';
  void sfx.sample(name, { vol: 0.85 });
}
