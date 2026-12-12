// Tiradas en vivo del tutorial: dados reales, resultados explicables paso a paso.
import { requiredWoundRoll, resolveDiceExpr, rollD6 } from '../engine/combatEngine';
import { WeaponProfile } from '../types/warhammer';
import { L } from '../i18n';

export interface Die {
  value: number;
  ok: boolean;
  crit?: boolean;
  rerolled?: boolean;
  first?: number; // si se repitió: lo que salió antes (la Sala de Resolución enseña los dos dados)
  note?: string;
  weapon?: number; // índice del arma (en AttackSpec.weapons) que tiró este dado
}

/** Lo que hizo cada arma en una tirada real (para la Sala de Resolución). */
export interface WeaponTally {
  name: string;
  attacks: number;
  hits: number; // incluidos los extra de Sustained
  critHits: number;
  wounds: number; // incluidas las Lethal y las Devastating
  critWounds: number;
  mortalPackets: number; // heridas convertidas en mortales (Devastating)
  saved: number;
  unsaved: number;
  rawDamage: number; // daño de los paquetes antes de perder el sobrante
  damage: number; // daño que hizo de verdad
  kills: number;
  mortalDamage: number;
}

export interface DiceRow {
  label: string;
  hint: string;
  dice: Die[];
}

export interface TargetProfile {
  toughness: number;
  save: number;
  invuln?: number;
  fnp?: number; // No Hay Dolor: cada punto de daño se ignora con ese resultado o más
  woundsPerModel: number;
  models: number;
  isVehicle?: boolean;
  isInfantry?: boolean;
  isMonster?: boolean; // MONSTER (las condicionales «non-MONSTER/VEHICLE» no valen contra él)
  isFly?: boolean; // FLY (Anti-Fly)
  currentWounds?: number; // heridas que le quedan a la miniatura ya dañada
}

/** Modificador al impactar de un arma: el general más Big Guns (las pistolas, CLOSE_QUARTERS, quedan libres), con tope ±1. */
export function hitModOf(w: WeaponProfile, m: AttackMods): number {
  if (w.abilities.includes('IGNORES_HIT_MODS') || w.abilities.includes('IGNORES_COVER')) return 0;
  const base = m.hitMod ?? 0;
  return m.bigGuns && !w.abilities.includes('CLOSE_QUARTERS') ? Math.max(-1, Math.min(1, base - 1)) : base;
}

export interface AttackMods {
  hitMod?: number; // +1 / -1 al impactar (el 6 siempre impacta y el 1 siempre falla)
  bigGuns?: boolean; // Big Guns Never Tire: −1 al impactar salvo pistolas (CLOSE_QUARTERS en 11ª)
  cover?: boolean; // Beneficio de Cobertura: +1 a la salvación por armadura
  apBonus?: number; // +1 = mejor FP (Asalto a Objetivos)
  apPenalty?: number; // Unfailingly Obdurate del defensor
  rerollHits?: boolean;
  rerollHitOnes?: boolean; // Renewed Focus
  rerollWoundOnes?: boolean;
  rerollWounds?: boolean;
  sustained?: boolean; // Pacto Oscuro: Sustained Hits 1
  lethal?: boolean; // Pacto Oscuro: Lethal Hits
  devastating?: boolean; // Unholy Bloodshed
  woundPenaltyStrGtT?: boolean; // Gravis Siege Force: -1 al herir si la F supera la R
  rerollOneHit?: boolean; // Ironstorm Spearhead: repite UN impacto fallado
  rerollOneWound?: boolean; // … y UNA herida fallada
  damageMinus?: number; // Tactical Dreadnought Fortitude: −1 al daño de cada ataque (mínimo 1)
  cmdReroll?: 'attack' | 'save'; // Command Re-roll preparado: repite UN dado fallido (impactar/herir del atacante o salvación del defensor)
}

export interface AttackSpec {
  kind: 'attack';
  weapons: WeaponProfile[];
  target: TargetProfile;
  mods?: AttackMods;
}

export interface ChargeSpec {
  kind: 'charge';
  bonus: number;
  needed: number;
  noAutoReroll?: boolean; // partida libre: el jugador decide si repetir
  dice?: number; // Bloodlust: 3D6
}

export interface AdvanceSpec {
  kind: 'advance';
  bonus: number;
  baseMove: number;
}

export interface GrenadeSpec {
  kind: 'grenades';
  target: TargetProfile;
}

export interface PactSpec {
  kind: 'pact';
  needed: number;
  rerollWithIcon: boolean;
}

export interface MachineSpiritsSpec {
  kind: 'machineSpirits';
  target: TargetProfile;
}

export type RollSpec =
  | AttackSpec
  | ChargeSpec
  | AdvanceSpec
  | GrenadeSpec
  | PactSpec
  | MachineSpiritsSpec;

export interface RollResult {
  rows: DiceRow[];
  headline: string;
  success: boolean;
  damage: number;
  modelsKilled: number;
  total?: number;
  rerolledByCommand?: boolean;
  woundsLeftOnModel?: number; // heridas de la miniatura dañada tras la tirada
  perWeapon?: WeaponTally[]; // desglose arma por arma (solo ataques)
  ctx?: RollCtx; // quién tira qué contra quién (para la Sala de Resolución)
  cmdRerollUsed?: boolean; // se gastó el Command Re-roll preparado
}

/** Contexto de una tirada: lo apunta la partida, no cambia los dados. */
export type RollCtx =
  | {
      kind: 'attack';
      attacker: string;
      defender: string;
      type: 'RANGED' | 'MELEE';
      weapons: WeaponProfile[];
      owners: string[]; // quién empuña cada arma (id de unidad)
      target: TargetProfile; // perfil al que se dispara (escuadra o su líder con Precision)
      mods: AttackMods;
      notes: string[];
      precision: boolean;
      before: { alive: number; max: number };
    }
  | { kind: 'charge'; attacker: string; defender: string; needed: number; bonus: number; why: string[]; dice: number; p: number; distance: number }
  | { kind: 'other'; label: string; unit?: string; target?: string };

/** No Hay Dolor: una tirada por punto de daño; sin la regla no se tira nada. */
function afterFnp(d: number, t: TargetProfile): number {
  if (!t.fnp) return d;
  let left = d;
  for (let i = 0; i < d; i++) if (rollD6() >= t.fnp) left--;
  return left;
}

function allocate(damagePackets: number[], t: TargetProfile, owners?: number[], tally?: WeaponTally[]): { damage: number; killed: number; current: number } {
  let killed = 0;
  let current = t.currentWounds ?? t.woundsPerModel;
  let damage = 0;
  for (let i = 0; i < damagePackets.length; i++) {
    const d = damagePackets[i];
    if (killed >= t.models) break;
    const applied = Math.min(current, d); // el daño sobrante se pierde
    damage += applied;
    current -= applied;
    const who = owners && tally ? tally[owners[i]] : undefined;
    if (who) who.damage += applied;
    if (current <= 0) {
      killed++;
      if (who) who.kills++;
      current = t.woundsPerModel;
    }
  }
  return { damage, killed, current };
}

function allocateMortals(mortals: number, t: TargetProfile, prior: { killed: number; current: number }, owners?: number[], tally?: WeaponTally[]) {
  // Las heridas mortales sí pasan a la siguiente miniatura.
  let { killed, current } = prior;
  let dmg = 0;
  for (let i = 0; i < mortals && killed < t.models; i++) {
    current -= 1;
    dmg++;
    const who = owners && tally ? tally[owners[i]] : undefined; // owners: un dueño por punto de daño mortal
    if (who) {
      who.damage++;
      who.mortalDamage++;
    }
    if (current <= 0) {
      killed++;
      if (who) who.kills++;
      current = t.woundsPerModel;
    }
  }
  return { killed, damage: dmg, current };
}

/** [BLAST]: +1 ataque por cada 5 miniaturas del objetivo, por cada arma de la unidad. */
export const blastBonus = (w: WeaponProfile, t: TargetProfile) => (w.abilities.includes('BLAST') ? Math.floor(t.models / 5) : 0);

function antiThreshold(w: WeaponProfile, t: TargetProfile): number | null {
  if (t.isVehicle && w.abilities.includes('ANTI_VEHICLE_2')) return 2;
  if (t.isVehicle && w.abilities.includes('ANTI_VEHICLE_3')) return 3;
  if (t.isInfantry && w.abilities.includes('ANTI_INFANTRY_4')) return 4;
  if (t.isFly && w.abilities.includes('ANTI_FLY_2')) return 2;
  return null;
}

function resolveAttack(spec: AttackSpec): RollResult {
  const m = spec.mods ?? {};
  const t = spec.target;
  const hitRow: DiceRow = { label: L('Impactar', 'Hit'), hint: '', dice: [] };
  const woundRow: DiceRow = { label: L('Herir', 'Wound'), hint: '', dice: [] };
  const saveRow: DiceRow = { label: L('Salvar (rival)', 'Save (enemy)'), hint: '', dice: [] };

  const normalWounds: { w: WeaponProfile; i: number }[] = [];
  const devastatingPackets: number[] = [];
  const devastatingOwners: number[] = [];
  const hitsToWound: { w: WeaponProfile; autoWound: boolean; i: number }[] = [];
  const tally: WeaponTally[] = spec.weapons.map((w) => ({ name: w.name, attacks: 0, hits: 0, critHits: 0, wounds: 0, critWounds: 0, mortalPackets: 0, saved: 0, unsaved: 0, rawDamage: 0, damage: 0, kills: 0, mortalDamage: 0 }));
  const hintsHit: string[] = [];
  const hintsWound: string[] = [];
  let cr = m.cmdReroll ?? null; // Command Re-roll: un solo dado, el primer fallo
  let crUsed = false;
  let oneHit = !!m.rerollOneHit;
  let oneWound = !!m.rerollOneWound;

  for (const [wi, w] of spec.weapons.entries()) {
    let attacks = 0;
    const countRolls = w.countInUnit;
    for (let i = 0; i < countRolls; i++) attacks += resolveDiceExpr(w.attacks).total + blastBonus(w, spec.target);
    tally[wi].attacks = attacks;
    if (w.skill === null) {
      for (let i = 0; i < attacks; i++) hitsToWound.push({ w, autoWound: false, i: wi });
      tally[wi].hits += attacks;
      hintsHit.push(`${w.name}: ${L('impacta solo (Torrent)', 'auto-hits (Torrent)')}`);
      continue;
    }
    const hmHint = hitModOf(w, m);
    hintsHit.push(`${w.name}: ${Math.max(2, Math.min(6, w.skill - hmHint))}+${hmHint > 0 ? ' (+1 Heavy)' : hmHint < 0 ? ' (-1)' : ''}`);
    for (let i = 0; i < attacks; i++) {
      const hm = hitModOf(w, m);
      const hits = (v: number) => v === 6 || (v !== 1 && v + hm >= (w.skill ?? 7));
      let r = rollD6();
      const r0 = r;
      let rerolled = false;
      if (!hits(r) && (m.rerollHits || (m.rerollHitOnes && r === 1))) {
        r = rollD6();
        rerolled = true;
      }
      if (!rerolled && !hits(r) && oneHit) {
        r = rollD6();
        rerolled = true;
        oneHit = false;
      }
      let cmd = false;
      if (!rerolled && !hits(r) && cr === 'attack') {
        r = rollD6();
        rerolled = true;
        cmd = true;
        cr = null;
        crUsed = true;
      }
      const crit = r === 6;
      const ok = hits(r);
      const nmv = !t.isVehicle && !t.isMonster; // las condicionales «non-MONSTER/VEHICLE»
      const sus2 = w.abilities.includes('SUSTAINED_HITS_2') || (nmv && w.abilities.includes('SUSTAINED_HITS_2_NMV'));
      const sustained = crit && (m.sustained || sus2 || w.abilities.includes('SUSTAINED_HITS_1'));
      const extraHits = sustained ? (sus2 ? 2 : 1) : 0;
      const lethal = crit && (m.lethal || w.abilities.includes('LETHAL_HITS') || (nmv && w.abilities.includes('LETHAL_HITS_NMV')));
      hitRow.dice.push({
        value: r,
        ok,
        crit,
        rerolled,
        first: rerolled ? r0 : undefined,
        note: cmd ? 'Command Re-roll' : sustained ? L(`+${extraHits} impacto${extraHits > 1 ? 's' : ''}`, `+${extraHits} hit${extraHits > 1 ? 's' : ''}`) : lethal ? L('hiere solo', 'auto-wound') : undefined,
        weapon: wi,
      });
      if (ok) {
        hitsToWound.push({ w, autoWound: lethal, i: wi });
        for (let k = 0; k < extraHits; k++) hitsToWound.push({ w, autoWound: false, i: wi });
        tally[wi].hits += 1 + extraHits;
        if (crit) tally[wi].critHits++;
      }
    }
  }

  const seenWoundHint = new Set<string>();
  for (const h of hitsToWound) {
    const need = requiredWoundRoll(h.w.strength, t.toughness);
    const anti = antiThreshold(h.w, t);
    const lance = (h.w.abilities.includes('LANCE') ? 1 : 0) - (m.woundPenaltyStrGtT && h.w.strength > t.toughness ? 1 : 0);
    const key = `${h.w.name}: ${need}+${anti ? ` (${L('crítico con', 'critical on')} ${anti}+)` : ''}${lance > 0 ? ` (${L('+1 Lance al cargar', '+1 Lance on charge')})` : lance < 0 ? ' (-1 Indomitable Defence)' : ''}`;
    if (!seenWoundHint.has(key)) {
      seenWoundHint.add(key);
      hintsWound.push(key);
    }
    if (h.autoWound) {
      woundRow.dice.push({ value: 6, ok: true, crit: false, note: L('automática', 'auto-wound'), weapon: h.i });
      normalWounds.push({ w: h.w, i: h.i });
      tally[h.i].wounds++;
      continue;
    }
    let r = rollD6();
    const r0 = r;
    let rerolled = false;
    const fails = (v: number) => {
      const critV = v === 6 || (anti !== null && v >= anti);
      return !(critV || v + lance >= need);
    };
    if (fails(r) && (m.rerollWounds || (m.rerollWoundOnes && r === 1))) {
      r = rollD6();
      rerolled = true;
    }
    if (!rerolled && fails(r) && oneWound) {
      r = rollD6();
      rerolled = true;
      oneWound = false;
    }
    let cmdW = false;
    if (!rerolled && fails(r) && cr === 'attack') {
      r = rollD6();
      rerolled = true;
      cmdW = true;
      cr = null;
      crUsed = true;
    }
    const crit = r === 6 || (anti !== null && r >= anti);
    const ok = !fails(r);
    const devastating = crit && (m.devastating || h.w.abilities.includes('DEVASTATING_WOUNDS') || (!t.isVehicle && !t.isMonster && h.w.abilities.includes('DEVASTATING_WOUNDS_NMV')));
    woundRow.dice.push({ value: r, ok, crit, rerolled, first: rerolled ? r0 : undefined, note: devastating ? L('mortal', 'mortal wound') : cmdW ? 'Command Re-roll' : undefined, weapon: h.i });
    if (!ok) continue;
    tally[h.i].wounds++;
    if (crit) tally[h.i].critWounds++;
    if (devastating) {
      const d = afterFnp(Math.max(1, resolveDiceExpr(h.w.damage).total - (m.damageMinus ?? 0)), t);
      devastatingPackets.push(d);
      devastatingOwners.push(h.i);
      tally[h.i].mortalPackets++;
      tally[h.i].rawDamage += d;
    } else normalWounds.push({ w: h.w, i: h.i });
  }

  const packets: number[] = [];
  const packetOwners: number[] = [];
  const saveHints = new Set<string>();
  for (const nw of normalWounds) {
    const ap = nw.w.ap - (m.apBonus ?? 0) + (m.apPenalty ?? 0); // ap negativo = mejor
    const effAp = Math.min(0, ap);
    const coverOk = !!m.cover && !nw.w.abilities.includes('IGNORES_COVER') && !(t.save <= 3 && effAp === 0);
    const armour = t.save - effAp - (coverOk ? 1 : 0);
    const need = Math.min(armour, t.invuln ?? 99);
    saveHints.add(`${L('FP', 'AP')} ${effAp === 0 ? '0' : effAp} → ${L('salva a', 'saves on')} ${need > 6 ? L('imposible', 'impossible') : `${need}+`}${t.invuln && t.invuln <= armour ? ' (invulnerable)' : coverOk ? ` (${L('cobertura', 'cover')})` : ''}`);
    let r = rollD6();
    const r0 = r;
    let saved = r !== 1 && r >= need;
    let cmdS = false;
    if (!saved && cr === 'save') {
      r = rollD6();
      saved = r !== 1 && r >= need;
      cmdS = true;
      cr = null;
      crUsed = true;
    }
    saveRow.dice.push({ value: r, ok: !saved, weapon: nw.i, rerolled: cmdS || undefined, first: cmdS ? r0 : undefined, note: cmdS ? 'Command Re-roll' : undefined }); // ok = bueno para nosotros
    if (saved) tally[nw.i].saved++;
    else {
      const d = afterFnp(Math.max(1, resolveDiceExpr(nw.w.damage).total - (m.damageMinus ?? 0)), t);
      packets.push(d);
      packetOwners.push(nw.i);
      tally[nw.i].unsaved++;
      tally[nw.i].rawDamage += d;
    }
  }

  const normal = allocate(packets, t, packetOwners, tally);
  const mortalDamage = devastatingPackets.reduce((a, b) => a + b, 0);
  const mortalOwners = devastatingPackets.flatMap((d, j) => new Array(d).fill(devastatingOwners[j]));
  const mort = allocateMortals(mortalDamage, t, { killed: normal.killed, current: normal.current }, mortalOwners, tally);

  hitRow.hint = hintsHit.join(' · ');
  woundRow.hint = hintsWound.join(' · ');
  saveRow.hint = Array.from(saveHints).join(' · ') || L('No hay nada que salvar', 'Nothing to save');

  const damage = normal.damage + mort.damage;
  const killed = Math.min(t.models, mort.killed);
  const rows = [hitRow, woundRow];
  if (saveRow.dice.length) rows.push(saveRow);
  const hits = hitsToWound.length;
  const wounds = normalWounds.length + devastatingPackets.length;
  return {
    rows,
    headline: L(
      `${hits} impactos → ${wounds} heridas → ${damage} daño${killed ? ` · ${killed} baja${killed > 1 ? 's' : ''}` : ''}${devastatingPackets.length ? ` (incluye ${mortalDamage} mortales)` : ''}`,
      `${hits} hit${hits === 1 ? '' : 's'} → ${wounds} wound${wounds === 1 ? '' : 's'} → ${damage} damage${killed ? ` · ${killed} kill${killed > 1 ? 's' : ''}` : ''}${devastatingPackets.length ? ` (includes ${mortalDamage} mortal${mortalDamage === 1 ? '' : 's'})` : ''}`,
    ),
    success: damage > 0,
    damage,
    modelsKilled: killed,
    cmdRerollUsed: crUsed || undefined,
    woundsLeftOnModel: mort.current,
    perWeapon: tally,
  };
}

function roll2D6(): [number, number] {
  return [rollD6(), rollD6()];
}

export function resolveRoll(spec: RollSpec): RollResult {
  switch (spec.kind) {
    case 'attack':
      return resolveAttack(spec);
    case 'charge': {
      const n = spec.dice ?? 2;
      const rollN = () => Array.from({ length: n }, () => rollD6());
      let ds = rollN();
      const ds0 = ds;
      let total = ds.reduce((x, y) => x + y, 0) + spec.bonus;
      let rerolled = false;
      if (total < spec.needed && !spec.noAutoReroll) {
        // Command Re-roll (1 PM): repite todos los dados.
        ds = rollN();
        total = ds.reduce((x, y) => x + y, 0) + spec.bonus;
        rerolled = true;
      }
      const ok = total >= spec.needed;
      return {
        rows: [
          {
            label: `${L('Carga', 'Charge')} ${n}D6`,
            hint: `${ds.join(' + ')}${spec.bonus ? ` + ${spec.bonus} ${L('de bonus', 'bonus')}` : ''} = ${total}" (${L('necesitas', 'need')} ${spec.needed}")`,
            dice: ds.map((value, i) => ({ value, ok, rerolled, first: rerolled ? ds0[i] : undefined })),
          },
        ],
        headline: ok ? L(`¡Carga de ${total}"! Llegamos.`, `${total}" Charge! We made it.`) : L(`Solo ${total}"... la carga falla.`, `Only ${total}"... charge failed.`),
        success: ok,
        damage: 0,
        modelsKilled: 0,
        total,
        rerolledByCommand: rerolled,
      };
    }
    case 'advance': {
      const r = rollD6();
      const total = spec.baseMove + r + spec.bonus;
      return {
        rows: [
          {
            label: L('Avance D6', 'Advance D6'),
            hint: `${spec.baseMove}" + ${r}${spec.bonus ? ` + ${spec.bonus}` : ''} = ${total}"`,
            dice: [{ value: r, ok: true }],
          },
        ],
        headline: `${L('Movimiento total', 'Total movement')}: ${total}"`,
        success: true,
        damage: 0,
        modelsKilled: 0,
        total,
      };
    }
    case 'grenades': {
      const dice: Die[] = [];
      let mortals = 0;
      for (let i = 0; i < 6; i++) {
        const r = rollD6();
        const ok = r >= 4;
        if (ok) mortals++;
        dice.push({ value: r, ok });
      }
      const res = allocateMortals(mortals, spec.target, { killed: 0, current: spec.target.currentWounds ?? spec.target.woundsPerModel });
      return {
        woundsLeftOnModel: res.current,
        rows: [{ label: L('Granadas 6D6', 'Grenades 6D6'), hint: L('Cada 4+ = 1 herida mortal (sin salvación)', 'Each 4+ = 1 mortal wound (no save)'), dice }],
        headline: L(
          `${mortals} heridas mortales${res.killed ? ` · ${res.killed} baja${res.killed > 1 ? 's' : ''}` : ''}`,
          `${mortals} mortal wound${mortals === 1 ? '' : 's'}${res.killed ? ` · ${res.killed} kill${res.killed > 1 ? 's' : ''}` : ''}`,
        ),
        success: mortals > 0,
        damage: res.damage,
        modelsKilled: res.killed,
      };
    }
    case 'pact': {
      let [a, b] = roll2D6();
      const [a0, b0] = [a, b];
      let rerolled = false;
      if (a + b < spec.needed && spec.rerollWithIcon) {
        [a, b] = roll2D6();
        rerolled = true;
      }
      const ok = a + b >= spec.needed;
      return {
        rows: [
          {
            label: L('Pacto Oscuro 2D6', 'Dark Pact 2D6'),
            hint: `${a} + ${b} = ${a + b} (${L('necesitas', 'need')} ${spec.needed}+)${rerolled ? L(' · repetido con el Chaos Icon', ' · re-rolled with Chaos Icon') : ''}`,
            dice: [
              { value: a, ok, rerolled, first: rerolled ? a0 : undefined },
              { value: b, ok, rerolled, first: rerolled ? b0 : undefined },
            ],
          },
        ],
        headline: ok
          ? L('¡Pacto aceptado! Los dioses sonríen.', 'Pact accepted! The gods smile upon you.')
          : L('Pacto fallido: la unidad sufre D3 mortales (pero el bonus se mantiene).', 'Pact failed: unit suffers D3 mortal wounds (bonus still applies).'),
        success: ok,
        damage: 0,
        modelsKilled: 0,
        total: a + b,
      };
    }
    case 'machineSpirits': {
      const r = rollD6();
      let mortals = 0;
      let text = L('Nada (1)', 'Nothing (1)');
      if (r >= 2 && r <= 3) {
        mortals = resolveDiceExpr('D3').total;
        text = `D3 → ${mortals} ${L('mortales', 'mortals')}`;
      } else if (r <= 5 && r >= 4) {
        mortals = 3;
        text = L('3 mortales', '3 mortals');
      } else if (r === 6) {
        mortals = resolveDiceExpr('D3').total + 3;
        text = `D3+3 → ${mortals} ${L('mortales', 'mortals')}`;
      }
      const res = allocateMortals(mortals, spec.target, { killed: 0, current: spec.target.currentWounds ?? spec.target.woundsPerModel });
      return {
        woundsLeftOnModel: res.current,
        rows: [
          {
            label: 'Corrupt Machine Spirits',
            hint: L('1: nada · 2-3: D3 · 4-5: 3 · 6: D3+3 mortales', '1: nothing · 2-3: D3 · 4-5: 3 · 6: D3+3 mortals'),
            dice: [{ value: r, ok: r >= 2, crit: r === 6 }],
          },
        ],
        headline: text,
        success: mortals > 0,
        damage: res.damage,
        modelsKilled: res.killed,
      };
    }
  }
}
