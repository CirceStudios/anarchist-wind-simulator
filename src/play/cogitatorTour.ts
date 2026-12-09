// Currículum interactivo del Cogitador sobre la partida real:
// 1) Inspección detallada del ejército (foto + Datasheet completa unidad por unidad)
// 2) Despliegue real guiado (sin saltarse la fase de despliegue) y batalla con foco visual,
//    sinergias, DeepSeek dinámico y voz de Amazon Polly.
import {
  ANARCHIST_WIND_UNITS,
  RENEGADE_ENHANCEMENTS,
  RENEGADE_STRATAGEMS,
} from '../data/anarchistWindArmy';
import { L, getLang } from '../i18n';
import type { Mood } from '../tutorial/scenes';
import { battle, FRIENDLY_TEMPLATES } from './battle';
import { getBaseCogitatorPrompt, unitLine } from './cogitatorAI';
import { Game, keywordsOf, PHASE_NAME, squadOf, squads, statsOf, unitName, weaponsOf } from './game';
import type { LayerKey } from './Teach';

export interface TourSynergyLink {
  from: string;
  to: string;
  label?: string;
}

export interface TourQuiz {
  question: string;
  options: string[];
  correctIndex: number;
  rightReply: string;
  wrongReply: string;
}

export interface TourInteractiveGate {
  kind: 'select_unit' | 'enable_layer' | 'open_stratagems';
  value: string;
  prompt: string;
}

export interface TourStepDef {
  id: string;
  chapter: number;
  chapterTitle: string;
  title: string;
  targets: string[];
  links?: TourSynergyLink[];
  /** Estado sugerido del tablero real mientras se explica este paso. */
  sync?: {
    selectUnit?: string | null;
    layers?: LayerKey[];
    openStratagems?: boolean;
  };
  /** Reto opcional que el jugador puede hacer directamente en la UI real. */
  gate?: TourInteractiveGate;
  /** Datos exactos que se pasan a DeepSeek para que no invente reglas ni cifras. */
  facts: Record<string, unknown>;
  /** Texto de respaldo determinista si DeepSeek no está disponible o aún no hay clave. */
  fallbackSpeech: string;
  fallbackTip: string;
  fallbackMood: Mood;
  /** Pregunta rápida opcional (DeepSeek puede refinarla o usar este respaldo). */
  wantQuiz?: boolean;
  fallbackQuiz?: TourQuiz;
  /** Si el paso permite interactuar con los elementos iluminados (en vez de bloquear el fondo). */
  allowClickThrough?: boolean;
}

export interface GeneratedTourLesson {
  speech: string;
  tip: string;
  mood: Mood;
  quiz?: TourQuiz;
  fromAi: boolean;
}

export interface UnitBriefingSynergy {
  partnerId: string;
  partnerName: string;
  note: string;
}

export interface UnitBriefingLesson {
  speech: string;
  tip: string;
  mood: Mood;
  synergies: UnitBriefingSynergy[];
  fromAi: boolean;
}

export interface ArmyTutorialProfile {
  id: string;
  name: string;
  detachment: string;
  detachmentRule: string;
  armyRule: string;
  unitIds: string[];
}

export const ANARCHIST_WIND_PROFILE: ArmyTutorialProfile = {
  id: 'anarchist_wind',
  name: 'The Anarchist Wind',
  detachment: 'Renegade Raiders',
  get armyRule() {
    return L(
      'Dark Pacts: al disparar o combatir, la unidad elige Lethal Hits (6 al impactar hieren automático) o Sustained Hits 1 (cada 6 añade +1 impacto) y hace un test de Liderazgo; si falla sufre 1D3 heridas mortales (con Chaos Icon puede repetirlo).',
      'Dark Pacts: when shooting or fighting, the unit picks Lethal Hits (6s to hit auto-wound) or Sustained Hits 1 (each 6 adds +1 hit) and takes a Leadership test; on failure it suffers 1D3 mortal wounds (Chaos Icon lets you re-roll).',
    );
  },
  get detachmentRule() {
    return L(
      'Raiders: todas las armas de tus HERETIC ASTARTES ganan [ASSAULT] (disparan tras Avanzar) y los ataques contra enemigos que pisen un marcador de objetivo ganan +1 a la Penetración de Armadura (FP).',
      'Raiders: all HERETIC ASTARTES weapons gain [ASSAULT] (shoot after Advancing), and attacks against enemies within range of an objective marker gain +1 Armour Penetration (AP).',
    );
  },
  unitIds: ANARCHIST_WIND_UNITS.map((u) => u.id),
};

const chapters = () => [
  L('1. Despliegue y Mesa', '1. Deployment & Board'),
  L('2. Sinergias en Combate', '2. Combat Synergies'),
  L('3. Pactos y Estratagemas', '3. Pacts & Stratagems'),
  L('4. Práctica en Vivo', '4. Live Practice'),
];

export const TOUR_CHAPTERS: string[] = new Proxy([] as string[], {
  get(_t, prop) {
    const arr = chapters();
    if (prop === Symbol.iterator) return arr[Symbol.iterator].bind(arr);
    const v = Reflect.get(arr, prop, arr);
    return typeof v === 'function' ? v.bind(arr) : v;
  },
  has(_t, prop) {
    return prop in chapters();
  },
  ownKeys() {
    return Reflect.ownKeys(chapters());
  },
  getOwnPropertyDescriptor(_t, prop) {
    return Object.getOwnPropertyDescriptor(chapters(), prop);
  },
});

function unitSynergies(unitId: string): UnitBriefingSynergy[] {
  const map: Record<string, UnitBriefingSynergy[]> = {
    lord_discordant: [
      {
        partnerId: 'havocs',
        partnerName: 'Havocs (×5)',
        note: L('Spirit Thief marca un tanque enemigo para que tus Havocs repitan los 1 al herirlo.', 'Spirit Thief marks an enemy tank so your Havocs re-roll Wound rolls of 1 against it.'),
      },
      {
        partnerId: 'obliterators',
        partnerName: 'Obliterators (×2)',
        note: L('Tras caer en Deep Strike, sus disparos F12 aprovechan Spirit Thief contra blindados.', 'After arriving via Deep Strike, their S12 shots exploit Spirit Thief against armor.'),
      },
    ],
    legionaries: [
      {
        partnerId: 'master_of_executions',
        partnerName: 'Master of Executions',
        note: L('Su líder les da repetición de impactos vs heridos y comparte Veterans of the Long War.', 'Their Leader grants hit re-rolls vs wounded foes and shares Veterans of the Long War.'),
      },
      {
        partnerId: 'havocs',
        partnerName: 'Havocs (×5)',
        note: L('Los Havocs ablandan un blanco para activar Warp-sighted Butcher antes de la carga.', 'Havocs chip a target down to trigger Warp-sighted Butcher before you charge.'),
      },
    ],
    master_of_executions: [
      {
        partnerId: 'legionaries',
        partnerName: 'Legionaries (×5)',
        note: L('Escuadra guardaespaldas ideal: sobre objetivos repiten todo para herir con el hacha.', 'Ideal bodyguard unit: on objectives they give full Wound re-rolls for his axe.'),
      },
      {
        partnerId: 'possessed',
        partnerName: 'Possessed (×5)',
        note: L('Mientras los Possessed fijan un flanco, el Master caza al líder enemigo para ganar +1 PM.', 'While Possessed pin a flank, the Master hunts the enemy Leader for +1 CP.'),
      },
    ],
    possessed: [
      {
        partnerId: 'master_of_possession',
        partnerName: 'Master of Possession',
        note: L('Les suma +1 a Avance y +1 a Carga para impactar desde el Turno 1 o 2.', 'Adds +1 to Advance and +1 to Charge so they hit home by Turn 1 or 2.'),
      },
      {
        partnerId: 'legionaries',
        partnerName: 'Legionaries (×5)',
        note: L('Los Possessed limpian pantallas para abrir paso a los Legionaries hacia el objetivo.', 'Possessed clear screens to open the objective lane for your Legionaries.'),
      },
    ],
    master_of_possession: [
      {
        partnerId: 'possessed',
        partnerName: 'Possessed (×5)',
        note: L('Acelera toda su escuadra (+1 Avance/+1 Carga) y castiga psíquicos enemigos con Anti-Psyker 2+.', 'Accelerates the whole squad (+1 Advance/+1 Charge) and punishes enemy Psykers with Anti-Psyker 2+.'),
      },
    ],
    havocs: [
      {
        partnerId: 'lord_discordant',
        partnerName: 'Lord Discordant',
        note: L('Disparan mejor contra vehículos marcados por Spirit Thief.', 'Shoot harder into vehicles marked by Spirit Thief.'),
      },
      {
        partnerId: 'chaos_terminators',
        partnerName: 'Chaos Terminators (×5)',
        note: L('Mantienen la retaguardia mientras los Terminators presionan por Deep Strike.', 'Hold the backfield while Terminators threaten via Deep Strike.'),
      },
    ],
    chaos_terminators: [
      {
        partnerId: 'obliterators',
        partnerName: 'Obliterators (×2)',
        note: L('Amenaza doble de Deep Strike en Ronda 2 para partir la retaguardia rival.', 'Twin Deep Strike threat in Round 2 to split the enemy backfield.'),
      },
      {
        partnerId: 'lord_discordant',
        partnerName: 'Lord Discordant',
        note: L('Mientras el Lord Discordant distrae en el flanco, los Terminators aseguran el objetivo rival.', 'While Lord Discordant pressures the flank, Terminators steal the enemy objective.'),
      },
    ],
    obliterators: [
      {
        partnerId: 'lord_discordant',
        partnerName: 'Lord Discordant',
        note: L('Concentran fuego antitanque sobre el vehículo marcado con Spirit Thief.', 'Focus anti-tank fire onto the vehicle marked by Spirit Thief.'),
      },
      {
        partnerId: 'chaos_terminators',
        partnerName: 'Chaos Terminators (×5)',
        note: L('Desembarcan juntos desde la Reserva para crear un frente imposible de cubrir.', 'Drop together from Reserves to open an impossible second front.'),
      },
    ],
  };
  return map[unitId] ?? [];
}

function unitFacts(g: Game, id: string) {
  const tpl = FRIENDLY_TEMPLATES[id] ?? ANARCHIST_WIND_UNITS.find((u) => u.id === id);
  const live = g.units[id];
  const s = live ? statsOf(live) : tpl?.stats;
  const weapons = live
    ? [...weaponsOf(live, 'RANGED', { all: true }), ...weaponsOf(live, 'MELEE')].map((w) => ({
        nombre: w.name,
        tipo: w.type,
        alcance: w.type === 'MELEE' ? L('CaC', 'Melee') : `${w.rangeInches}"`,
        ataques: w.attacks,
        habilidad: w.skill ? `${w.skill}+` : 'Auto',
        fuerza: w.strength,
        fp: w.ap,
        dano: w.damage,
        claves: w.abilities,
      }))
    : (tpl?.weapons ?? []).map((w) => ({
        nombre: w.name,
        tipo: w.type,
        alcance: w.type === 'MELEE' ? L('CaC', 'Melee') : `${w.rangeInches}"`,
        ataques: w.attacks,
        habilidad: w.skill ? `${w.skill}+` : 'Auto',
        fuerza: w.strength,
        fp: w.ap,
        dano: w.damage,
        claves: w.abilities,
      }));
  return {
    nombre: tpl?.name ?? (live ? unitName(id) : id),
    rol: tpl?.role ?? L('Unidad de combate', 'Combat unit'),
    puntos: tpl?.points ?? 0,
    perfil: s
      ? `M${s.movement}" T${s.toughness} Sv${s.save}+${s.invuln ? `/${s.invuln}++` : ''} W${s.woundsPerModel} Ld${s.leadership}+ OC${s.oc}`
      : undefined,
    en_reserva: live?.reserve ?? false,
    unida_a: live?.attachedTo ? unitName(live.attachedTo) : undefined,
    reglas_especiales: tpl?.specialRules ?? [],
    combos: tpl?.tacticalCombos ?? [],
    estratagemas_ideales: tpl?.idealStratagems ?? [],
    armas: weapons,
    estado_actual: live ? unitLine(g, squadOf(g, id)) : undefined,
  };
}

/** Construye los pasos del tour en mesa adaptados a la fase actual (incluyendo Despliegue real) y al ejército. */
export function buildTourSteps(
  g: Game,
  profile: ArmyTutorialProfile = ANARCHIST_WIND_PROFILE,
): TourStepDef[] {
  const b = battle();
  const centerObj = g.objs.find((o) => o.kind === 'DIAMOND' || o.id.includes('center')) ?? g.objs[0];
  const centerObjTour = centerObj ? `obj-${centerObj.id}` : 'board-stage';
  const enemyHeads = squads(g, 'E');
  const enemyVehicle =
    enemyHeads.find((id) => keywordsOf(id).includes('VEHICLE') || statsOf(g.units[id]).toughness >= 9) ??
    enemyHeads[0];
  const enemyLeader =
    enemyHeads.find((id) => g.units[id].leaderWounds && g.units[id].leaderWounds > 0) ?? enemyHeads[0];

  const hasUnit = (id: string) => !!g.units[id];
  const unitTour = (id: string) => (g.units[id]?.reserve ? 'reserve-box' : `unit-${id}`);
  const inDeploy = g.phase === 'DESPLIEGUE';

  const chs = chapters();
  const deploySteps: TourStepDef[] = inDeploy
    ? [
        {
          id: 'deploy_zones_order',
          chapter: 0,
          chapterTitle: chs[0],
          title: L('Fase de Despliegue: Zonas y Atacante', 'Deployment Phase: Zones & Attacker'),
          targets: ['board-stage', 'controls-bar', 'scoreboard'],
          sync: { selectUnit: null, layers: ['obj'], openStratagems: false },
          facts: {
            ejercito: profile.name,
            destacamento: profile.detachment,
            mapa: g.cfg.map,
            rival: b.scenario.faction,
            regla_despliegue: L(
              'Tirada enfrentada de Atacante/Defensor (quien gana despliega primero y juega el primer turno). Después se alterna unidad a unidad dentro de la franja roja.',
              'Roll-off for Attacker/Defender (winner deploys first and takes Turn 1). Then both sides alternate deploying units inside the red zone.',
            ),
          },
          fallbackSpeech: L(
            'Ya conoces tus unidades; ahora empieza la fase real de Despliegue. En la mesa ves tu zona roja y la azul del rival. Primero tiraremos 1D6 para decidir quién es Atacante (despliega primero y empieza la Ronda 1). Pulsa Siguiente abajo cuando quieras lanzar los dados y empezar a desplegar.',
            'You know your units; now the real Deployment phase begins. On the board you see your red zone and the enemy blue zone. First we roll 1D6 to decide Attacker (deploys first and takes Round 1 Turn 1). Click Next below whenever you are ready to roll off and begin deploying.',
          ),
          fallbackTip: L('No te saltes el despliegue: es donde ganas el turno 1 ocultando tus tropas.', 'Do not rush deployment: Turn 1 is won by hiding your army properly.'),
          fallbackMood: 'emocionado',
          allowClickThrough: true,
        },
        {
          id: 'deploy_reserves_deepstrike',
          chapter: 0,
          chapterTitle: chs[0],
          title: L('Reservas y Deep Strike antes de bajar', 'Reserves & Deep Strike Before Placement'),
          targets: ['controls-bar', 'reserve-box', 'layer-bar'],
          sync: { selectUnit: null, layers: ['deep', 'obj'], openStratagems: false },
          facts: {
            unidades_deep_strike: ['Chaos Terminators (×5)', 'Obliterators (×2)'],
            regla_reserva: L(
              'Puedes dejar hasta la mitad de tus unidades en Reserva antes de alternar despliegue. Entran desde la Ronda 2 al final del Movimiento a más de 9 pulgadas de todo enemigo.',
              'You may place up to half your units in Reserves before alternating deployment. They arrive from Round 2 at the end of Movement more than 9 inches from all enemies.',
            ),
          },
          fallbackSpeech: L(
            'Antes de colocar peanas en la franja roja, elegirás qué unidades con Deep Strike se quedan en Reserva. Deja en Reserva a tus Chaos Terminators y Obliterators: así se salvan del fuego enemigo en el Turno 1 y caerán en la Ronda 2 detrás de sus líneas a más de 9 pulgadas.',
            'Before placing bases in the red zone, choose which Deep Strike units stay in Reserves. Keep your Chaos Terminators and Obliterators in Reserves: they stay safe from Turn 1 shooting and drop in Round 2 behind enemy lines more than 9 inches away.',
          ),
          fallbackTip: L('Manda a Reserva a Terminators y Obliterators para protegerlos y sorprender en Ronda 2.', 'Put Terminators and Obliterators in Reserves to keep them safe and strike in Round 2.'),
          fallbackMood: 'pensando',
          allowClickThrough: true,
        },
        {
          id: 'deploy_cover_lanes',
          chapter: 0,
          chapterTitle: chs[0],
          title: L('Dónde colocar cada escuadra tras ruinas', 'Where to Place Each Squad Behind Ruins'),
          targets: ['board-stage', 'layer-bar'],
          sync: { selectUnit: null, layers: ['vision', 'obj'], openStratagems: false },
          facts: {
            consejo_havocs: L('Dentro o al borde de una ruina con línea de tiro larga hacia objetivos o tanques.', 'Inside or on the edge of ruins with long firing lanes toward objectives or tanks.'),
            consejo_legionaries_possessed: L(
              'Ocultos detrás de las ruinas sin tocarlas para bloquear visión si el rival empieza primero.',
              'Hidden behind ruins without touching them to block Line of Sight if the enemy goes first.',
            ),
            consejo_lord_discordant: L(
              'En un flanco con espacio para cruzar 14" hacia vehículos o objetivos laterales.',
              'On a flank with room to sprint 14" toward vehicles or side objectives.',
            ),
          },
          fallbackSpeech: L(
            'Cuando te toque colocar cada unidad en la franja roja: esconde Legionaries y Possessed DETRÁS de una ruina sin tocarla para que nadie los vea en Turno 1. Coloca a los Havocs con ángulo hacia el centro y al Lord Discordant en un flanco listo para cazar blindados. ¡Haz clic en los botones de abajo y coloca tu ejército!',
            'When placing each unit in the red strip: hide Legionaries and Possessed BEHIND a ruin without touching it so nothing sees them Turn 1. Set Havocs with angles on the center and Lord Discordant on a flank ready to hunt armor. Use the buttons below and deploy your force!',
          ),
          fallbackTip: L('Infantería de asalto tras ruinas · Havocs con ángulo · Lord Discordant en flanco.', 'Assault infantry behind ruins · Havocs on firing lanes · Lord Discordant on flank.'),
          fallbackMood: 'malvado',
          allowClickThrough: true,
        },
      ]
    : [];

  const steps: TourStepDef[] = [
    ...deploySteps,
    {
      id: 'objectives_raiders',
      chapter: 0,
      chapterTitle: chs[0],
      title: L('Objetivos, OC y la regla Raiders (+1 FP)', 'Objectives, OC & Raiders (+1 AP)'),
      targets: [centerObjTour, 'mission-panel'],
      links: hasUnit('legionaries') && !g.units['legionaries']?.reserve
        ? [{ from: unitTour('legionaries'), to: centerObjTour, label: L('+1 FP contra quien pise el objetivo', '+1 AP vs enemies on objective') }]
        : undefined,
      sync: { selectUnit: !inDeploy && hasUnit('legionaries') ? 'legionaries' : null, layers: ['obj'], openStratagems: false },
      facts: {
        regla_destacamento: profile.detachmentRule,
        objetivos_en_mesa: g.objs.map((o) => o.label),
        primaria: g.mission,
      },
      fallbackSpeech: L(
        'Los objetivos se controlan sumando el Control de Objetivo (OC) dentro del círculo de 3 pulgadas. Con el destacamento Renegade Raiders, todas tus armas ganan [ASSAULT] y cualquier ataque tuyo contra un enemigo que pise un objetivo gana +1 a la Penetración de Armadura (FP).',
        'Objectives are controlled by total Objective Control (OC) inside the 3-inch ring. With Renegade Raiders, all your weapons gain [ASSAULT] and every attack into an enemy standing on an objective gains +1 Armour Penetration (AP).',
      ),
      fallbackTip: L('Renegade Raiders: +1 FP contra enemigos sobre objetivos y [ASSAULT] en todo.', 'Renegade Raiders: +1 AP against enemies on objectives and [ASSAULT] army-wide.'),
      fallbackMood: 'malvado',
      allowClickThrough: true,
    },
    {
      id: 'terrain_sight',
      chapter: 0,
      chapterTitle: chs[0],
      title: L('Ruinas, Cobertura y Línea de Visión', 'Ruins, Cover & Line of Sight'),
      targets: ['layer-bar', 'board-stage'],
      sync: { selectUnit: !inDeploy && hasUnit('havocs') ? 'havocs' : null, layers: ['vision', 'alcance'], openStratagems: false },
      facts: {
        regla_vision: L(
          'Las ruinas bloquean la línea de visión si quedan entre atacante y defensor sin que ninguno toque la ruina. Pisar una ruina permite ver y da Cobertura (+1 a la salvación contra disparos).',
          'Ruins block Line of Sight when between attacker and defender and neither touches them. Stepping inside lets you see out and grants Cover (+1 to armour saves vs shooting).',
        ),
      },
      fallbackSpeech: L(
        'En 11ª edición las ruinas te salvan la vida. Detrás de una ruina sin tocarla eres invisible. Si pisas dentro de la ruina, ves para disparar y ganas +1 a la salvación por cobertura. Activa la capa de Visión arriba para comprobar en verde, amarillo y rojo quién ve a quién.',
        'In 11th Edition, ruins keep you alive. Behind a ruin without touching it, you are invisible. Step into a ruin to see out and shoot while gaining +1 to saves from Cover. Toggle the Sight layer above to check firing lanes in green, yellow, and red.',
      ),
      fallbackTip: L('Detrás de ruina = oculto. Dentro de ruina = ves y ganas Cobertura (+1 Sv).', 'Behind ruin = hidden. Inside ruin = see out and gain Cover (+1 Sv).'),
      fallbackMood: 'pensando',
      allowClickThrough: true,
    },
    {
      id: 'synergy_tank_hunters',
      chapter: 1,
      chapterTitle: chs[1],
      title: L('Sinergia 1: Caza Coordinada de Blindados', 'Synergy 1: Coordinated Tank Hunting'),
      targets: [
        ...(hasUnit('lord_discordant') ? [unitTour('lord_discordant')] : []),
        ...(hasUnit('havocs') ? [unitTour('havocs')] : []),
        ...(enemyVehicle && !g.units[enemyVehicle]?.reserve ? [`unit-${enemyVehicle}`] : ['board-stage']),
      ],
      links: [
        ...(hasUnit('lord_discordant') && enemyVehicle && !g.units['lord_discordant']?.reserve && !g.units[enemyVehicle]?.reserve
          ? [{ from: unitTour('lord_discordant'), to: `unit-${enemyVehicle}`, label: L('1. Spirit Thief marca blanco', '1. Spirit Thief marks target') }]
          : []),
        ...(hasUnit('havocs') && enemyVehicle && !g.units['havocs']?.reserve && !g.units[enemyVehicle]?.reserve
          ? [{ from: unitTour('havocs'), to: `unit-${enemyVehicle}`, label: L('2. Havocs repiten 1s al herir', '2. Havocs re-roll 1s to wound') }]
          : []),
      ],
      sync: { selectUnit: !inDeploy && hasUnit('lord_discordant') ? 'lord_discordant' : null, layers: ['alcance', 'vision'], openStratagems: false },
      facts: {
        sinergia: L(
          'Spirit Thief del Lord Discordant + disparos de Havocs y Obliterators (+1 FP de Raiders si el tanque pisa objetivo).',
          "Lord Discordant's Spirit Thief + Havocs & Obliterators firepower (+1 AP from Raiders if the tank touches an objective).",
        ),
        objetivo_ejemplo: enemyVehicle ? unitName(enemyVehicle) : L('Vehículo enemigo', 'Enemy vehicle'),
      },
      fallbackSpeech: L(
        'Fíjate en esta sinergia mortal. Primero, el Lord Discordant usa Spirit Thief sobre el vehículo enemigo más duro: todo tu ejército repite los 1 para herirlo. Segundo, tus Havocs sin moverse (Heavy +1 a impactar) y tus Obliterators en perfil antitanque concentran fuego sobre esa misma pieza.',
        'Watch this lethal combo. First, Lord Discordant triggers Spirit Thief on the toughest enemy vehicle: your whole army re-rolls Wound rolls of 1 against it. Second, stationary Havocs (Heavy +1 to hit) and anti-tank Obliterators focus fire on that marked hull.',
      ),
      fallbackTip: L('Orden de disparo: primero marca el Lord Discordant, luego disparan Havocs y Obliterators.', 'Firing order: Lord Discordant marks first, then Havocs & Obliterators open fire.'),
      fallbackMood: 'emocionado',
    },
    {
      id: 'synergy_objective_hammer',
      chapter: 1,
      chapterTitle: chs[1],
      title: L('Sinergia 2: El Martillo sobre Objetivos', 'Synergy 2: Objective Hammer'),
      targets: [
        ...(hasUnit('legionaries') ? [unitTour('legionaries')] : []),
        centerObjTour,
        'mission-panel',
      ],
      links:
        hasUnit('legionaries') && !g.units['legionaries']?.reserve
          ? [{ from: unitTour('legionaries'), to: centerObjTour, label: L('Veterans (+reroll herir) + Raiders (+1 FP)', 'Veterans (re-roll Wounds) + Raiders (+1 AP)') }]
          : undefined,
      sync: { selectUnit: !inDeploy && hasUnit('legionaries') ? 'legionaries' : null, layers: ['obj', 'carga'], openStratagems: false },
      facts: {
        regla_raiders: L('+1 FP contra enemigos en objetivo', '+1 AP against enemies on an objective'),
        regla_legionaries: L('Veterans of the Long War: repite 1s para herir (todos si el rival pisa objetivo)', 'Veterans of the Long War: re-roll 1s to wound (all if foe is on an objective)'),
        regla_moe: L('Warp-sighted Butcher (repite impactos vs heridos) + Trophy Taker (+1 CP al matar CHARACTER)', 'Warp-sighted Butcher (re-roll hits vs wounded) + Trophy Taker (+1 CP on CHARACTER kill)'),
      },
      fallbackSpeech: L(
        'Cuando tus Legionaries con el Master of Executions cargan a un enemigo sobre un objetivo se apilan cuatro capas: +1 FP del destacamento Raiders, repetición total para herir de Veterans, repetición de impactos del Master si el blanco ya sufrió una herida previa, y +1 PM extra si ejecutas al líder rival.',
        'When your Legionaries led by Master of Executions charge onto an objective, four buffs stack: +1 AP from Raiders, full Wound re-rolls from Veterans, hit re-rolls from the Master if the target already took a wound, and +1 bonus CP when executing an enemy Leader.',
      ),
      fallbackTip: L('Ablanda con un tiro antes de cargar: activas Warp-sighted Butcher + Raiders +1 FP.', 'Chip the target first before charging: activates Warp-sighted Butcher + Raiders +1 AP.'),
      fallbackMood: 'malvado',
    },
    {
      id: 'synergy_possessed_missile',
      chapter: 1,
      chapterTitle: chs[1],
      title: L('Sinergia 3: El Misil Demoníaco (Possessed)', 'Synergy 3: Daemon Missile (Possessed)'),
      targets: [
        ...(hasUnit('possessed') ? [unitTour('possessed')] : []),
        'phase-bar',
      ],
      sync: { selectUnit: !inDeploy && hasUnit('possessed') ? 'possessed' : null, layers: ['mov', 'carga'], openStratagems: false },
      facts: {
        unidad: unitFacts(g, 'possessed'),
        lider: hasUnit('master_of_possession') ? unitFacts(g, 'master_of_possession') : undefined,
      },
      fallbackSpeech: L(
        'Tus Possessed con el Master of Possession mueven 9 pulgadas y suman +1 automático a Avanzar y Cargar. Si gastas 1 PM en Reavers’ Haste pueden cargar tras Avanzar, cruzando media mesa en un turno para soltar 20 ataques con Devastating Wounds.',
        "Your Possessed led by the Master of Possession move 9 inches and add +1 to both Advance and Charge rolls. Spend 1 CP on Reavers' Haste to charge after Advancing, rocketing across half the board to unleash 20 Devastating Wounds attacks.",
      ),
      fallbackTip: L("M9\" +1 Avance/+1 Carga + Reavers' Haste = amenaza relámpago de Turno 1-2.", "M9\" +1 Advance/+1 Charge + Reavers' Haste = Turn 1–2 missile threat."),
      fallbackMood: 'emocionado',
    },
    {
      id: 'synergy_dark_pacts',
      chapter: 2,
      chapterTitle: chs[2],
      title: L('Pactos Oscuros: cuándo Lethal y cuándo Sustained', 'Dark Pacts: Lethal vs Sustained'),
      targets: [hasUnit('legionaries') && !g.units['legionaries']?.reserve ? unitTour('legionaries') : 'board-stage', 'battle-log'],
      sync: { selectUnit: !inDeploy && hasUnit('legionaries') ? 'legionaries' : null, layers: ['alcance'], openStratagems: false },
      facts: {
        regla_pacto: profile.armyRule,
        iconos: L('Las unidades con Chaos Icon repiten el test de Liderazgo fallido del Pacto Oscuro.', 'Units with a Chaos Icon re-roll failed Dark Pact Leadership tests.'),
      },
      fallbackSpeech: L(
        'El secreto matemático de los Marines del Caos está en elegir el Pacto Oscuro correcto antes de tirar dados. Elige LETHAL HITS (6s hieren automático) cuando pegues con fuerza baja contra objetivos duros (F4 contra R8+). Elige SUSTAINED HITS 1 cuando tu fuerza iguale o supere la resistencia rival o ya repitas para herir.',
        'The math secret of Chaos Space Marines is picking the right Dark Pact before rolling. Pick LETHAL HITS (6s auto-wound) when low-Strength attacks hit high-Toughness targets (S4 into T8+). Pick SUSTAINED HITS 1 when your Strength matches or beats Toughness or you already have Wound re-rolls.',
      ),
      fallbackTip: L('Fuerza < Resistencia → Lethal Hits. Fuerza ≥ Resistencia o reroll al herir → Sustained Hits 1.', 'Strength < Toughness → Lethal Hits. Strength ≥ Toughness or Wound re-rolls → Sustained Hits 1.'),
      fallbackMood: 'pensando',
      wantQuiz: true,
      fallbackQuiz: {
        question: L(
          'Tus Legionaries (F4) golpean a un tanque de Resistencia 10 sin repetir para herir. ¿Qué Pacto Oscuro rinde más?',
          'Your Legionaries (S4) strike a Toughness 10 tank with no Wound re-rolls. Which Dark Pact deals more damage?',
        ),
        options: [
          L('Lethal Hits (los 6 al impactar saltan la tirada de herir)', 'Lethal Hits (6s to hit skip the Toughness 10 Wound roll)'),
          L('Sustained Hits 1 (sacar más dados para herir a 6+)', 'Sustained Hits 1 (more dice fishing for 6+ to wound)'),
          L('No hacer Pacto para no arriesgar Liderazgo', 'Skip Dark Pact to avoid the Leadership test'),
        ],
        correctIndex: 0,
        rightReply: L('¡Exacto, cadete! Si hieres al 6+, saltarse la tirada con Lethal Hits multiplica tu daño real contra blindados.', 'Spot on, cadet! When wounding on 6+, skipping the Wound roll via Lethal Hits multiplies output into armour.'),
        wrongReply: L('Cuidado: contra R10 hieres al 6+. Lethal Hits evita tener que sacar ese 6 para herir y hace muchísimo más daño.', 'Careful: into T10 you only wound on 6+. Lethal Hits bypasses needing a second 6 and spikes your damage.'),
      },
    },
    {
      id: 'strat_menu_overview',
      chapter: 2,
      chapterTitle: chs[2],
      title: L('El Arsenal de Estratagemas (Renegade Raiders)', 'Stratagem Arsenal (Renegade Raiders)'),
      targets: ['strat-menu', 'cp-button'],
      sync: { selectUnit: null, layers: [], openStratagems: true },
      facts: {
        pm_actuales: g.cp.P,
        estratagemas: RENEGADE_STRATAGEMS.filter((s) =>
          ['warpcharged_engines', 'rapid_ingress', 'grenades', 'reavers_haste', 'scour_and_seize', 'epic_challenge', 'opportunistic_raiders', 'unfailingly_obdurate', 'command_reroll'].includes(s.id),
        ).map((s) => ({ nombre: s.name, coste: `${s.cpCost} ${L('PM', 'CP')}`, cuando: s.whenText, efecto: s.summary })),
        mejoras: RENEGADE_ENHANCEMENTS.map((e) => ({ nombre: e.name, efecto: e.summary })),
      },
      fallbackSpeech: L(
        'He abierto tu menú real de Estratagemas. Fíjate en la diferencia entre «Usar ahora» y «Preparar»: si preparas una estratagema como Unfailingly Obdurate (-1 FP al ataque rival) o Command Re-roll, se activará automáticamente justo en el instante crítico del turno enemigo.',
        'I opened your live Stratagem menu. Notice the difference between "Use Now" and "Prepare": arming a reactive stratagem like Unfailingly Obdurate (-1 AP to enemy attacks) or Command Re-roll triggers automatically at the critical moment during the enemy turn.',
      ),
      fallbackTip: L('Prepara Unfailingly Obdurate antes de pasar turno y guarda 1 PM para Command Re-roll en cargas.', 'Arm Unfailingly Obdurate before ending your turn and keep 1 CP for Command Re-roll on charges.'),
      fallbackMood: 'emocionado',
    },
    {
      id: 'strat_key_combos',
      chapter: 2,
      chapterTitle: chs[2],
      title: L('Las 3 estratagemas que ganan partidas', '3 Game-Winning Stratagems'),
      targets: ['strat-menu'],
      sync: { selectUnit: null, layers: [], openStratagems: true },
      facts: {
        top_3: [
          L("Reavers' Haste (1 PM): permite cargar tras haber Avanzado (brutal en Possessed o Lord Discordant).", "Reavers' Haste (1 CP): lets a unit charge after Advancing (deadly on Possessed or Lord Discordant)."),
          L('Warpcharged Engines (1 PM): avance automático de +6" en vehículo/montado (Lord Discordant llega a 20").', 'Warpcharged Engines (1 CP): automatic +6" Advance on Vehicle/Mounted (Lord Discordant reaches 20").'),
          L('Opportunistic Raiders (1 PM): tras pegar en CaC, te retiras 6" gratis para esconderte en ruinas o robar un objetivo.', 'Opportunistic Raiders (1 CP): after fighting in melee, make a free 6" move to hide in ruins or flip an objective.'),
        ],
      },
      fallbackSpeech: L(
        'Grábate estas tres jugadas en la memoria, cadete: 1) Reavers’ Haste deja cargar a tus Possessed aunque hayan Avanzado. 2) Warpcharged Engines da +6 pulgadas fijas de avance al Lord Discordant para cruzar media mesa. 3) Opportunistic Raiders te permite pegar y retirarte 6 pulgadas a salvo tras el combate.',
        "Burn these three plays into your memory, cadet: 1) Reavers' Haste lets Possessed charge after Advancing. 2) Warpcharged Engines gives Lord Discordant a flat +6\" Advance to cross half the board. 3) Opportunistic Raiders lets you fight and pull back 6\" into safety afterward.",
      ),
      fallbackTip: L("Reavers' Haste (Avanzar+Cargar) · Warpcharged (+6\" Avance) · Opportunistic Raiders (pegar y huir).", "Reavers' Haste (Advance+Charge) · Warpcharged (+6\" Advance) · Opportunistic Raiders (hit & fade)."),
      fallbackMood: 'malvado',
    },
    {
      id: 'live_practice_layers',
      chapter: 3,
      chapterTitle: chs[3],
      title: L('Práctica en vivo: comprueba tu amenaza y movimiento', 'Live Practice: Check Threat & Movement'),
      targets: ['layer-bar', 'board-stage'],
      sync: { selectUnit: !inDeploy && hasUnit('lord_discordant') ? 'lord_discordant' : null, layers: ['mov', 'amenaza'], openStratagems: false },
      gate: {
        kind: 'enable_layer',
        value: 'amenaza',
        prompt: L('Pulsa «☠ Amenaza» en la barra de capas (si no está activa) o pasa el ratón por tus unidades.', 'Click "☠ Threat" on the layer bar (if inactive) or hover over your units.'),
      },
      facts: {
        capas_activas: [L('mov (verde)', 'move (green)'), L('amenaza (naranja disparo rival / rojo carga rival)', 'threat (orange enemy guns / red enemy charges)')],
      },
      fallbackSpeech: L(
        'Hora de mirar la mesa como un general veterano. Con la capa «☠ Amenaza» ves en rojo dónde te puede cargar el rival en su próximo turno y en naranja dónde tiene línea de disparo. Antes de terminar cualquier movimiento, asegúrate de no regalar una carga fácil en campo abierto.',
        'Time to read the board like a veteran general. With the "☠ Threat" layer on, red shows enemy charge reach next turn and orange shows enemy firing lanes. Before ending any move, never park in red zones without a counter-charge plan.',
      ),
      fallbackTip: L('Nunca termines tu movimiento en zona roja de amenaza sin un plan de choque.', 'Never finish a move in the red threat zone without a punch-back plan.'),
      fallbackMood: 'pensando',
      allowClickThrough: true,
    },
    {
      id: 'mistake_quiz_final',
      chapter: 3,
      chapterTitle: chs[3],
      title: L('Examen de Comisaria: a jugar con mis consejos', "Commissar's Exam: Play With My Guidance"),
      targets: ['controls-bar', 'cogitator-dock'],
      sync: { selectUnit: !inDeploy && hasUnit('legionaries') ? 'legionaries' : null, layers: ['obj'], openStratagems: false },
      facts: {
        errores_comunes: [
          L('Cargar a ciegas sin ablandar primero ni tener 1 PM para Command Re-roll.', 'Charging blindly without chipping first or keeping 1 CP for Command Re-roll.'),
          L('Sacar Deep Strike de Terminators demasiado lejos o en ángulo bloqueado.', 'Dropping Terminator Deep Strike too far away or behind blocked angles.'),
          L('Avanzar con los Havocs (pierdes el bono [HEAVY] de +1 a impactar).', 'Advancing Havocs (losing their [HEAVY] +1 to hit bonus).'),
        ],
      },
      fallbackSpeech: L(
        'Última prueba antes de jugar por tu cuenta, cadete. Cuando cierres este foco, abajo en el panel del Cogitador seguiré comentando cada fase y tirada en tiempo real con DeepSeek y voz, y puedes abrir el Tour cuando quieras desde arriba.',
        'Final check before you command solo, cadet. Once you close this spotlight, the Cogitator panel below will keep commenting on every phase and roll live with DeepSeek and voice, and you can reopen the Tour anytime from the top bar.',
      ),
      fallbackTip: L('Usa Deshacer (Ctrl+Z) para experimentar líneas y consúltame abajo en cada fase.', 'Use Undo (Ctrl+Z) to test lines and consult me below every phase.'),
      fallbackMood: 'feliz',
      wantQuiz: true,
      fallbackQuiz: {
        question: L(
          'Turno 1: tus Havocs tienen buena línea de tiro desde una ruina, pero quieres moverlos 2" por costumbre. ¿Qué pierdes si los mueves?',
          'Turn 1: your Havocs already have a clear lane from ruins, yet you move them 2" out of habit. What do you lose?',
        ),
        options: [
          L('El bono [HEAVY] de +1 a impactar con todas sus armas pesadas', 'The [HEAVY] +1 to hit bonus across all their heavy weapons'),
          L('No pierdes nada porque Renegade Raiders tiene [ASSAULT]', 'Nothing, because Renegade Raiders gives [ASSAULT]'),
          L('Pierdes la capacidad de usar Pactos Oscuros', 'You lose the ability to use Dark Pacts'),
        ],
        correctIndex: 0,
        rightReply: L('¡Sobresaliente, cadete! Si una unidad con [HEAVY] se queda quieta suma +1 a impactar. Con Havocs, quieto = letal.', 'Top marks, cadet! Remaining stationary grants [HEAVY] +1 to hit. With Havocs, still = lethal.'),
        wrongReply: L('Error táctico: [ASSAULT] te deja disparar tras Avanzar, pero [HEAVY] solo da +1 a impactar si la unidad NO movió en ese turno.', 'Tactical blunder: [ASSAULT] lets you shoot after Advancing, but [HEAVY] only gives +1 to hit if the unit Remained Stationary.'),
      },
    },
  ];

  return steps;
}

const LESSON_CACHE = new Map<string, GeneratedTourLesson>();
const BRIEFING_CACHE = new Map<string, UnitBriefingLesson>();

export function clearTourLessonCache() {
  LESSON_CACHE.clear();
  BRIEFING_CACHE.clear();
}

export function getUnitBriefingFallback(unitId: string): UnitBriefingLesson {
  const tpl = FRIENDLY_TEMPLATES[unitId] ?? ANARCHIST_WIND_UNITS.find((u) => u.id === unitId);
  const synergies = unitSynergies(unitId);
  const rulesText = (tpl?.specialRules ?? []).map((r) => `${r.name}: ${r.summary}`).join(' ');
  const firstCombo = tpl?.tacticalCombos?.[0] ?? '';
  const speech = tpl
    ? `${tpl.name}, ${tpl.role} (${tpl.points} ${L('puntos', 'pts')}). ${tpl.dossierQuote.replace(/[«»""]/g, '')} ${rulesText} ${firstCombo}`.trim()
    : L('Unidad lista para el despliegue.', 'Unit ready for deployment.');
  return {
    speech,
    tip: firstCombo || tpl?.specialRules?.[0]?.summary || tpl?.role || L('Revisa su Datasheet antes de desplegar.', 'Review its Datasheet before deploying.'),
    mood: unitId === 'lord_discordant' || unitId === 'possessed' ? 'malvado' : unitId === 'havocs' ? 'pensando' : 'emocionado',
    synergies,
    fromAi: false,
  };
}

export async function generateUnitBriefingLesson(
  unitId: string,
  g: Game,
  profile: ArmyTutorialProfile,
  signal?: AbortSignal,
): Promise<UnitBriefingLesson> {
  const lang = getLang();
  const key = `${lang}:${profile.id}:briefing:${unitId}`;
  const cached = BRIEFING_CACHE.get(key);
  if (cached) return cached;

  const fallback = getUnitBriefingFallback(unitId);
  const facts = unitFacts(g, unitId);

  const system = L(
    `${getBaseCogitatorPrompt()}
Estás dirigiendo la FASE DE INSPECCIÓN DEL EJÉRCITO antes del despliegue para el ejército "${profile.name}" (${profile.detachment}).
El jugador tiene delante la foto de la unidad y su Datasheet completa.
REGLAS ESTRICTAS:
- Usa EXCLUSIVAMENTE los datos del JSON de entrada. No inventes reglas, stats ni distancias.
- Explica qué papel táctico cumple esta unidad en la batalla, sus habilidades especiales y cómo encaja con las sinergias de tus otras unidades (${profile.unitIds.join(', ')}).
- Tono de comisaria del Caos en español de España: claro, directo, instructivo y memorable.
- Longitud de "speech": entre 70 y 125 palabras, texto limpio para voz en Amazon Polly (sin markdown, emojis ni IDs técnicos).
- Responde SOLO con JSON válido:
{"speech":"...","tip":"consejo clave en 1 frase corta (máx 110 caracteres)","mood":"feliz|emocionado|pensando|preocupado|malvado"}`,
    `${getBaseCogitatorPrompt()}
You are leading the ARMY INSPECTION PHASE before deployment for "${profile.name}" (${profile.detachment}).
The player is looking at the unit's portrait and full Datasheet.
STRICT RULES:
- Use ONLY the input JSON data. Never invent rules, stats, or distances.
- Explain this unit's battlefield role, special abilities, and how it synergizes with the rest of your force (${profile.unitIds.join(', ')}).
- Voice: Chaos commissar in crisp English — clear, direct, instructive, memorable.
- Length of "speech": 70 to 125 words, clean plain text for text-to-speech (no markdown, emojis, or technical IDs).
- Reply ONLY with valid JSON:
{"speech":"...","tip":"key tip in 1 short sentence (max 110 chars)","mood":"feliz|emocionado|pensando|preocupado|malvado"}`,
  );

  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system,
        user: JSON.stringify({
          ejercito: profile.name,
          destacamento: profile.detachment,
          regla_ejercito: profile.armyRule,
          regla_destacamento: profile.detachmentRule,
          unidad: facts,
          sinergias_conocidas: fallback.synergies,
        }),
        max: 750,
      }),
      signal,
    });
    if (!r.ok) return fallback;
    const data = (await r.json()) as { content?: string };
    if (!data.content) return fallback;
    const parsed = JSON.parse(data.content) as {
      speech?: unknown;
      tip?: unknown;
      mood?: unknown;
    };
    const moods: Mood[] = ['feliz', 'emocionado', 'pensando', 'preocupado', 'malvado'];
    const out: UnitBriefingLesson = {
      speech: typeof parsed.speech === 'string' && parsed.speech.trim().length > 20 ? parsed.speech.trim() : fallback.speech,
      tip: typeof parsed.tip === 'string' && parsed.tip.trim().length > 4 ? parsed.tip.trim().slice(0, 140) : fallback.tip,
      mood: moods.includes(parsed.mood as Mood) ? (parsed.mood as Mood) : fallback.mood,
      synergies: fallback.synergies,
      fromAi: true,
    };
    BRIEFING_CACHE.set(key, out);
    return out;
  } catch {
    return fallback;
  }
}

export async function askUnitBriefingQuestion(
  question: string,
  unitId: string,
  g: Game,
  profile: ArmyTutorialProfile,
  history: { role: 'user' | 'assistant'; content: string }[],
  onChunk?: (text: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const facts = unitFacts(g, unitId);
  const system = L(
    `${getBaseCogitatorPrompt()}
Estás en la fase de inspección previa al despliegue enseñando la unidad "${facts.nombre}" del ejército "${profile.name}" (${profile.detachment}).
Datos exactos de la unidad: ${JSON.stringify(facts)}
Regla del ejército: ${profile.armyRule}
Regla del destacamento: ${profile.detachmentRule}
Responde la pregunta del cadete en español de España, de forma práctica y clara (50–120 palabras), sin inventar reglas ni cifras. Texto limpio para lectura y voz.`,
    `${getBaseCogitatorPrompt()}
You are in the pre-deployment army inspection briefing teaching the unit "${facts.nombre}" from "${profile.name}" (${profile.detachment}).
Exact unit data: ${JSON.stringify(facts)}
Army rule: ${profile.armyRule}
Detachment rule: ${profile.detachmentRule}
Answer the cadet's question in English, practically and clearly (50–120 words), without inventing rules or numbers. Clean text for reading and speech.`,
  );

  const messages = [...history.slice(-8), { role: 'user' as const, content: question }];
  const r = await fetch('/api/cogitador', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system, messages, json: false, stream: true, max: 600 }),
    signal,
  });
  if (!r.ok) {
    const err = (await r.json().catch(() => ({}))) as { error?: string };
    throw new Error(err.error ?? `Error ${r.status}`);
  }
  const ct = r.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) {
    const j = (await r.json()) as { content?: string; error?: string };
    if (!j.content) throw new Error(j.error ?? L('Sin respuesta', 'No response'));
    return j.content.trim();
  }
  const reader = r.body?.getReader();
  if (!reader) return (await r.text()).trim();
  const dec = new TextDecoder();
  let acc = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    acc += dec.decode(value, { stream: true });
    onChunk?.(acc);
  }
  return acc.trim();
}

export async function generateTourLesson(
  step: TourStepDef,
  g: Game,
  profile: ArmyTutorialProfile,
  signal?: AbortSignal,
): Promise<GeneratedTourLesson> {
  const lang = getLang();
  const cacheKey = `${lang}:${profile.id}:${step.id}:${g.round}:${g.phase}`;
  const cached = LESSON_CACHE.get(cacheKey);
  if (cached) return cached;

  const fallback: GeneratedTourLesson = {
    speech: step.fallbackSpeech,
    tip: step.fallbackTip,
    mood: step.fallbackMood,
    quiz: step.fallbackQuiz,
    fromAi: false,
  };

  const system = L(
    `${getBaseCogitatorPrompt()}
Estás dirigiendo un TUTORIAL INTERACTIVO EN VIVO sobre la interfaz real de la partida (focos que oscurecen el resto de la pantalla).
Estás enseñando al cadete a jugar a Warhammer 40.000 (11ª edición) usando el ejército "${profile.name}" (Destacamento: ${profile.detachment}).
REGLAS ESTRICTAS:
- Usa EXCLUSIVAMENTE los datos del JSON de entrada. No inventes reglas, stats ni distancias.
- Explica el tema de este paso ("${step.title}") de forma clara, didáctica, memorable y con tu tono de comisaria del Caos en español de España.
- Sé concreta: menciona números, palabras clave entre corchetes ([ASSAULT], [HEAVY], [PRECISION], [DEVASTATING WOUNDS]) y cómo usar lo que está iluminado en pantalla.
- Longitud de "speech": entre 75 y 135 palabras (ideal para leerse en voz alta con Amazon Polly sin hacerse eterno). Sin markdown pesado, sin emojis, sin corchetes raros ni nombres internos de IDs.
- Responde SOLO con JSON válido:
{"speech":"...","tip":"resumen táctico en 1 frase corta (máx 110 caracteres)","mood":"feliz|emocionado|pensando|preocupado|malvado"${
      step.wantQuiz
        ? ',"quiz":{"question":"pregunta táctica breve","options":["opción A","opción B","opción C"],"correctIndex":0,"rightReply":"reacción breve si acierta","wrongReply":"corrección breve si falla"}'
        : ''
    }}`,
    `${getBaseCogitatorPrompt()}
You are leading a LIVE INTERACTIVE TUTORIAL over the real battle interface (spotlights dimming the rest of the screen).
You are teaching the cadet to play Warhammer 40,000 (11th Edition) using "${profile.name}" (Detachment: ${profile.detachment}).
STRICT RULES:
- Use ONLY the input JSON data. Never invent rules, stats, or distances.
- Explain this step's topic ("${step.title}") clearly, instructively, memorably, in your Chaos commissar persona in English.
- Be concrete: mention numbers, bracketed keywords ([ASSAULT], [HEAVY], [PRECISION], [DEVASTATING WOUNDS]), and how to use what is highlighted on screen.
- Length of "speech": 75 to 135 words (ideal length for Amazon Polly speech synthesis). No heavy markdown, emojis, weird brackets, or internal IDs.
- Reply ONLY with valid JSON:
{"speech":"...","tip":"tactical summary in 1 short sentence (max 110 chars)","mood":"feliz|emocionado|pensando|preocupado|malvado"${
      step.wantQuiz
        ? ',"quiz":{"question":"brief tactical question","options":["option A","option B","option C"],"correctIndex":0,"rightReply":"brief reaction if right","wrongReply":"brief correction if wrong"}'
        : ''
    }}`,
  );

  try {
    const r = await fetch('/api/cogitador', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system,
        user: JSON.stringify({
          paso: step.title,
          capitulo: step.chapterTitle,
          ejercito: profile.name,
          destacamento: profile.detachment,
          datos_exactos: step.facts,
          guia_base: step.fallbackSpeech,
        }),
        max: 900,
      }),
      signal,
    });
    if (!r.ok) return fallback;
    const data = (await r.json()) as { content?: string };
    if (!data.content) return fallback;
    const parsed = JSON.parse(data.content) as {
      speech?: unknown;
      tip?: unknown;
      mood?: unknown;
      quiz?: {
        question?: unknown;
        options?: unknown;
        correctIndex?: unknown;
        rightReply?: unknown;
        wrongReply?: unknown;
      };
    };
    const speech = typeof parsed.speech === 'string' && parsed.speech.trim().length > 20 ? parsed.speech.trim() : fallback.speech;
    const tip = typeof parsed.tip === 'string' && parsed.tip.trim().length > 4 ? parsed.tip.trim().slice(0, 140) : fallback.tip;
    const moods: Mood[] = ['feliz', 'emocionado', 'pensando', 'preocupado', 'malvado'];
    const mood = moods.includes(parsed.mood as Mood) ? (parsed.mood as Mood) : fallback.mood;

    let quiz = fallback.quiz;
    if (
      step.wantQuiz &&
      parsed.quiz &&
      typeof parsed.quiz.question === 'string' &&
      Array.isArray(parsed.quiz.options) &&
      parsed.quiz.options.length >= 2 &&
      typeof parsed.quiz.correctIndex === 'number'
    ) {
      const opts = parsed.quiz.options.filter((o): o is string => typeof o === 'string').slice(0, 4);
      const ci = Math.max(0, Math.min(opts.length - 1, Math.floor(parsed.quiz.correctIndex)));
      if (opts.length >= 2) {
        quiz = {
          question: parsed.quiz.question.trim(),
          options: opts,
          correctIndex: ci,
          rightReply: typeof parsed.quiz.rightReply === 'string' ? parsed.quiz.rightReply.trim() : fallback.quiz?.rightReply ?? L('¡Correcto, cadete!', 'Correct, cadet!'),
          wrongReply: typeof parsed.quiz.wrongReply === 'string' ? parsed.quiz.wrongReply.trim() : fallback.quiz?.wrongReply ?? L('Revisa ese detalle en la hoja de unidad.', 'Check that detail on the unit datasheet.'),
        };
      }
    }

    const out: GeneratedTourLesson = { speech, tip, mood, quiz, fromAi: true };
    LESSON_CACHE.set(cacheKey, out);
    return out;
  } catch {
    return fallback;
  }
}

export async function askTourQuestion(
  question: string,
  step: TourStepDef,
  g: Game,
  profile: ArmyTutorialProfile,
  history: { role: 'user' | 'assistant'; content: string }[],
  onChunk?: (text: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const system = L(
    `${getBaseCogitatorPrompt()}
Estás en medio de un tutorial interactivo sobre la partida real enseñando al cadete a jugar con "${profile.name}" (${profile.detachment}).
Paso actual del tutorial: "${step.title}" (${step.chapterTitle}).
Datos exactos de este paso: ${JSON.stringify(step.facts)}
Estado breve de la mesa: Ronda ${g.round}/5, Fase ${PHASE_NAME[g.phase] ?? g.phase}, PM tuyos ${g.cp.P}.
Responde la duda del cadete en español de España, de forma clara, práctica y directa (entre 50 y 130 palabras), sin inventar reglas ni números. Texto limpio para leer y narrar por voz.`,
    `${getBaseCogitatorPrompt()}
You are in the middle of an interactive live-game tutorial teaching the cadet to play "${profile.name}" (${profile.detachment}).
Current tutorial step: "${step.title}" (${step.chapterTitle}).
Exact data for this step: ${JSON.stringify(step.facts)}
Quick board state: Round ${g.round}/5, Phase ${PHASE_NAME[g.phase] ?? g.phase}, your CP ${g.cp.P}.
Answer the cadet's question in English, clearly, practically, and directly (50–130 words), without inventing rules or numbers. Clean text for reading and speech.`,
  );

  const messages = [
    ...history.slice(-8),
    { role: 'user' as const, content: question },
  ];

  const r = await fetch('/api/cogitador', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ system, messages, json: false, stream: true, max: 650 }),
    signal,
  });

  if (!r.ok) {
    const err = await r.json().catch(() => ({})) as { error?: string };
    throw new Error(err.error ?? `Error ${r.status}`);
  }

  const ct = r.headers.get('content-type') ?? '';
  if (ct.includes('application/json')) {
    const j = (await r.json()) as { content?: string; error?: string };
    if (!j.content) throw new Error(j.error ?? L('Sin respuesta', 'No response'));
    return j.content.trim();
  }

  const reader = r.body?.getReader();
  if (!reader) return (await r.text()).trim();
  const dec = new TextDecoder();
  let acc = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    acc += dec.decode(value, { stream: true });
    onChunk?.(acc);
  }
  return acc.trim();
}
