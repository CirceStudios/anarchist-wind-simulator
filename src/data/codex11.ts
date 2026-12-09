// Códice de 11ª edición (faction packs v1.2, 2026) de las dos facciones del simulador, resumido desde Wahapedia
// (wahapedia.ru/wh40k11ed) y Warhammer Community. Las reglas están parafraseadas en español: los nombres van en
// inglés como en el juego. Sirve para tres cosas: el visor «Códice 11ª» de la app, el PDF y el motor de las
// partidas nuevas (cfg.codex11): perfiles actualizados, Combat Doctrines y los destacamentos que elige el Cogitador.
import type { UnitStats, WeaponProfile } from '../types/warhammer';
import { L } from '../i18n';

export const CODEX_SOURCES = [
  { label: 'Wahapedia · Space Marines (11ª)', url: 'https://wahapedia.ru/wh40k11ed/factions/space-marines/' },
  { label: 'Wahapedia · Chaos Space Marines (11ª)', url: 'https://wahapedia.ru/wh40k11ed/factions/chaos-space-marines/' },
  { label: L('Warhammer Community · faction packs de Space Marines (8-jun-2026)', 'Warhammer Community · Space Marines faction packs (8 Jun 2026)'), url: 'https://www.warhammer-community.com/en-gb/articles/2ekfivpk/new40k-download-new-space-marine-faction-packs-today/' },
  { label: L('Warhammer Community · faction packs del Caos (10-jun-2026)', 'Warhammer Community · Chaos faction packs (10 Jun 2026)'), url: 'https://www.warhammer-community.com/en-gb/articles/2wzoc1fz/new40k-download-new-chaos-faction-packs-today/' },
];

// ───────────── documentación (visor y PDF) ─────────────

/** [arma, alcance, A, HP/HA, F, FP, D, habilidades] */
export type WRow = [string, string, string, string, string, string, string, string];

export interface DatasheetDoc {
  id: string; // id de la unidad en el simulador
  name: string;
  points: string;
  profile: { M: string; T: number; Sv: string; W: number; Ld: string; OC: number; inv?: string };
  ranged: WRow[];
  melee: WRow[];
  abilities: [string, string][];
  wargear?: string;
  keywords: string;
  changed?: string; // qué cambia respecto a lo que usaba el simulador
}

export interface DetachmentDoc {
  id: string;
  name: string;
  dp: number;
  disposition: string;
  restriction?: string;
  rule: [string, string];
  enhancements: [string, string, string][]; // nombre, coste, efecto
  stratagems: [string, string, string, string][]; // nombre, PM, cuándo, efecto
  engine?: string; // lo que aplica el simulador cuando el Cogitador lo elige
}

export interface FactionDoc {
  key: 'sm' | 'csm';
  name: string;
  armyRules: [string, string][];
  datasheets: DatasheetDoc[];
  detachments: DetachmentDoc[];
  otherDetachments: string; // el resto del catálogo, solo con nombre, disposición y DP
}

const AOC: [string, string, string, string] = ['Armour of Contempt', '1', L('Disparo o Combate del rival', 'Enemy Shooting or Fight phase'), L('Los ataques contra tu unidad empeoran su FP en 1 hasta que la unidad atacante termine.', 'Attacks against your unit worsen their AP by 1 until the attacking unit has finished.')];

export const SM_DOC: FactionDoc = {
  key: 'sm',
  name: 'Space Marines (Adeptus Astartes) · Ultramarines',
  armyRules: [
    ['Combat Doctrines', L('Al empezar tu Fase de Mando puedes elegir una doctrina, activa para tus unidades ADEPTUS ASTARTES hasta tu siguiente Fase de Mando. Cada doctrina solo se puede elegir UNA vez por batalla (salvo que un destacamento diga otra cosa) y una unidad solo tiene una activa a la vez.', 'At the start of your Command phase you can pick a doctrine, active for your ADEPTUS ASTARTES units until your next Command phase. Each doctrine can only be picked ONCE per battle (unless a detachment says otherwise) and a unit only has one active at a time.')],
    ['· Assault Doctrine', L('Avanzar no impide declarar una carga ese turno.', 'Advancing does not stop the unit declaring a charge that turn.')],
    ['· Devastator Doctrine', L('Los ataques a distancia de la unidad tienen [ASSAULT] (puede avanzar y disparar).', 'The unit\'s ranged weapons have [ASSAULT] (it can advance and shoot).')],
    ['· Tactical Doctrine', L('Retroceder (Fall Back) no impide disparar ni declarar una carga ese turno.', 'Falling Back does not stop the unit shooting or declaring a charge that turn.')],
    ['Transhuman Strategist', L('Al empezar cada ronda, si tu Señor de la Guerra tiene esta habilidad, ganas 1 PM.', 'At the start of each battle round, if your Warlord has this ability, you gain 1 CP.')],
    ['Chapters', L('La segunda palabra clave de facción de una unidad ADEPTUS ASTARTES es su Capítulo: no puedes mezclar unidades de Capítulos distintos.', 'An ADEPTUS ASTARTES unit\'s second faction keyword is its Chapter: you cannot mix units from different Chapters.')],
    ['Shock / Assault Disembark', L('Desembarco a 3". Shock: la unidad no puede cargar ese turno. Assault: el transporte no puede haber avanzado ni retrocedido en esa fase.', 'Disembark within 3". Shock: the unit cannot charge that turn. Assault: the transport cannot have Advanced or Fallen Back that phase.')],
    ['Nota', L('En 11ª, Oath of Moment ya no figura como regla de ejército de los Space Marines en la página de facción de Wahapedia: la sustituye Combat Doctrines. El simulador conserva Oath of Moment solo en las partidas antiguas guardadas.', 'In 11th edition, Oath of Moment is no longer listed as the Space Marines army rule on Wahapedia\'s faction page: Combat Doctrines replaces it. The simulator keeps Oath of Moment only in old saved games.')],
  ],
  datasheets: [
    {
      id: 'en_sm_intercessors',
      name: 'Intercessor Squad',
      points: L('5 miniaturas: 85 · 10 miniaturas: 170', '5 models: 85 · 10 models: 170'),
      profile: { M: '6"', T: 5, Sv: '3+', W: 2, Ld: '6+', OC: 2 },
      ranged: [
        ['Bolt pistol', '12"', '1', '3+', '5', '-1', '1', 'Close-quarters'],
        ['Bolt rifle (focused fire)', '24"', '1', '3+', '6', '-1', '2', 'Rapid Fire 1, Heavy'],
        ['Bolt rifle (saturation)', '24"', '2', '3+', '5', '-1', '1', 'Assault, Rapid Fire 1'],
        ['Grenade launcher (frag)', '24"', '4', '3+', '4', '-1', '1', 'Blast 1'],
        ['Grenade launcher (krak)', '24"', '1', '3+', '10', '-2', '3', 'Rapid Fire 1'],
        ['Hand flamer', '9"', '3', '—', '4', '0', '1', 'Close-quarters, Torrent'],
        ['Plasma pistol (standard)', '12"', '1', '3+', '7', '-2', '1', 'Close-quarters'],
        ['Plasma pistol (supercharge)', '12"', '1', '3+', '8', '-3', '2', 'Close-quarters, Hazardous'],
      ],
      melee: [
        ['Chainsword', 'CaC', '5', '3+', '5', '-1', '1', '—'],
        ['Knives and fists', 'CaC', '3', '3+', '5', '0', '1', '—'],
        ['Power fist', 'CaC', '3', '3+', '8', '-2', '2', '—'],
        ['Power weapon', 'CaC', '4', '3+', '5', '-2', '1', '—'],
        ['Thunder hammer', 'CaC', '3', '4+', '8', '-2', '3', 'Devastating Wounds'],
      ],
      abilities: [
        ['Bolter Discipline', L('En tu Fase de Disparo, +1 al impactar si la unidad o su blanco está al alcance de un objetivo.', 'In your Shooting phase, +1 to hit if the unit or its target is within range of an objective.')],
        ['Tactical Mainstay', L('Estar trabada o en Battle-shock no le impide empezar una acción, y empezarla no le impide disparar.', 'Being Engaged or Battle-shocked does not stop it starting an action, and starting one does not stop it shooting.')],
      ],
      wargear: 'Sargento: Knives and fists → chainsword, power fist, power weapon o thunder hammer; bolt rifle → chainsword, hand flamer, plasma pistol o power weapon. Por cada 5 miniaturas, una puede llevar grenade launcher.',
      keywords: 'INFANTRY, BATTLELINE, EXPLOSIVES, IMPERIUM, TACTICUS · ADEPTUS ASTARTES',
      changed: L('El simulador usaba un «rifle básico» F4: ahora bolt rifle (saturation) F5 FP-1, cuerpo a cuerpo F5 y Bolter Discipline.', 'The simulator used a S4 «basic rifle»: now bolt rifle (saturation) S5 AP-1, melee S5 and Bolter Discipline.'),
    },
    {
      id: 'en_sm_intercessors (líder)',
      name: L('Captain (con Relic Shield)', 'Captain (with Relic Shield)'),
      points: '90',
      profile: { M: '6"', T: 5, Sv: '3+', W: 5, Ld: '6+', OC: 1, inv: '4+' },
      ranged: [
        ['Heavy bolt pistol', '18"', '1', '2+', '5', '-1', '1', 'Close-quarters'],
        ['Master-crafted bolter', '24"', '2', '2+', '5', '-1', '2', 'Rapid Fire 1, Assault'],
        ['Neo-volkite pistol', '12"', '1', '2+', '5', '0', '2', 'Close-quarters, Devastating Wounds'],
        ['Plasma pistol (standard / supercharge)', '12"', '1', '2+', '7 / 8', '-2 / -3', '1 / 2', 'Close-quarters (supercharge: Hazardous)'],
      ],
      melee: [
        ['Master-crafted power weapon', 'CaC', '6', '2+', '6', '-2', '2', '—'],
        ['Power fist', 'CaC', '5', '2+', '8', '-2', '2', '—'],
      ],
      abilities: [
        ['Leader', L('Puede liderar Intercessor Squad, Assault Intercessors, Bladeguard, Hellblasters, Sternguard y otras.', 'Can lead Intercessor Squad, Assault Intercessors, Bladeguard, Hellblasters, Sternguard and others.')],
        ['Strategic Acumen', L('En tu Fase de Mando elige una combat doctrine activa para su unidad hasta tu siguiente Fase de Mando.', 'In your Command phase pick a combat doctrine active for its unit until your next Command phase.')],
        ['Finest Hour (1/batalla)', L('Al elegirlo para combatir: sus ataques cuerpo a cuerpo ganan +3 A y [DEVASTATING WOUNDS] hasta el final del combate.', 'When selected to fight: its melee attacks gain +3 A and [DEVASTATING WOUNDS] until the end of the fight.')],
        ['Relic Shield', L('Sustituye al master-crafted bolter: +1 W (6 heridas).', 'Replaces the master-crafted bolter: +1 W (6 wounds).')],
      ],
      keywords: 'INFANTRY, CHARACTER, EXPLOSIVES, IMPERIUM, TACTICUS · ADEPTUS ASTARTES',
      changed: 'Antes Sv 2+ y «Rites of Battle». En 11ª: Sv 3+ con 4++, 6 heridas con el escudo y heavy bolt pistol a 18".',
    },
    {
      id: 'en_sm_terminators',
      name: 'Terminator Squad',
      points: L('5: 190 · 10: 380 (3ª unidad o más: 230 / 420) · cyclone +10', '5: 190 · 10: 380 (3rd unit or more: 230 / 420) · cyclone +10'),
      profile: { M: '5"', T: 6, Sv: '2+', W: 3, Ld: '6+', OC: 1, inv: '4+' },
      ranged: [
        ['Assault cannon', '24"', '6', '3+', '6', '-2', '1', 'Sustained Hits 1'],
        ['Cyclone missile launcher (frag)', '36"', '8', '3+', '4', '-1', '1', 'Blast 2'],
        ['Cyclone missile launcher (krak)', '36"', '2', '3+', '10', '-2', 'D3+3', '—'],
        ['Heavy flamer', '12"', '3', '—', '5', '-1', '1', 'Torrent, Blast 2'],
        ['Storm bolter', '24"', '2', '3+', '5', '-1', '1', 'Rapid Fire 2'],
      ],
      melee: [
        ['Chainfist (standard)', 'CaC', '2', '4+', '8', '-2', '2', '—'],
        ['Chainfist (hunter)', 'CaC', '3', '3+', '12', '-2', '3', 'Hunter: Monster/Vehicle'],
        ['Power fist', 'CaC', '3', '3+', '8', '-2', '2', '—'],
        ['Power weapon', 'CaC', '5', '3+', '5', '-2', '1', '—'],
      ],
      abilities: [
        ['Deep Strike', L('Puede empezar en la reserva y llegar teleportándose.', 'Can start in Reserves and arrive by teleporting.')],
        ['Teleport Homer (1/batalla)', L('Coloca un marcador al empezar; Rapid Ingress sobre esta unidad cuesta 1 PM menos y llega a 3" del marcador (y a más de 8" del enemigo).', 'Place a marker at the start; Rapid Ingress on this unit costs 1 CP less and arrives within 3" of the marker (and more than 8" from the enemy).')],
        ['Fury of the First', L('Sus ataques contra unidades a 9" o menos tienen +1 FP.', 'Its attacks against units within 9" have +1 AP.')],
      ],
      wargear: L('Sargento: power fist → chainfist o power weapon. Cualquiera: power fist → chainfist. Por cada 5: un storm bolter → assault cannon, heavy flamer o cyclone (con storm bolter).', 'Sergeant: power fist → chainfist or power weapon. Anyone: power fist → chainfist. Per 5: one storm bolter → assault cannon, heavy flamer or cyclone (with storm bolter).'),
      keywords: 'INFANTRY, IMPERIUM, TERMINATOR, DEATHWING · ADEPTUS ASTARTES',
      changed: 'T5 → T6; storm bolter F4 FP0 Rapid Fire 1 → F5 FP-1 Rapid Fire 2; nueva Fury of the First.',
    },
    {
      id: 'en_sm_eradicators',
      name: 'Eradicator Squad',
      points: L('3: 90 · 6: 180 (3ª unidad o más: 100 / 190)', '3: 90 · 6: 180 (3rd unit or more: 100 / 190)'),
      profile: { M: '5"', T: 6, Sv: '3+', W: 3, Ld: '6+', OC: 1 },
      ranged: [
        ['Bolt pistol', '12"', '1', '3+', '4', '0', '1', 'Pistol'],
        ['Melta rifle', '18"', '1', '3+', '9', '-4', 'D6', 'Heavy, Melta 2'],
        ['Multi-melta', '18"', '2', '4+', '9', '-4', 'D6', 'Heavy, Melta 2'],
      ],
      melee: [['Close combat weapon', 'CaC', '3', '3+', '4', '0', '1', '—']],
      abilities: [['Total Obliteration', L('Sus ataques a distancia contra MONSTER o VEHICLE pueden repetir la tirada para impactar, para herir y de daño.', 'Its ranged attacks against MONSTER or VEHICLE units can re-roll the Hit roll, the Wound roll and the Damage roll.')]],
      wargear: L('Por cada 3 miniaturas, un melta rifle → multi-melta.', 'Per 3 models, one melta rifle → multi-melta.'),
      keywords: 'INFANTRY, GRENADES, IMPERIUM, GRAVIS, ERADICATOR SQUAD · ADEPTUS ASTARTES',
      changed: L('Melta rifle A2 → A1 y gana Heavy; nueva Total Obliteration.', 'Melta rifle A2 → A1 and gains Heavy; new Total Obliteration.'),
    },
    {
      id: 'en_sm_vanguard',
      name: 'Vanguard Veteran Squad with Jump Packs',
      points: L('5: 110 · 10: 220 (3ª unidad o más: 130 / 240)', '5: 110 · 10: 220 (3rd unit or more: 130 / 240)'),
      profile: { M: '12"', T: 5, Sv: '3+', W: 2, Ld: '6+', OC: 1, inv: L('5+ solo con Combat Shield', '5+ only with Combat Shield') },
      ranged: [
        ['Heavy bolt pistol', '18"', '1', '3+', '5', '-1', '1', 'Close-quarters'],
        ['Plasma pistol (standard / supercharge)', '12"', '1', '3+', '7 / 8', '-2 / -3', '1 / 2', 'Close-quarters (supercharge: Hazardous)'],
      ],
      melee: [
        ['Master-crafted power weapon', 'CaC', '3', '3+', '5', '-2', '2', '—'],
        ['Power fist', 'CaC', '3', '3+', '8', '-2', '2', '—'],
        ['Relic blade', 'CaC', '3', '3+', '6', '-2', '2', L('Cleave 1; Lethal Hits (salvo contra MONSTER/VEHICLE)', 'Cleave 1; Lethal Hits (except against MONSTER/VEHICLE)')],
        ['Thunder hammer', 'CaC', '3', '4+', '8', '-2', '3', 'Devastating Wounds'],
      ],
      abilities: [
        ['Deep Strike', L('Puede llegar desde la reserva.', 'Can arrive from Reserves.')],
        ['Vanguard Assault', L('Si ha cargado este turno, sus ataques cuerpo a cuerpo tienen +1 A.', 'If it charged this turn, its melee attacks have +1 A.')],
        ['Combat Shield', L('La miniatura tiene salvación invulnerable 5+.', 'The model has a 5+ invulnerable save.')],
      ],
      wargear: L('Sargento: relic blade (por defecto) → power fist o thunder hammer; heavy bolt pistol → plasma pistol. Cualquiera: heavy bolt pistol → combat shield. Por cada 5, hasta 2 plasma pistols.', 'Sergeant: relic blade (default) → power fist or thunder hammer; heavy bolt pistol → plasma pistol. Anyone: heavy bolt pistol → combat shield. Per 5, up to 2 plasma pistols.'),
      keywords: 'INFANTRY, EXPLOSIVES, FLY, IMPERIUM, JUMP PACK, TACTICUS · ADEPTUS ASTARTES',
      changed: L('T4 4++ → T5 sin invulnerable (equipo por defecto); armas reales y Vanguard Assault.', 'T4 4++ → T5 with no invulnerable (default wargear); real weapons and Vanguard Assault.'),
    },
    {
      id: 'en_sm_lancer',
      name: 'Gladiator Lancer',
      points: L('160 (3ª unidad o más: 180)', '160 (3rd unit or more: 180)'),
      profile: { M: '10"', T: 10, Sv: '3+', W: 12, Ld: '6+', OC: 3 },
      ranged: [
        ['Defensive array', '24"', '6', '3+', '5', '-1', '1', 'Rapid Fire 6'],
        ['Laser destroyer', '72"', '2', '3+', '14', '-3', 'D6+3', 'Heavy'],
      ],
      melee: [['Armoured hull', 'CaC', '3', '4+', '6', '0', '1', '—']],
      abilities: [
        ['Damaged 4 · Deadly Demise D3', L('Reglas básicas de vehículo.', 'Basic vehicle rules.')],
        ['Aquilon Optics', L('Contra MONSTER o VEHICLE puede repetir una tirada para impactar, una para herir y una de daño.', 'Against MONSTER or VEHICLE units it can re-roll one Hit roll, one Wound roll and one Damage roll.')],
      ],
      keywords: 'VEHICLE, FRAME, IMPERIUM, SMOKE · ADEPTUS ASTARTES',
      changed: L('Laser destroyer FP-4 → FP-3; gana el defensive array.', 'Laser destroyer AP-4 → AP-3; gains the defensive array.'),
    },
  ],
  detachments: [
    {
      id: 'gladius',
      name: 'Gladius Task Force',
      dp: 3,
      disposition: 'Priority Assets · Take and Hold',
      rule: ['Codex Discipline', L('Puedes elegir una combat doctrine una vez más por batalla.', 'You can pick a combat doctrine one more time per battle.')],
      enhancements: [
        ['Standard of the Emperor Ascendant', '25 (Ancient)', L('+1 OC y Ld, FNP 5+; 1/batalla +1 A en combate.', '+1 OC and Ld, FNP 5+; once per battle +1 A in melee.')],
        ['Laurels of Triumph', '20', L('Cuerpo a cuerpo +1 F y FP (+2 con Assault Doctrine).', 'Melee +1 S and AP (+2 with Assault Doctrine).')],
        ['Adept of the Codex', '20 (Captain)', L('La Tactical Doctrine está activa además de la otra.', 'Tactical Doctrine is active as well as the other one.')],
        ['Artificer Armour', '15', L('Sv 2+ y FNP 5+.', 'Sv 2+ and FNP 5+.')],
      ],
      stratagems: [
        AOC,
        ['A Worthy Death', '1', 'Combate', L('Si muere una miniatura antes de que su unidad combata, con 4+ sigue hasta que combata.', 'If a model dies before its unit fights, on a 4+ it keeps going until it has fought.')],
        ['Might of Angels', '1', 'Combate', L('Sus armas cuerpo a cuerpo ganan [LANCE].', 'Its melee weapons gain [LANCE].')],
        ['Adaptive Strategy', '1', 'Mando', L('Una unidad recibe una combat doctrine.', 'One unit gains a combat doctrine.')],
        ['Storm of Devastation', '1', 'Disparo', L('Sus armas a distancia ganan [IGNORES COVER].', 'Its ranged weapons gain [IGNORES COVER].')],
        ['Responsive Tactics', '1', L('Movimiento rival', 'Enemy Movement phase'), L('Si un enemigo acaba a 8", una INFANTRY/MOUNTED mueve hasta D6".', 'If an enemy ends within 8", one INFANTRY/MOUNTED unit moves up to D6".')],
      ],
      engine: L('Doctrinas: una de ellas se puede repetir. (No cabe en Incursión: 3 DP.)', 'Doctrines: one of them can be repeated. (Does not fit in Incursion: 3 DP.)'),
    },
    {
      id: 'assault_b',
      name: 'Assault Brethren',
      dp: 1,
      disposition: 'Take and Hold',
      rule: ['Assault Mastery', L('La Assault Doctrine se puede elegir una vez más por batalla.', 'Assault Doctrine can be picked one more time per battle.')],
      enhancements: [
        ["Imperium's Sword", '20', L('Arma de combate A6 HA2+ F7 FP-3 D3.', 'Melee weapon A6 WS2+ S7 AP-3 D3.')],
        ['Furious Assault', '10 (INFANTRY)', L('Cuerpo a cuerpo con [SUSTAINED HITS 1] (salvo MONSTER/VEHICLE).', 'Melee with [SUSTAINED HITS 1] (except MONSTER/VEHICLE).')],
      ],
      stratagems: [AOC, ['Gene-Wrought Might', '1', 'Combate', L('[LANCE]; con Assault Doctrine también +1 FP.', '[LANCE]; with Assault Doctrine also +1 AP.')], ['Duty in Death', '1', 'Combate', L('Una miniatura muerta sigue con 4+ (+1 con Assault Doctrine).', 'A slain model keeps going on a 4+ (+1 with Assault Doctrine).')]],
      engine: L('Assault Doctrine dos veces: avanzan y cargan en dos turnos.', 'Assault Doctrine twice: they advance and charge on two turns.'),
    },
    {
      id: 'tactical_b',
      name: 'Tactical Brethren',
      dp: 1,
      disposition: 'Priority Assets',
      rule: ['Tactical Mastery', L('La Tactical Doctrine se puede elegir una vez más por batalla.', 'Tactical Doctrine can be picked one more time per battle.')],
      enhancements: [
        ['Laurels of Vigilance', '10', L('Fire Overwatch o Heroic Intervention sobre BATTLELINE a 12" cuestan 1 PM menos (1/ronda).', 'Fire Overwatch or Heroic Intervention on BATTLELINE within 12" cost 1 CP less (once per round).')],
        ['Tactical Insight', '15 (Captain)', L('La Tactical Doctrine está activa además de la otra.', 'Tactical Doctrine is active as well as the other one.')],
      ],
      stratagems: [AOC, ['Domination Fire', '1', L('Tras disparar', 'After shooting'), L('Un enemigo impactado queda suprimido (-1 al impactar) hasta tu siguiente turno.', 'An enemy hit is suppressed (-1 to hit) until your next turn.')], ['Masterful Tactics', '1', L('Movimiento rival', 'Enemy Movement phase'), L('Mueve D6" (6" con Tactical Doctrine) si un enemigo acaba a 8".', 'Moves D6" (6" with Tactical Doctrine) if an enemy ends within 8".')]],
      engine: L('Tactical Doctrine dos veces: se retiran del combate y aun así disparan y cargan.', 'Tactical Doctrine twice: they fall back from combat and still shoot and charge.'),
    },
    {
      id: 'devastator_b',
      name: 'Devastator Brethren',
      dp: 1,
      disposition: 'Purge the Foe',
      rule: ['Devastator Mastery', L('La Devastator Doctrine se puede elegir una vez más por batalla.', 'Devastator Doctrine can be picked one more time per battle.')],
      enhancements: [
        ['Master-forged Firearms', '15', L('Armas a distancia (no psíquicas) +1 A, F, FP y D.', 'Ranged weapons (non-Psychic) +1 A, S, AP and D.')],
        ['Honour of Vigilance', '20', L('[LETHAL HITS] a distancia; con Devastator Doctrine repite el avance.', 'Ranged [LETHAL HITS]; with Devastator Doctrine re-roll the Advance.')],
      ],
      stratagems: [AOC, ['Storm of Fire', '1', 'Disparo', L('[IGNORES COVER]; con Devastator Doctrine también +1 FP.', '[IGNORES COVER]; with Devastator Doctrine also +1 AP.')], ['Hail of Vengeance', '2', L('Disparo rival', 'Enemy Shooting phase'), L('Tras perder una miniatura, dispara solo contra la unidad que la mató.', 'After losing a model, it shoots only at the unit that killed it.')]],
      engine: L('Devastator Doctrine dos veces: avanzan y disparan en dos turnos.', 'Devastator Doctrine twice: they advance and shoot on two turns.'),
    },
    {
      id: 'terminator_sf',
      name: 'Terminator Storm Force',
      dp: 1,
      disposition: 'Priority Assets',
      rule: ['Death Blow', L('Tus unidades TERMINATOR suman +1 a las tiradas de carga.', 'Your TERMINATOR units add +1 to Charge rolls.')],
      enhancements: [
        ['Champion of the First Company', '20 (Terminator)', L('Cuerpo a cuerpo con [LETHAL HITS].', 'Melee with [LETHAL HITS].')],
        ['Corporeum Reliquary', '25 (Terminator)', L('En tu primer Movimiento puede hacer un ingress move.', 'In your first Movement phase it can make an ingress move.')],
      ],
      stratagems: [['Tactical Dreadnought Fortitude', '2', L('Disparo o Combate rival', 'Enemy Shooting or Fight phase'), L('Los ataques contra la unidad tienen -1 D.', 'Attacks against the unit have -1 D.')], ['Merciless Veterans', '1', 'Disparo', L('[LETHAL HITS] y [SUSTAINED HITS 1].', '[LETHAL HITS] and [SUSTAINED HITS 1].')], ['Gunship Extraction', '1', L('Final del Combate rival', 'End of the enemy Fight phase'), L('Un TERMINATOR no trabado vuelve a la reserva estratégica.', 'A TERMINATOR unit not in Engagement Range returns to Strategic Reserves.')]],
      engine: L('Terminators: +1 a la carga. Mejora a elegir: Champion of the First Company (Lethal Hits en cuerpo a cuerpo) o Corporeum Reliquary (los Terminators en Reserva pueden caer ya en la ronda 1). Estratagemas: Fortitude (−1 al Daño contra ellos), Merciless Veterans (Lethal y Sustained al disparar) y Gunship Extraction (al final del Combate rival, un Terminator no trabado vuelve a la Reserva para caer de nuevo).', 'Terminators: +1 to charge. Pick an enhancement: Champion of the First Company (Lethal Hits in melee) or Corporeum Reliquary (Terminators in Reserves can arrive in Round 1). Stratagems: Fortitude (−1 Damage against them), Merciless Veterans (Lethal and Sustained when shooting) and Gunship Extraction (at the end of the enemy Fight phase, a Terminator unit not in Engagement Range returns to Reserves to drop again).'),
    },
    {
      id: 'tacticus_af',
      name: 'Tacticus Attack Force',
      dp: 1,
      disposition: 'Take and Hold',
      rule: ['Wrath of the Chapter', L('Tus unidades TACTICUS pueden repetir la tirada de avance.', 'Your TACTICUS units can re-roll the Advance roll.')],
      enhancements: [['Martial Paragon', '10 (TACTICUS)', L('La unidad repite una tirada para impactar y una para herir.', 'The unit re-rolls one Hit roll and one Wound roll.')], ['Spearpoint War Leader', '15 (TACTICUS)', 'Scouts 6".']],
      stratagems: [['Relentless Assault', '1', L('Disparo o Combate', 'Shooting or Fight phase'), L('[SUSTAINED HITS 1], o [LETHAL HITS] contra MONSTER/VEHICLE.', '[SUSTAINED HITS 1], or [LETHAL HITS] against MONSTER/VEHICLE.')], ['Transhuman Swiftness', '1', 'Combate', L('Un TACTICUS en objetivo pega primero tras un enemigo.', 'A TACTICUS unit on an objective fights first after an enemy.')], ['Tactical Focus', '1', 'Combate', 'Consolida D3+3".']],
      engine: L('Intercessors, Captain y Vanguard repiten el avance si sacan poco (con Assault o Devastator Doctrine).', 'Intercessors, Captain and Vanguard re-roll a low Advance (with Assault or Devastator Doctrine).'),
    },
    {
      id: 'tacticus_ff',
      name: 'Tacticus Firestorm Force',
      dp: 1,
      disposition: 'Priority Assets',
      rule: ['Codex Fire-patterns', L('Las armas Rapid Fire de tus TACTICUS ganan el bonus de Rapid Fire a todo su alcance, no solo a la mitad.', 'Your TACTICUS units\' Rapid Fire weapons get the Rapid Fire bonus at full range, not only at half range.')],
      enhancements: [['Cyber-familiar', '15 (TACTICUS)', L('Tras desplegar, hasta 3 INFANTRY pasan a la reserva estratégica.', 'After deployment, up to 3 INFANTRY units go into Strategic Reserves.')], ['Tempered in Battle', '10', L('Aura 6": repiten los chequeos de liderazgo.', '6" aura: they re-roll Leadership tests.')]],
      stratagems: [['For the Emperor!', '1', 'Mando', L('TACTICUS en objetivo: +1 OC.', 'TACTICUS on an objective: +1 OC.')], ['Relentless Assault', '1', L('Disparo o Combate', 'Shooting or Fight phase'), L('Como arriba.', 'As above.')], ['Point-Blank Brutality', '1', 'Disparo', L('Trabada: armas (no Blast) con [CLOSE-QUARTERS] e [IGNORES COVER].', 'Engaged: weapons (not Blast) get [CLOSE-QUARTERS] and [IGNORES COVER].')]],
      engine: L('Bolt rifles de los Intercessors y bólter del Captain: Rapid Fire a 24".', 'Intercessors\' bolt rifles and the Captain\'s bolter: Rapid Fire at 24".'),
    },
    {
      id: 'gravis_lb',
      name: 'Gravis Linebreaker Force',
      dp: 1,
      disposition: 'Take and Hold',
      rule: ['Walking Fortress', L('Si una unidad GRAVIS hizo un movimiento normal, sus armas a distancia pierden [HEAVY] y tienen +1 al impactar.', 'If a GRAVIS unit made a Normal move, its ranged weapons lose [HEAVY] and have +1 to hit.')],
      enhancements: [['Indefatigable Fortitude', '20 (GRAVIS)', L('Ataques con F mayor que su R: -1 al herir.', 'Attacks with S greater than its T: -1 to wound.')], ['Relentless Advance', '20 (GRAVIS)', 'Scouts 5".']],
      stratagems: [['Annihilating Force', '1', L('Disparo o Combate', 'Shooting or Fight phase'), '[LETHAL HITS].'], ['Purgation Push', '1', L('Tras disparar', 'After shooting'), L('Mueve 5" hasta un objetivo; no carga.', 'Moves 5" towards an objective; cannot charge.')], ['Armoured Impact', '1', L('Tras cargar', 'After charging'), L('D6 por miniatura: con 3+, 1 herida mortal.', 'D6 per model: on a 3+, 1 mortal wound.')]],
      engine: L('Eradicators: si han movido, +1 al impactar igual que si se hubieran quedado quietos.', 'Eradicators: if they moved, +1 to hit just as if they had Remained Stationary.'),
    },
    {
      id: 'gravis_sf',
      name: 'Gravis Siege Force',
      dp: 1,
      disposition: 'Take and Hold',
      rule: ['Indomitable Defence', L('Mientras una unidad GRAVIS está al alcance de un objetivo, los ataques contra ella con F mayor que su R tienen -1 al herir.', 'While a GRAVIS unit is within range of an objective, attacks against it with S greater than its T have -1 to wound.')],
      enhancements: [['Immovable Conquerors', '15', '+1 OC.'], ['Narthecis Gauntlet', '20 (Apothecary Biologis)', L('Cura D3+1 heridas en tu Mando.', 'Heals D3+1 wounds in your Command phase.')]],
      stratagems: [['Annihilating Force', '1', L('Disparo o Combate', 'Shooting or Fight phase'), '[LETHAL HITS].'], ['Stand Unyielding', '1', L('Final de tu Movimiento', 'End of your Movement phase'), L('Un objetivo controlado queda asegurado.', 'A controlled objective becomes secured.')], ['Suppression Volleys', '1', L('Tras disparar', 'After shooting'), L('Un enemigo impactado chequea Battle-shock con -1.', 'An enemy hit takes Battle-shock at -1.')]],
      engine: L('Eradicators sobre un objetivo: -1 al herirles con F mayor que R 6.', 'Eradicators on an objective: -1 to wound them with S greater than T 6.'),
    },
    {
      id: 'ironstorm',
      name: 'Ironstorm Spearhead',
      dp: 1,
      disposition: 'Purge the Foe',
      rule: ['Ironstorm Auto-targeters', L('Tus VEHICLE ADEPTUS ASTARTES (no WALKER) pueden repetir una tirada para impactar y una para herir en sus ataques a distancia.', 'Your ADEPTUS ASTARTES VEHICLES (not WALKER) can re-roll one Hit roll and one Wound roll on their ranged attacks.')],
      enhancements: [['Redoubtable Machine Spirit', '25 (VEHICLE)', L('Invulnerable 5+ y cura 1 herida al final de tu Mando.', '5+ invulnerable and heals 1 wound at the end of your Command phase.')], ['Gunnery Honours', '15', L('Armas a distancia con [HEAVY].', 'Ranged weapons with [HEAVY].')]],
      stratagems: [['Layered Ceramite', '1', 'Cualquiera', L('FNP 5+ contra heridas mortales.', 'FNP 5+ against mortal wounds.')], ['Might of the Machine Spirit', '1', 'Mando', L('Ignora modificadores a M, HP, impactar y herir.', 'Ignores modifiers to M, BS, hit and wound.')], ['Headhunter Doctrine', '1', 'Disparo', L('[LETHAL HITS] contra MONSTER/VEHICLE.', '[LETHAL HITS] against MONSTER/VEHICLE.')]],
      engine: L('Gladiator Lancer: repite un impacto y una herida fallados por disparo.', 'Gladiator Lancer: re-roll one failed Hit and one failed Wound per shooting attack.'),
    },
    {
      id: 'stormlance',
      name: 'Stormlance Task Force',
      dp: 1,
      disposition: 'Reconnaissance',
      rule: ['Lightning-fast Strike', L('Tus MOUNTED y SPEEDER ADEPTUS ASTARTES tienen +2" de movimiento.', 'Your ADEPTUS ASTARTES MOUNTED and SPEEDER units have +2" Move.')],
      enhancements: [['Supercharged Engines', '10 (MOUNTED)', L('Repite el avance.', 'Re-roll the Advance.')], ['Auspex Triangulation Shrines', '10 (SPEEDER)', L('Marca un enemigo visible a 12": +3" de detección contra él.', 'Mark a visible enemy within 12": +3" detection against it.')]],
      stratagems: [['Wind-swift Evasion', '1', L('Final del Combate', 'End of the Fight phase'), L('Una MOUNTED que combatió mueve o retrocede.', 'A MOUNTED unit that fought moves or falls back.')], ['Sudden Onslaught', '1', 'Movimiento', L('Su avance cuenta como un 6.', 'Its Advance counts as a 6.')], ['Hurtling Targets', '1', L('Disparo rival', 'Enemy Shooting phase'), L('-1 al impactarle.', '-1 to hit it.')]],
      engine: L('Sin efecto con este ejército (no tiene MOUNTED ni SPEEDER).', 'No effect with this army (it has no MOUNTED or SPEEDER units).'),
    },
  ],
  otherDetachments:
    L('Resto del catálogo de Warhammer Community (8-jun-2026): Fulguris Task Force (Disruption, 1 DP) · Librarius Conclave (Reconnaissance, 1) · Subversion Assets (Reconnaissance, 1) · 1st Company Task Force (Priority Assets, 2) · Anvil Siege Force (Take and Hold, 2) · Armoured Speartip (Take and Hold, 3) · Bastion Task Force (Take and Hold, 2) · Blade of Ultramar (Priority Assets, 3: exige a Marneus Calgar) · Ceramite Sentinels (Imperial Fists, 3) · Emperor\'s Shield (Priority Assets, 2) · Firestorm Assault Force (Purge the Foe, 2) · Forgefather\'s Seekers (Purge the Foe, 2) · Hammer of Avernii (Priority Assets, 2) · Headhunter Task Force (Priority Assets, 2) · Ironclad Champions · Gauntlet Task Force · Phobos Shadow/Shock Force · Tacticus Attack/Firestorm · Medusa\'s Wrath (Iron Hands) · Orbital Assault Force (Take and Hold, 2) · Reclamation Force (Take and Hold, 2) · Shadowmark Talon (Raven Guard, 2) · Spearpoint Task Force (Disruption, 2) · Vanguard Spearhead (Reconnaissance, 2).', 'Rest of the Warhammer Community catalogue (8 Jun 2026): Fulguris Task Force (Disruption, 1 DP) · Librarius Conclave (Reconnaissance, 1) · Subversion Assets (Reconnaissance, 1) · 1st Company Task Force (Priority Assets, 2) · Anvil Siege Force (Take and Hold, 2) · Armoured Speartip (Take and Hold, 3) · Bastion Task Force (Take and Hold, 2) · Blade of Ultramar (Priority Assets, 3: requires Marneus Calgar) · Ceramite Sentinels (Imperial Fists, 3) · Emperor\'s Shield (Priority Assets, 2) · Firestorm Assault Force (Purge the Foe, 2) · Forgefather\'s Seekers (Purge the Foe, 2) · Hammer of Avernii (Priority Assets, 2) · Headhunter Task Force (Priority Assets, 2) · Ironclad Champions · Gauntlet Task Force · Phobos Shadow/Shock Force · Tacticus Attack/Firestorm · Medusa\'s Wrath (Iron Hands) · Orbital Assault Force (Take and Hold, 2) · Reclamation Force (Take and Hold, 2) · Shadowmark Talon (Raven Guard, 2) · Spearpoint Task Force (Disruption, 2) · Vanguard Spearhead (Reconnaissance, 2).'),
};

export const CSM_DOC: FactionDoc = {
  key: 'csm',
  name: 'Chaos Space Marines (Heretic Astartes) · The Anarchist Wind',
  armyRules: [
    ['Dark Pacts', L('Cada vez que eliges la unidad para disparar o combatir puede hacer un Pacto Oscuro: PRIMERO hace un chequeo de Liderazgo y, si lo falla, sufre D3 heridas mortales; DESPUÉS sus armas ganan [LETHAL HITS] o [SUSTAINED HITS 1] hasta el final de la fase. Una unidad no puede ser elegida para disparar sin blancos válidos solo para pactar; sí puede pactar al hacer Fire Overwatch.', 'Each time you select the unit to shoot or fight it can make a Dark Pact: FIRST it takes a Leadership test and, if failed, suffers D3 mortal wounds; THEN its weapons gain [LETHAL HITS] or [SUSTAINED HITS 1] until the end of the phase. A unit cannot be selected to shoot without valid targets just to make a pact; it can make a pact when firing Overwatch.')],
    ['Cult of the Dark Gods', L('Puedes incluir Khorne Berzerkers, Rubric Marines, Plague Marines o Noise Marines como HERETIC ASTARTES (tope: 250 pts en Incursión, 500 en Strike Force, 750 en Onslaught).', 'You can include Khorne Berzerkers, Rubric Marines, Plague Marines or Noise Marines as HERETIC ASTARTES (cap: 250 pts in Incursion, 500 in Strike Force, 750 in Onslaught).')],
    [L('Cambio clave de 11ª', 'Key 11th edition change'), L('El chequeo del pacto va ANTES de atacar: las heridas mortales pueden matar miniaturas que ya no dispararán. El simulador lo aplica así en las partidas nuevas.', 'The pact test comes BEFORE attacking: the mortal wounds can kill models that then won\'t shoot. The simulator applies it this way in new games.')],
  ],
  datasheets: [
    {
      id: 'legionaries',
      name: 'Legionaries',
      points: '5: 95 · 10: 180',
      profile: { M: '6"', T: 5, Sv: '3+', W: 2, Ld: '6+', OC: 2 },
      ranged: [
        ['Bolt pistol', '12"', '1', '3+', '5', '-1', '1', 'Pistol'],
        ['Boltgun', '24"', '2', '3+', '5', '-1', '1', '—'],
        ['Plasma pistol (standard / supercharge)', '12"', '1', '3+', '7 / 8', '-2 / -3', '1 / 2', 'Pistol (supercharge: Hazardous)'],
        ['Heavy bolter · lascannon · missile launcher · reaper chaincannon…', '—', '—', '4+', '—', '—', '—', L('Armas especiales: 1 por cada 5', 'Special weapons: 1 per 5')],
      ],
      melee: [
        ['Accursed weapon', 'CaC', '4', '3+', '5', '-2', '1', '—'],
        ['Astartes chainsword', 'CaC', '4', '3+', '5', '-1', '1', '—'],
        ['Close combat weapon', 'CaC', '3', '3+', '5', '0', '1', '—'],
        ['Heavy melee weapon', 'CaC', '3', '3+', '8', '-2', '2', '—'],
      ],
      abilities: [
        ['Veterans of the Long War', L('En cuerpo a cuerpo repite los 1 al herir; si el enemigo está al alcance de un objetivo, repite cualquier herida.', 'In melee it re-rolls Wound rolls of 1; if the enemy is within range of an objective, it re-rolls any Wound roll.')],
        ['Chaos Icon', L('Repite el chequeo de Liderazgo del Pacto Oscuro.', 'Re-roll the Dark Pact Leadership test.')],
      ],
      keywords: 'INFANTRY, BATTLELINE, CHAOS, GRENADES, LEGIONARIES · HERETIC ASTARTES',
      changed: 'T4 → T5; bolt pistol F4 FP0 → F5 FP-1; chainsword F4 → F5; 90 → 95 pts.',
    },
    {
      id: 'master_of_executions',
      name: 'Master of Executions',
      points: '75',
      profile: { M: '6"', T: 5, Sv: '3+', W: 4, Ld: '6+', OC: 1 },
      ranged: [['Bolt pistol', '12"', '1', '3+', '5', '-1', '1', '—']],
      melee: [['Axe of dismemberment', 'CaC', '5', '2+', '7', '-2', '2', 'Devastating Wounds, Precision']],
      abilities: [
        ['Warp-sighted Butcher', L('Liderando: su unidad repite impactos cuerpo a cuerpo contra unidades por debajo de su fuerza inicial; si están por debajo de la mitad, también las heridas.', 'Leading: its unit re-rolls melee Hit rolls against units below Starting Strength; if they are Below Half-strength, Wound rolls too.')],
        ['Trophy Taker', L('Cada PERSONAJE enemigo que destruye te da 1 PM.', 'Each enemy CHARACTER it destroys gives you 1 CP.')],
        ['Support', L('En 11ª pasa de Leader a Support (Chosen, Legionaries, Nemesis Claw, Red Corsairs Raiders).', 'In 11th edition it moves from Leader to Support (Chosen, Legionaries, Nemesis Claw, Red Corsairs Raiders).')],
      ],
      keywords: 'INFANTRY, CHARACTER, GRENADES, CHAOS · HERETIC ASTARTES',
      changed: 'T4 → T5; bolt pistol F5 FP-1; 80 → 75 pts.',
    },
    {
      id: 'master_of_possession',
      name: 'Master of Possession',
      points: '65',
      profile: { M: '8"', T: 5, Sv: '3+', W: 4, Ld: '6+', OC: 1, inv: '5+' },
      ranged: [
        ['Bolt pistol', '12"', '1', '3+', '5', '-1', '1', 'Pistol'],
        ['Rite of Possession (witchfire)', '18"', '2', '3+', '4', '-3', '2', 'Anti-psyker 2+, Pistol, Precision, Psychic'],
        ['Rite of Possession (focused)', '18"', '2', '3+', '6', '-3', '3', 'Anti-psyker 2+, Hazardous, Pistol, Precision, Psychic'],
      ],
      melee: [['Staff of possession', 'CaC', '4', '3+', '6', '-1', 'D3', 'Anti-psyker 2+, Psychic']],
      abilities: [
        [L('Daemonkin (psíquica)', 'Daemonkin (psychic)'), L('Liderando: +1 a las tiradas de avance y de carga de su unidad.', 'Leading: +1 to its unit\'s Advance and Charge rolls.')],
        ['Sacrificial Dagger', L('1/fase, al disparar o combatir: su unidad sufre 1 herida mortal y sus ataques psíquicos tienen +1 al impactar y al herir.', 'Once per phase, when shooting or fighting: its unit suffers 1 mortal wound and its psychic attacks have +1 to hit and wound.')],
      ],
      keywords: 'INFANTRY, CHARACTER, PSYKER, CHAOS · HERETIC ASTARTES',
      changed: 'T4 → T5 (errata); bolt pistol F5 FP-1; 60 → 65 pts.',
    },
    {
      id: 'possessed',
      name: 'Possessed',
      points: '5: 130 · 10: 260',
      profile: { M: '9"', T: 6, Sv: '3+', W: 3, Ld: '6+', OC: 1, inv: '5+' },
      ranged: [],
      melee: [['Hideous mutations', 'CaC', '4', '3+', '6', '-1', '2', '—']],
      abilities: [
        ['Unholy Bloodshed (1/batalla)', L('Al hacer un Pacto Oscuro, sus armas ganan [DEVASTATING WOUNDS] hasta el final de la fase.', 'When it makes a Dark Pact, its weapons gain [DEVASTATING WOUNDS] until the end of the phase.')],
        ['Chaos Icon', L('Repite el chequeo del pacto.', 'Re-roll the pact test.')],
      ],
      keywords: 'INFANTRY, CHAOS, DAEMON, POSSESSED · HERETIC ASTARTES',
      changed: 'Hideous mutations F5 → F6; 120 → 130 pts.',
    },
    {
      id: 'lord_discordant',
      name: 'Lord Discordant on Helstalker',
      points: '155',
      profile: { M: '14"', T: 9, Sv: '2+', W: 10, Ld: '6+', OC: 4, inv: '4+' },
      ranged: [
        ['Baleflamer', '12"', 'D6+3', '—', '6', '-1', '2', 'Ignores Cover, Torrent'],
        ['Bolt pistol', '12"', '1', '2+', '5', '-1', '1', 'Pistol'],
        ['Helstalker autocannon', '48"', '3', '2+', '9', '-1', '3', '—'],
        ['Magma cutter', '6"', '2', '3+', '9', '-4', 'D6', 'Melta 2'],
      ],
      melee: [
        ['Bladed limbs', 'CaC', '4', '3+', '6', '-1', '2', 'Extra Attacks'],
        ['Impaler chainglaive', 'CaC', '5', '2+', '8', '-3', '3', 'Lance'],
        ['Techno-virus injector', 'CaC', '1', '3+', '3', '-3', '2', 'Anti-Vehicle 2+, Extra Attacks'],
      ],
      abilities: [
        ['Corrupt Machine Spirits', L('Al empezar tu Disparo, elige un VEHICLE visible a 12" y tira 1D6: 2-3 → D3 mortales; 4-5 → 3; 6 → D3+3.', 'At the start of your Shooting phase, pick a visible VEHICLE within 12" and roll 1D6: 2-3 → D3 mortal wounds; 4-5 → 3; 6 → D3+3.')],
        ['Spirit Thief', L('Al empezar tu Disparo, elige un VEHICLE visible: tus HERETIC ASTARTES repiten los 1 al herirle en esa fase.', 'At the start of your Shooting phase, pick a visible VEHICLE: your HERETIC ASTARTES re-roll Wound rolls of 1 against it that phase.')],
      ],
      keywords: 'MOUNTED, CHARACTER, CHAOS, DAEMON, LORD DISCORDANT · HERETIC ASTARTES',
      changed: 'Perfil igual; 160 → 155 pts.',
    },
    {
      id: 'chaos_terminators',
      name: 'Chaos Terminator Squad',
      points: '5: 185 · 10: 370',
      profile: { M: '5"', T: 6, Sv: '2+', W: 3, Ld: '6+', OC: 1, inv: '4+' },
      ranged: [
        ['Combi-bolter', '24"', '2', '3+', '5', '-1', '1', 'Rapid Fire 2'],
        ['Combi-weapon', '24"', '1', '4+', '5', '-1', '1', 'Anti-infantry 4+, Devastating Wounds, Rapid Fire 1'],
        ['Heavy flamer', '12"', 'D6', '—', '5', '-1', '1', 'Ignores Cover, Torrent'],
        ['Reaper autocannon', '36"', '4', '3+', '7', '-1', '1', 'Devastating Wounds, Sustained Hits 1'],
      ],
      melee: [
        ['Accursed weapon', 'CaC', '4', '3+', '5', '-2', '1', '—'],
        ['Chainfist', 'CaC', '3', '4+', '8', '-2', '2', 'Anti-vehicle 3+'],
        ['Paired accursed weapons', 'CaC', '5', '3+', '5', '-2', '1', 'Twin-linked'],
        ['Power fist', 'CaC', '3', '3+', '8', '-2', '2', '—'],
      ],
      abilities: [
        ['Deep Strike', L('Puede llegar desde la reserva.', 'Can arrive from Reserves.')],
        ['Despoilers', L('Al hacer un Pacto Oscuro, repite las tiradas para impactar hasta el final de la fase.', 'When it makes a Dark Pact, it re-rolls Hit rolls until the end of the phase.')],
      ],
      keywords: 'INFANTRY, CHAOS, TERMINATOR · HERETIC ASTARTES',
      changed: 'T5 → T6; combi-weapon F4 FP0 → F5 FP-1; 180 → 185 pts.',
    },
    {
      id: 'havocs',
      name: 'Havocs',
      points: L('135 (3ª unidad o más: 145)', '135 (3rd unit or more: 145)'),
      profile: { M: '5"', T: 5, Sv: '3+', W: 3, Ld: '6+', OC: 1 },
      ranged: [
        ['Havoc autocannon', '48"', '2', '3+', '9', '-1', '3', '—'],
        ['Havoc heavy bolter', '36"', '3', '3+', '5', '-1', '2', 'Sustained Hits 1'],
        ['Havoc lascannon', '48"', '1', '3+', '12', '-3', 'D6+1', '—'],
        ['Havoc missile launcher (frag / krak)', '48"', 'D6 / 1', '3+', '4 / 9', '0 / -2', '1 / D6', 'Blast (frag)'],
        ['Havoc reaper chaincannon', '24"', '8', '3+', '5', '0', '1', '—'],
        ['Plasma gun (standard / supercharge)', '24"', '1', '3+', '7 / 8', '-2 / -3', '1 / 2', 'Rapid Fire 1 (supercharge: Hazardous)'],
      ],
      melee: [
        ['Astartes chainsword', 'CaC', '5', '3+', '5', '-1', '1', '—'],
        ['Power fist', 'CaC', '3', '3+', '8', '-2', '2', '—'],
      ],
      abilities: [['Stabilisation Talons', L('Sus ataques a distancia pueden ignorar cualquier modificador al impactar y a su HP.', 'Its ranged attacks can ignore any modifier to the Hit roll and to its BS.')]],
      keywords: 'INFANTRY, CHAOS, HAVOCS · HERETIC ASTARTES',
      changed: 'W2 → W3 (errata); 125 → 135 pts.',
    },
    {
      id: 'obliterators',
      name: 'Obliterators',
      points: L('2: 160 (3ª unidad o más: 170) · 3: 360', '2: 160 (3rd unit or more: 170) · 3: 360'),
      profile: { M: '4"', T: 7, Sv: '2+', W: 5, Ld: '6+', OC: 2, inv: '5+' },
      ranged: [
        ['Fleshmetal guns (focused malice)', '18"', 'D3', '3+', '12', '-3', '4', 'Melta 2'],
        ['Fleshmetal guns (ruinous salvo)', '24"', 'D6', '3+', '8', '-2', '2', 'Blast'],
        ['Fleshmetal guns (warp hail)', '24"', 'D6+3', '3+', '5', '-1', '1', 'Sustained Hits 1'],
      ],
      melee: [['Crushing fists', 'CaC', '4', '3+', '9', '-2', '2', '—']],
      abilities: [
        ['Deep Strike', L('Puede llegar desde la reserva.', 'Can arrive from Reserves.')],
        ['Warp Rift Firepower (1/batalla)', L('Al elegirla para disparar en tu fase, sus armas ganan [INDIRECT FIRE].', 'When selected to shoot in your phase, its weapons gain [INDIRECT FIRE].')],
      ],
      keywords: 'INFANTRY, CHAOS, DAEMON, OBLITERATORS · HERETIC ASTARTES',
      changed: L('T9 OC1 → T7 OC2 y fleshmetal guns nuevas (focused malice 18" D3 F12 D4 · ruinous salvo D6 F8 Blast · warp hail D6+3 F5 Sustained).', 'T9 OC1 → T7 OC2 and new fleshmetal guns (focused malice 18" D3 S12 D4 · ruinous salvo D6 S8 Blast · warp hail D6+3 S5 Sustained).'),
    },
  ],
  detachments: [
    {
      id: 'renegade_raiders',
      name: 'Renegade Raiders',
      dp: 3,
      disposition: L('Reconnaissance (y Priority Assets desde la actualización de septiembre de 2026)', 'Reconnaissance (and Priority Assets since the September 2026 update)'),
      rule: ['Raiders and Reavers', L('Las armas a distancia de tus HERETIC ASTARTES tienen [ASSAULT]. Sus ataques contra unidades al alcance de un objetivo tienen +1 FP.', 'Your HERETIC ASTARTES ranged weapons have [ASSAULT]. Their attacks against units within range of an objective have +1 AP.')],
      enhancements: [
        ["Despot's Claim", '15', L('Al empezar tu Mando, tira 1D6 (+1 si está totalmente a 12" de la zona rival): con 5+ ganas 1 PM.', 'At the start of your Command phase, roll 1D6 (+1 if wholly within 12" of the enemy zone): on a 5+ you gain 1 CP.')],
        ['Dread Reaver', '15', L('Sus ataques cuerpo a cuerpo totalmente a 12" de la zona rival repiten impactos y heridas.', 'Its melee attacks wholly within 12" of the enemy zone re-roll Hit and Wound rolls.')],
        ['Mark of the Hound', '25', L('La unidad del portador tiene Scouts 6".', 'The bearer\'s unit has Scouts 6".')],
        ["Tyrant's Lash", '20', L('Repite el avance y puede disparar tras retroceder.', 'Re-roll the Advance and it can shoot after Falling Back.')],
      ],
      stratagems: [
        ['Unfailingly Obdurate', '1', L('Disparo o Combate rival', 'Enemy Shooting or Fight phase'), L('El FP de los ataques contra tu unidad empeora en 1.', 'The AP of attacks against your unit is worsened by 1.')],
        ['Scour and Seize', '1', 'Combate', L('Sus ataques contra unidades en objetivo tienen [PRECISION].', 'Its attacks against units on objectives have [PRECISION].')],
        ['Opportunistic Raiders', '1', L('Final del Combate', 'End of the Fight phase'), L('Si no está trabada mueve 6" (12" MOUNTED); si lo está, retrocede.', 'If not Engaged it moves 6" (12" MOUNTED); if it is, it falls back.')],
        ['Warpcharged Engines', '1', L('Tu Movimiento', 'Your Movement phase'), L('TRANSPORT o MOUNTED: si avanza, +6" sin tirar.', 'TRANSPORT or MOUNTED: if it Advances, +6" without rolling.')],
        ['Ruinous Raid', '1', L('Tu Disparo o Combate', 'Your Shooting or Fight phase'), L('Si desembarcó este turno: repite impactos y heridas contra unidades en objetivo.', 'If it disembarked this turn: re-roll Hit and Wound rolls against units on objectives.')],
        ["Reavers' Haste", '1', L('Tu Carga', 'Your Charge phase'), L('INFANTRY o MOUNTED puede cargar tras avanzar; +1 a la carga contra unidades en objetivo.', 'INFANTRY or MOUNTED can charge after Advancing; +1 to charge against units on objectives.')],
      ],
      engine: L('Es el destacamento de tu ejército: ya estaba implementado (Asalto a Objetivos +1 FP, [ASSAULT], estratagemas).', 'This is your army\'s detachment: already implemented (Objectives Assault +1 AP, [ASSAULT], stratagems).'),
    },
    {
      id: 'veterans_long_war',
      name: 'Veterans of the Long War',
      dp: 2,
      disposition: 'Take and Hold',
      rule: ['Focus of Hatred', L('Al empezar tu Mando elige una unidad enemiga: tus HERETIC ASTARTES (no DAMNED) repiten los impactos contra ella hasta tu siguiente Mando.', 'At the start of your Command phase pick an enemy unit: your HERETIC ASTARTES (not DAMNED) re-roll Hit rolls against it until your next Command phase.')],
      enhancements: [
        ['Eager for Vengeance', '20', L('Dispara y carga tras retroceder; +1 al impactar y a la carga contra la presa.', 'Shoots and charges after Falling Back; +1 to hit and to charge against the quarry.')],
        ['Eye of Abaddon', '15', L('Con 4+ ganas 1 PM al destruir la presa.', 'On a 4+ you gain 1 CP when you destroy the quarry.')],
        ['Mark of Legend', '10', L('Repite un impacto, una herida o una salvación por turno.', 'Re-roll one Hit, one Wound or one save per turn.')],
        ["Warmaster's Gift", '15 (Chaos Lord)', L('Críticos al herir con 5+ contra la presa.', 'Critical Wounds on 5+ against the quarry.')],
      ],
      stratagems: [
        ['Endless Ire', '2', '—', L('Si destruyes la presa, marca otra a 12" de un personaje.', 'If you destroy the quarry, mark another within 12" of a character.')],
        ['Contemptuous Disregard', '1', 'Rival', L('-1 FP a los ataques contra tu unidad.', '-1 AP to attacks against your unit.')],
        ['Bringers of Despair', '1-2', 'Combate', L('Pega primero contra la presa.', 'Fights first against the quarry.')],
        ['Black Crusade', '1', 'Disparo', L('Dispara tras avanzar o retroceder; armas bolt con [DEVASTATING WOUNDS].', 'Shoots after Advancing or Falling Back; bolt weapons with [DEVASTATING WOUNDS].')],
        ['Let the Galaxy Burn', '1', 'Disparo', L('[IGNORES COVER]; Torrent saca 6 ataques.', '[IGNORES COVER]; Torrent makes 6 attacks.')],
        ['Millennia of Experience', '1', L('Movimiento rival', 'Enemy Movement phase'), L('Mueve 6" si un enemigo acaba a 8".', 'Moves 6" if an enemy ends within 8".')],
      ],
      engine: L('Solo de consulta: tu ejército juega Renegade Raiders.', 'Reference only: your army plays Renegade Raiders.'),
    },
  ],
  otherDetachments:
    L('Catálogo de Warhammer Community (10-jun-2026): Cabal of Chaos (Disruption, 1 DP) · Devotees of Destruction (Priority Assets, 1) · Murdertalon Raiders (Purge the Foe, 1) · Chaos Cult (Priority Assets, 2) · Creations of Bile (Purge the Foe, 3) · Cult of the Arkifane (Priority Assets, 2) · Deceptors (Disruption, 2) · Dread Talons (Disruption, 2) · Fellhammer Siege-host (Take and Hold, 2) · Huron\'s Marauders (Disruption, 3) · Nightmare Hunt (Disruption, 2) · Pactbound Zealots (Priority Assets, 3) · Renegade Raiders (Reconnaissance, 3) · Renegade Warband (Priority Assets, 2) · Soulforged Warpack (Purge the Foe, 2) · Veterans of the Long War (Take and Hold, 2) · Warpstrike Champions (Disruption, 2).', 'Warhammer Community catalogue (10 Jun 2026): Cabal of Chaos (Disruption, 1 DP) · Devotees of Destruction (Priority Assets, 1) · Murdertalon Raiders (Purge the Foe, 1) · Chaos Cult (Priority Assets, 2) · Creations of Bile (Purge the Foe, 3) · Cult of the Arkifane (Priority Assets, 2) · Deceptors (Disruption, 2) · Dread Talons (Disruption, 2) · Fellhammer Siege-host (Take and Hold, 2) · Huron\'s Marauders (Disruption, 3) · Nightmare Hunt (Disruption, 2) · Pactbound Zealots (Priority Assets, 3) · Renegade Raiders (Reconnaissance, 3) · Renegade Warband (Priority Assets, 2) · Soulforged Warpack (Purge the Foe, 2) · Veterans of the Long War (Take and Hold, 2) · Warpstrike Champions (Disruption, 2).'),
};

export const CORE_11 = [
  ['Detachment Points (DP)', L('Cada ejército tiene un presupuesto de DP para llevar de uno a tres destacamentos. En Incursión (1000 pts) el simulador usa 2 DP; los artículos de Warhammer Community dan cifras distintas según la sección, así que conviene confirmarlo en el faction pack.', 'Each army has a DP budget to bring one to three detachments. In Incursion (1000 pts) the simulator uses 2 DP; Warhammer Community articles give different figures depending on the section, so check it in the faction pack.')],
  ['Force Disposition', L('Cada destacamento tiene una disposición (Take and Hold, Priority Assets, Purge the Foe, Disruption, Reconnaissance) que influye en las misiones del juego organizado.', 'Each detachment has a disposition (Take and Hold, Priority Assets, Purge the Foe, Disruption, Reconnaissance) that affects organised play missions.')],
  ['FRAME', L('Nueva palabra clave para miniaturas sin peana estándar: se mide desde el punto más cercano del modelo.', 'New keyword for models without a standard base: measure from the closest point of the model.')],
] as [string, string][];

// ───────────── motor: perfiles de 11ª (partidas nuevas) ─────────────

/** Cambios de perfil del Caos: por id de unidad. */
export const CSM11_STATS: Record<string, Partial<UnitStats>> = {
  master_of_executions: { toughness: 5 },
  master_of_possession: { toughness: 5 },
  legionaries: { toughness: 5 },
  chaos_terminators: { toughness: 6 },
  havocs: { woundsPerModel: 3 },
  obliterators: { toughness: 7, oc: 2 },
};

/** Cambios de armas del Caos: por id de arma. */
export const CSM11_WEAPONS: Record<string, Partial<WeaponProfile>> = {
  moe_bolt_pistol: { strength: 5, ap: -1 },
  mop_bolt_pistol: { strength: 5, ap: -1 },
  leg_bolt_pistol: { strength: 5, ap: -1 },
  leg_chainsword: { strength: 5 },
  possessed_mutations: { strength: 6 },
  term_combi: { strength: 5, ap: -1 },
  oblit_focused: { name: 'Fleshmetal: Focused Malice (×2)', rangeInches: 18, attacks: 'D3', skill: 3, strength: 12, ap: -3, damage: 4, abilities: ['MELTA_2', 'ASSAULT'] },
  oblit_hail: { name: 'Fleshmetal: Ruinous Salvo (×2)', rangeInches: 24, attacks: 'D6', skill: 3, strength: 8, ap: -2, damage: 2, abilities: ['BLAST', 'ASSAULT'] },
  oblit_rupture: { name: 'Fleshmetal: Warp Hail (×2)', rangeInches: 24, attacks: 'D6+3', skill: 3, strength: 5, ap: -1, damage: 1, abilities: ['SUSTAINED_HITS_1', 'ASSAULT'] },
};

export const FLESHMETAL_11 = [
  { id: 'oblit_focused', label: 'Focused Malice', hint: L('antitanque: 18", D3 disparos F12 FP-3 D4, Melta 2', 'anti-tank: 18", D3 shots S12 AP-3 D4, Melta 2') },
  { id: 'oblit_hail', label: 'Ruinous Salvo', hint: L('contra élite: D6 disparos F8 FP-2 D2, Blast', 'anti-elite: D6 shots S8 AP-2 D2, Blast') },
  { id: 'oblit_rupture', label: 'Warp Hail', hint: L('contra infantería: D6+3 disparos F5 FP-1, Sustained Hits', 'anti-infantry: D6+3 shots S5 AP-1, Sustained Hits') },
];

/** Perfiles de 11ª del ejército Ultramarines (escenario 1), por id de unidad. */
export const SM11_STATS: Record<string, UnitStats> = {
  en_sm_intercessors: { movement: 6, toughness: 5, save: 3, woundsPerModel: 2, leadership: 6, oc: 2 },
  en_sm_terminators: { movement: 5, toughness: 6, save: 2, invuln: 4, woundsPerModel: 3, leadership: 6, oc: 1 },
  en_sm_eradicators: { movement: 5, toughness: 6, save: 3, woundsPerModel: 3, leadership: 6, oc: 1 },
  en_sm_vanguard: { movement: 12, toughness: 5, save: 3, woundsPerModel: 2, leadership: 6, oc: 1 },
  en_sm_lancer: { movement: 10, toughness: 10, save: 3, woundsPerModel: 12, leadership: 6, oc: 3 },
};
export const SM11_LEADER: Record<string, UnitStats> = {
  en_sm_intercessors: { movement: 6, toughness: 5, save: 3, invuln: 4, woundsPerModel: 6, leadership: 6, oc: 1 },
};

const W = (id: string, name: string, type: 'RANGED' | 'MELEE', range: number, a: WeaponProfile['attacks'], skill: number | null, s: number, ap: number, d: WeaponProfile['damage'], n: number, abilities: WeaponProfile['abilities'] = []): WeaponProfile => ({
  id,
  name,
  type,
  rangeInches: range,
  attacks: a,
  skill,
  strength: s,
  ap,
  damage: d,
  countInUnit: n,
  abilities,
});

/**
 * Equipo pesado del Cogitador (cfg.smKit): opciones de equipo de las fichas de 11ª (Wahapedia) para que la lista
 * pueda perforar blindaje. Gratis salvo el Cyclone (+10 pts): la lista pasa de 995 a 1005 pts.
 * Intercessors: 1 lanzagranadas por cada 5 (krak) y martillo trueno del sargento. Terminators: Cyclone Missile
 * Launcher (krak) además del bólter de asalto. Eradicators: 1 multi-melta por cada 3. Vanguard: 2 pistolas de
 * plasma por cada 5 y martillo trueno del sargento.
 */
function sm11Kit(id: string, models: number): { ranged: WeaponProfile[]; melee: WeaponProfile[] } | null {
  const per5 = Math.max(1, Math.floor(models / 5));
  switch (id) {
    case 'en_sm_intercessors':
      return {
        ranged: [
          W(`${id}_bolt_rifle`, 'Bolt rifle (saturation)', 'RANGED', 24, 2, 3, 5, -1, 1, models, ['ASSAULT', 'RAPID_FIRE_1']),
          W(`${id}_krak`, 'Grenade launcher (krak)', 'RANGED', 24, 1, 3, 10, -2, 3, per5, ['RAPID_FIRE_1']),
          W(`${id}_leader_heavy_bolt_pistol`, 'Captain: heavy bolt pistol', 'RANGED', 18, 1, 2, 5, -1, 1, 1, ['CLOSE_QUARTERS']),
        ],
        melee: [
          W(`${id}_fists`, 'Knives and fists', 'MELEE', 0, 3, 3, 5, 0, 1, Math.max(1, models - 1)),
          W(`${id}_hammer`, 'Thunder hammer (sargento)', 'MELEE', 0, 3, 4, 8, -2, 3, 1, ['DEVASTATING_WOUNDS']),
          W(`${id}_leader_mc_power_weapon`, 'Captain: master-crafted power weapon', 'MELEE', 0, 6, 2, 6, -2, 2, 1),
        ],
      };
    case 'en_sm_terminators':
      return {
        ranged: [W(`${id}_storm_bolter`, 'Storm bolter', 'RANGED', 24, 2, 3, 5, -1, 1, models, ['RAPID_FIRE_2']), W(`${id}_cyclone`, 'Cyclone missile launcher (krak)', 'RANGED', 36, 2, 3, 10, -2, 'D3+3', 1)],
        melee: [W(`${id}_power_fist`, 'Power fist', 'MELEE', 0, 3, 3, 8, -2, 2, models)],
      };
    case 'en_sm_eradicators':
      return {
        ranged: [W(`${id}_melta`, 'Melta rifle', 'RANGED', 18, 1, 3, 9, -4, 'D6', Math.max(1, models - 1), ['HEAVY', 'MELTA_2']), W(`${id}_multimelta`, 'Multi-melta', 'RANGED', 18, 2, 4, 9, -4, 'D6', 1, ['HEAVY', 'MELTA_2'])],
        melee: [W(`${id}_ccw`, 'Close combat weapon', 'MELEE', 0, 3, 3, 4, 0, 1, models)],
      };
    case 'en_sm_vanguard':
      return {
        ranged: [W(`${id}_hbp`, 'Heavy bolt pistol', 'RANGED', 18, 1, 3, 5, -1, 1, Math.max(1, models - 2 * per5), ['CLOSE_QUARTERS']), W(`${id}_plasma`, 'Plasma pistol', 'RANGED', 12, 1, 3, 7, -2, 1, 2 * per5, ['CLOSE_QUARTERS'])],
        melee: [W(`${id}_mcpw`, 'Master-crafted power weapon', 'MELEE', 0, 3, 3, 5, -2, 2, Math.max(1, models - 1)), W(`${id}_hammer`, 'Thunder hammer (sargento)', 'MELEE', 0, 3, 4, 8, -2, 3, 1, ['DEVASTATING_WOUNDS'])],
      };
  }
  return null;
}

/** Armas de 11ª (equipo por defecto, o el pesado con kit) del ejército Ultramarines. */
export function sm11Weapons(id: string, models: number, kit = false): { ranged: WeaponProfile[]; melee: WeaponProfile[] } | null {
  if (kit) {
    const k = sm11Kit(id, models);
    if (k) return k;
  }
  switch (id) {
    case 'en_sm_intercessors':
      return {
        ranged: [W(`${id}_bolt_rifle`, 'Bolt rifle (saturation)', 'RANGED', 24, 2, 3, 5, -1, 1, models, ['ASSAULT', 'RAPID_FIRE_1']), W(`${id}_leader_heavy_bolt_pistol`, 'Captain: heavy bolt pistol', 'RANGED', 18, 1, 2, 5, -1, 1, 1, ['CLOSE_QUARTERS'])],
        melee: [W(`${id}_fists`, 'Knives and fists', 'MELEE', 0, 3, 3, 5, 0, 1, models), W(`${id}_leader_mc_power_weapon`, 'Captain: master-crafted power weapon', 'MELEE', 0, 6, 2, 6, -2, 2, 1)],
      };
    case 'en_sm_terminators':
      return {
        ranged: [W(`${id}_storm_bolter`, 'Storm bolter', 'RANGED', 24, 2, 3, 5, -1, 1, models, ['RAPID_FIRE_2'])],
        melee: [W(`${id}_power_fist`, 'Power fist', 'MELEE', 0, 3, 3, 8, -2, 2, models)],
      };
    case 'en_sm_eradicators':
      return {
        ranged: [W(`${id}_melta`, 'Melta rifle', 'RANGED', 18, 1, 3, 9, -4, 'D6', models, ['HEAVY', 'MELTA_2'])],
        melee: [W(`${id}_ccw`, 'Close combat weapon', 'MELEE', 0, 3, 3, 4, 0, 1, models)],
      };
    case 'en_sm_vanguard':
      return {
        ranged: [W(`${id}_hbp`, 'Heavy bolt pistol', 'RANGED', 18, 1, 3, 5, -1, 1, models, ['CLOSE_QUARTERS'])],
        melee: [W(`${id}_mcpw`, 'Master-crafted power weapon', 'MELEE', 0, 3, 3, 5, -2, 2, Math.max(1, models - 1)), W(`${id}_relic_blade`, 'Relic blade (sargento)', 'MELEE', 0, 3, 3, 6, -2, 2, 1, ['CLEAVE_1', 'LETHAL_HITS'])],
      };
    case 'en_sm_lancer':
      return {
        ranged: [W(`${id}_main_cannon`, 'Laser destroyer', 'RANGED', 72, 2, 3, 14, -3, 'D6+3', 1, ['HEAVY']), W(`${id}_defensive_array`, 'Defensive array', 'RANGED', 24, 6, 3, 5, -1, 1, 1, ['RAPID_FIRE_6'])],
        melee: [W(`${id}_hull`, 'Armoured hull', 'MELEE', 0, 3, 4, 6, 0, 1, 1)],
      };
  }
  return null;
}

// ───────────── motor: destacamentos que puede elegir el Cogitador ─────────────

export type Doctrine = 'assault' | 'devastator' | 'tactical';
export const DOCTRINE_NAME: Record<Doctrine, string> = { assault: 'Assault Doctrine', devastator: 'Devastator Doctrine', tactical: 'Tactical Doctrine' };
export const DOCTRINE_TEXT: Record<Doctrine, string> = {
  assault: L('pueden avanzar y aun así cargar', 'can Advance and still charge'),
  devastator: L('sus armas a distancia tienen [ASSAULT]: avanzan y disparan', 'their ranged weapons have [ASSAULT]: they advance and shoot'),
  tactical: L('pueden retirarse del combate y aun así disparar y cargar', 'can fall back from combat and still shoot and charge'),
};

/** Presupuesto de DP en Incursión (1000 pts). */
export const DP_BUDGET = 2;
/** Destacamentos con efecto en el motor (los demás solo se consultan). */
export const PLAYABLE_SM = ['assault_b', 'tactical_b', 'devastator_b', 'terminator_sf', 'tacticus_af', 'tacticus_ff', 'gravis_lb', 'gravis_sf', 'ironstorm'];
export const detachmentDoc = (id: string) => SM_DOC.detachments.find((d) => d.id === id);
export const DEFAULT_SM_DETACHMENTS = ['devastator_b', 'terminator_sf'];

/** Usos de cada doctrina permitidos por los destacamentos elegidos. */
export function doctrineUses(dets: string[]): Record<Doctrine, number> {
  const n: Record<Doctrine, number> = { assault: 1, devastator: 1, tactical: 1 };
  if (dets.includes('assault_b')) n.assault++;
  if (dets.includes('tactical_b')) n.tactical++;
  if (dets.includes('devastator_b')) n.devastator++;
  return n;
}

/** Valida una elección: destacamentos conocidos, sin repetir y dentro del presupuesto. */
export function legalDetachments(ids: unknown): string[] {
  if (!Array.isArray(ids)) return [];
  const out: string[] = [];
  let dp = 0;
  for (const id of ids) {
    const d = typeof id === 'string' ? detachmentDoc(id) : undefined;
    if (!d || !PLAYABLE_SM.includes(d.id) || out.includes(d.id) || dp + d.dp > DP_BUDGET) continue;
    out.push(d.id);
    dp += d.dp;
  }
  return out;
}

// palabras clave de 11ª de las unidades rivales (por id o por nombre, para otros ejércitos de marines)
export const isTacticus = (id: string, name: string) => /intercessor|vanguard|captain|sternguard|hellblaster|bladeguard/i.test(`${id} ${name}`) && !/heavy intercessor/i.test(name);
export const isGravis = (id: string, name: string) => /eradicator|aggressor|heavy intercessor|inceptor|gravis/i.test(`${id} ${name}`);
