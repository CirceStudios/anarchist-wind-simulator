// Estado común que reciben las IA (Circe y el Cogitador, en película y en modo DeepSeek) para decidir.
// Antes cada modo armaba el suyo y faltaban cosas: destacamentos y doctrina en la película, marcas de misión,
// objetivos asegurados, estratagemas activas, cuándo puntúa cada cosa… Aquí está todo en un solo sitio.
// Solo lee la partida: no tira dados ni cambia nada (las partidas guardadas se repiten igual).
import { DOCTRINE_NAME, DOCTRINE_TEXT, detachmentDoc } from '../data/codex11';
import { battle, MESA_W } from './battle';
import { Game, other, Side, squads, unitName } from './game';
import * as Mi from './missions';
import { L } from '../i18n';
import { ORIENTACION, VISION_COBERTURAS } from './cogitatorAI';
import { SM_STRATS } from './smStrats';

const STRAT_NAME: Record<string, string> = {
  reroll: 'Command Re-roll',
  contempt: 'Armour of Contempt',
  obdurate: 'Unfailingly Obdurate',
  warpcharged: 'Warpcharged Engines',
  ingress: 'Rapid Ingress',
  epic: 'Epic Challenge',
  scour: 'Scour and Seize',
  raiders: 'Opportunistic Raiders',
  counter: 'Counter-Offensive',
  grenades: 'Grenades',
};
const stratName = (k: string) => SM_STRATS.find((s) => s.key === k)?.name ?? STRAT_NAME[k] ?? k;

/** Qué sabe cada bando de los dos ejércitos: destacamentos, regla de ejército, doctrina activa. */
function armies(g: Game, side: Side) {
  const imperio = {
    ejercito: `${battle().scenario.faction} (Imperio)`,
    senor_de_la_guerra: battle().warlord ? unitName(battle().warlord!) : undefined,
    destacamentos: g.detachments?.map((id) => {
      const d = detachmentDoc(id);
      return d ? L(`${d.name}: ${d.rule[0]} (${d.rule[1]}) · en la simulación: ${d.engine}`, `${d.name}: ${d.rule[0]} (${d.rule[1]}) · in the simulation: ${d.engine}`) : id;
    }),
    combat_doctrine_activa: g.detachments ? (g.doctrine ? L(`${DOCTRINE_NAME[g.doctrine]}: sus unidades ${DOCTRINE_TEXT[g.doctrine]}`, `${DOCTRINE_NAME[g.doctrine]}: their units ${DOCTRINE_TEXT[g.doctrine]}`) : 'ninguna') : undefined,
    doctrinas_ya_usadas: g.doctrineUsed && Object.keys(g.doctrineUsed).length ? Object.entries(g.doctrineUsed).map(([d, n]) => `${DOCTRINE_NAME[d as keyof typeof DOCTRINE_NAME]} ×${n}`) : undefined,
    mejora_de_destacamento: g.enhancement ? (g.enhancement === 'champion' ? 'Champion of the First Company en los Terminators: Lethal Hits en cuerpo a cuerpo' : L('Corporeum Reliquary en los Terminators: pueden caer de la Reserva ya en la ronda 1', 'Corporeum Reliquary on the Terminators: they can drop from Reserves as early as Round 1')) : undefined,
    marca_de_ejercito: g.oath ? L(`${battle().commander.mark} sobre ${unitName(g.oath)} (repite los impactos contra ella)`, `${battle().commander.mark} on ${unitName(g.oath)} (re-rolls Hits against it)`) : undefined,
  };
  const caos = {
    ejercito: 'The Anarchist Wind (Renegade Raiders, Chaos Space Marines)',
    regla_de_ejercito: L('Pactos Oscuros: cada unidad HERETIC ASTARTES puede elegir Lethal Hits o Sustained Hits al atacar, y luego chequea Liderazgo con 2D6 (si falla, sufre heridas mortales). Asalto a Objetivos: +1 FP contra unidades que pisan un objetivo.', 'Dark Pacts: each HERETIC ASTARTES unit can pick Lethal Hits or Sustained Hits when attacking, then takes a 2D6 Leadership test (if failed, it suffers mortal wounds). Objectives Assault: +1 AP against units standing on an objective.'),
    unidad_marcada_por_spirit_thief: g.marked ? unitName(g.marked) : undefined,
    unholy_bloodshed: g.bloodshedUsed ? L('ya usado', 'already used') : L('disponible (Possessed, una vez por batalla)', 'available (Possessed, once per battle)'),
  };
  return side === 'P' ? { tu_ejercito: caos, ejercito_rival: imperio } : { tu_ejercito: imperio, ejercito_rival: caos };
}

/** Marcas de misión vistas desde un bando: qué está marcado, quién lo eligió y a quién da puntos. */
function marks(g: Game, side: Side) {
  const who = (s: Mi.MissionMark['chosenBy']) => (s === 'mision' ? L('la propia misión', 'the mission itself') : s === side ? 'tú' : L('el rival', 'the enemy'));
  return Mi.missionMarks(g).map((m) => ({
    marca: m.tag,
    sobre: m.kind === 'unit' ? `${unitName(m.id)} (${g.units[m.id]?.side === side ? L('unidad TUYA', 'YOUR unit') : L('unidad RIVAL', 'ENEMY unit')})` : Mi.objLabel(g, m.id, side),
    carta: m.card,
    la_eligio: who(m.chosenBy),
    puntos_para: m.card === Mi.PRIMARIES[g.ms.primary].name && m.chosenBy === 'mision' ? L('los dos', 'both') : m.forSide === side ? 'ti' : L('el rival', 'the enemy'),
    significa: m.why,
  }));
}

/** Efectos que siguen activos en la mesa. */
function effects(g: Game, side: Side) {
  const foe = other(side);
  const sticky = Object.entries(g.sticky ?? {}).filter(([o]) => g.objs.some((x) => x.id === o));
  const ownArmed = side === 'P' ? [...(g.cmdArmed ? ['reroll'] : []), ...(g.armed ?? [])] : (g.smArmed ?? []).filter((a) => a.phase === `${g.round}|${g.turn}|${g.phase}`).map((a) => a.key);
  const out = {
    objetivos_asegurados: sticky.length ? sticky.map(([o, s]) => L(`${Mi.objLabel(g, o, side)}: sigue siendo ${s === side ? 'TUYO' : 'del RIVAL'} aunque se vacíe, hasta que el otro bando lo controle`, `${Mi.objLabel(g, o, side)}: stays ${s === side ? 'YOURS' : 'the ENEMY\'s'} even when empty, until the other side controls it`)) : undefined,
    for_the_emperor: g.forEmperor && g.units[g.forEmperor]?.alive > 0 ? L(`${unitName(g.forEmperor)} (${g.units[g.forEmperor].side === side ? 'tuya' : 'rival'}) tiene +1 OC por miniatura`, `${unitName(g.forEmperor)} (${g.units[g.forEmperor].side === side ? 'yours' : 'enemy'}) has +1 OC per model`) : undefined,
    suprimidas: g.suppressed?.length ? g.suppressed.filter((id) => g.units[id]?.alive > 0).map((id) => L(`${unitName(id)}: −1 al impactar (Domination Fire)`, `${unitName(id)}: −1 to hit (Domination Fire)`)) : undefined,
    tus_estratagemas_preparadas: ownArmed.length ? ownArmed.map(stratName) : undefined,
    estratagemas_usadas_esta_fase: g.used.length ? g.used.map((u) => `${u.startsWith(side) ? 'tú' : 'rival'}: ${stratName(u.split(':')[1])}`) : undefined,
    estratagemas_usadas_en_la_partida: (() => {
      const log = g.stratLog ?? [];
      if (!log.length) return undefined;
      const count = (s: Side) => {
        const c: Record<string, number> = {};
        for (const e of log) if (e.side === s) c[stratName(e.key)] = (c[stratName(e.key)] ?? 0) + 1;
        return Object.entries(c).map(([k, n]) => `${k} ×${n}`);
      };
      return { tuyas: count(side), del_rival: count(foe) };
    })(),
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined));
}

/** Lo que se ha puntuado hasta ahora, con su momento (las últimas anotaciones). */
function scored(g: Game, side: Side) {
  const AT: Record<string, string> = { mando: L('final de Mando', 'end of Command phase'), mandoFinal: L('final de turno (ronda final)', 'end of turn (final round)'), finTurno: L('final de turno', 'end of turn'), finTurnoRival: L('final del turno rival', 'end of the enemy turn'), finRonda: L('final de ronda', 'end of round'), accion: L('acción inmediata', 'immediate action'), accionFin: L('acción completada', 'action completed') };
  return g.ms.scored.slice(-10).map((x) => `R${x.round} ${x.side === side ? 'tú' : 'rival'} +${x.vp} · ${x.text}${x.at ? ` (${AT[x.at]})` : ''}`);
}

/** El bloque común: se añade al estado de cada decisión de DeepSeek. */
export function sharedState(g: Game, side: Side) {
  return {
    ...(MESA_W !== 60 ? { mesa: L(`ONSLAUGHT: mesa de ${MESA_W}"×44" (x de 0 a ${MESA_W}), no de 60"; las coordenadas del estado ya están en esa mesa`, `ONSLAUGHT: ${MESA_W}"×44" table (x 0 to ${MESA_W}), not 60"; state coordinates already use it`) } : {}),
    orientacion: ORIENTACION,
    vision: battle().cfg.coverLOS ? VISION_COBERTURAS : undefined,
    ejercitos: armies(g, side),
    giro_de_mision: g.ms.twist ? `${Mi.TWISTS[g.ms.twist].name}: ${Mi.TWISTS[g.ms.twist].text}` : undefined,
    cuando_puntua_cada_cosa: Mi.scoringGuide(g, side),
    marcas_de_mision: (() => {
      const m = marks(g, side);
      return m.length ? m : undefined;
    })(),
    efectos_activos: (() => {
      const e = effects(g, side);
      return Object.keys(e).length ? e : undefined;
    })(),
    puntuaciones_recientes: g.ms.scored.length ? scored(g, side) : undefined,
    unidades_vivas: { tuyas: squads(g, side).length, rivales: squads(g, other(side)).length },
  };
}
