// ⚔ PLANES DE MISIÓN: cada tipo de misión tiene sus propias decisiones antes de lanzarla (cómo abordar, cómo asaltar,
// cómo saquear…). Cambian la batalla (bendiciones del motor, una unidad enemiga más o menos) y la campaña (botín,
// Amenaza, Pureza). Si manda Circe, el plan son también sus órdenes. Todo entra por BattleConfig: repeticiones idénticas.
import type { Kind, Res } from './cruzada';

type Bag = Partial<Record<Res, number>>;

export interface Plan {
  id: string;
  name: string;
  text: string;
  cost?: Bag;
  boons?: string[]; // claves del motor (k+, t+, n+, s+, …)
  dropFoe?: boolean; // el enemigo más fuerte no llega a la batalla
  addFoe?: boolean; // llega uno más
  loot?: number; // multiplicador del botín
  threat?: number; // Amenaza extra al terminar
  pureza?: number; // Pureza Anarquista
  drawWins?: boolean; // con empate también se cumple el objetivo
  needs?: string; // unidad que debe ir en la fuerza
  orders: string; // lo que se le dice a Circe si dirige ella
}

const P = (p: Plan) => p;

export const PLANS: Record<Kind, Plan[]> = {
  raid: [
    P({ id: 'rapido', name: 'Abordaje rápido', text: 'Entrar, coger lo que se pueda y salir.', orders: 'Abordaje rápido: gana la partida sin arriesgar unidades valiosas.' }),
    P({
      id: 'sigilo',
      name: 'Abordaje sigiloso',
      text: 'Os coláis por la esclusa de popa: la unidad más fuerte de la escolta no llega a tiempo. Botín ×0,8, Amenaza −2.',
      dropFoe: true,
      loot: 0.8,
      threat: -2,
      orders: 'Abordaje sigiloso: el enemigo está disperso, golpea sus unidades una a una.',
    }),
    P({
      id: 'motores',
      name: 'Inutilizar los motores',
      text: 'Cargas de demolición en los motores: el carguero no escapa y se vacía entero. Botín ×1,5.',
      cost: { explosivos: 6 },
      loot: 1.5,
      orders: 'Los motores están saboteados: controla el objetivo del enemigo para vaciar las bodegas.',
    }),
    P({
      id: 'brutal',
      name: 'Abordaje a sangre y fuego',
      text: 'Que lo oiga todo el sector. +1 a las cargas, botín ×1,2, Amenaza +3.',
      boons: ['k+'],
      loot: 1.2,
      threat: 3,
      orders: 'Abordaje brutal: carga sin piedad, cuanto antes al cuerpo a cuerpo.',
    }),
  ],
  skirmish: [
    P({ id: 'golpe', name: 'Golpear y retirarse', text: 'Fogueo para los novatos.', orders: 'Escaramuza: mata lo que puedas y conserva a los tuyos.' }),
    P({ id: 'emboscada', name: 'Emboscada', text: 'Esperáis en las ruinas: empiezas con +1 PM.', boons: ['t+'], orders: 'Emboscada preparada: dispara primero y deja que vengan a ti.' }),
    P({ id: 'botin', name: 'Requisar suministros', text: 'Más botín (×1,5), pero hacéis más ruido (Amenaza +2).', loot: 1.5, threat: 2, orders: 'Requisa: controla objetivos tanto como puedas.' }),
  ],
  sack: [
    P({ id: 'rapido', name: 'Golpe rápido', text: 'Solo el almacén del diezmo. Botín ×0,7, Amenaza −3.', loot: 0.7, threat: -3, orders: 'Golpe rápido: asegura el almacén y no te expongas.' }),
    P({
      id: 'total',
      name: 'Saqueo total',
      text: 'Todo lo que se pueda cargar. Botín ×1,5, Pureza −3, Amenaza +4.',
      loot: 1.5,
      pureza: -3,
      threat: 4,
      orders: 'Saqueo total: arrasa la guarnición entera.',
    }),
    P({
      id: 'reparto',
      name: 'Repartir con el pueblo',
      text: 'Abrís los almacenes a la población. Botín ×0,5, Pureza +4 y el descontento del mundo sube.',
      loot: 0.5,
      pureza: 4,
      orders: 'Expropiación popular: protege a los civiles, controla objetivos.',
    }),
  ],
  groundDef: [
    P({ id: 'asalto', name: 'Asalto a los búnkeres', text: 'A la vieja usanza.', orders: 'Destruye la guarnición de los búnkeres.' }),
    P({
      id: 'demolicion',
      name: 'Cargas de demolición',
      text: 'Con empate también caen los búnkeres.',
      cost: { explosivos: 6 },
      drawWins: true,
      orders: 'Llevas cargas: basta con no perder; aguanta los objetivos.',
    }),
    P({
      id: 'distraccion',
      name: 'Maniobra de distracción',
      text: 'Un ataque falso al otro lado: la unidad más fuerte no llega. Amenaza +2.',
      dropFoe: true,
      threat: 2,
      orders: 'El grueso enemigo está distraído: golpea rápido.',
    }),
  ],
  airDef: [
    P({ id: 'asalto', name: 'Asalto a las baterías', text: 'A la vieja usanza.', orders: 'Destruye las baterías antiaéreas.' }),
    P({ id: 'demolicion', name: 'Cargas de demolición', text: 'Con empate también caen las baterías.', cost: { explosivos: 6 }, drawWins: true, orders: 'Llevas cargas: basta con no perder.' }),
    P({
      id: 'circe',
      name: 'Pirateo de Circe',
      text: 'Circe confunde sus sistemas: empiezas con +1 PM.',
      boons: ['t+'],
      needs: 'havocs',
      orders: 'Has pirateado sus sistemas: aprovecha la confusión del primer turno.',
    }),
  ],
  assault: [
    P({ id: 'frontal', name: 'Asalto frontal', text: 'Por las brechas abiertas.', orders: 'Asalto planetario: toma el bastión.' }),
    P({
      id: 'alcantarillas',
      name: 'Por las alcantarillas',
      text: 'Aparecéis donde no os esperan: empiezas con +1 PM.',
      boons: ['t+'],
      orders: 'Entras por las alcantarillas: rodea y ataca por donde no esperan.',
    }),
    P({
      id: 'ola',
      name: 'Ola popular',
      text: 'Las Brigadas del Alba Roja van delante: +1 OC a toda tu fuerza.',
      boons: ['n+'],
      needs: 'cultists',
      orders: 'Ola popular: inunda los objetivos con tus tropas.',
    }),
    P({ id: 'terror', name: 'Asalto de terror', text: '+1 a las cargas; tras la conquista, Pureza −3.', boons: ['k+'], pureza: -3, orders: 'Asalto de terror: carga sin piedad.' }),
  ],
  claim: [
    P({ id: 'colonos', name: 'Desembarco de colonos', text: 'Los colonos llegan detrás de vosotros.', orders: 'Limpia a los carroñeros orkos.' }),
    P({
      id: 'escolta',
      name: 'Escolta reforzada',
      text: 'Más comida para el viaje: empiezas con +1 PM.',
      cost: { alimentos: 5 },
      boons: ['t+'],
      orders: 'Limpia a los carroñeros orkos sin perder a nadie.',
    }),
  ],
  defense: [
    P({ id: 'aguantar', name: 'Aguantar la línea', text: 'Cada calle, cada casa.', orders: 'Defiende tu mundo: aguanta los objetivos.' }),
    P({ id: 'trincheras', name: 'Trincheras del pueblo', text: 'La población cava con vosotros: +1 OC.', boons: ['n+'], orders: 'Trincheras: no cedas ni un objetivo.' }),
    P({ id: 'nocturno', name: 'Contraataque nocturno', text: 'Golpeáis antes de que formen: +1 a las cargas.', boons: ['k+'], orders: 'Contraataque: carga antes de que se organicen.' }),
  ],
  laststand: [
    P({
      id: 'hombro',
      name: 'Hombro con hombro',
      text: 'Todos en la asamblea, cubriéndoos unos a otros.',
      orders: 'La Última Resistencia: NO SE GANA POR PUNTOS, se gana estando vivos al final de la ronda 5. Conserva tus unidades, cúbrete, que no te aniquilen.',
    }),
    P({
      id: 'trincheras',
      name: 'Trincheras del pueblo',
      text: 'Toda la población cava con vosotros: +1 OC.',
      boons: ['n+'],
      orders: 'Resistencia en trincheras: aguanta y que no os aniquilen; los orkos llegarán.',
    }),
    P({
      id: 'arsenal',
      name: 'Abrir el arsenal',
      text: 'Todo lo que queda, repartido: empiezas con +1 PM.',
      cost: { armas: 10, explosivos: 10 },
      boons: ['t+'],
      orders: 'Arsenal abierto: castiga a quien se acerque, pero lo importante es seguir vivos.',
    }),
    P({
      id: 'furia',
      name: 'Morir matando',
      text: 'Si caemos, que lo recuerden: +1 a las cargas.',
      boons: ['k+'],
      orders: 'Morir matando: carga contra quien amenace la asamblea, pero lo que cuenta es que quede alguien en pie.',
    }),
  ],
  assassinate: [
    P({ id: 'golpe', name: 'Golpe directo', text: 'A por la cabeza.', orders: 'Asesinato: mata al señor de la guerra enemigo aunque pierdas la partida.' }),
    P({
      id: 'infiltracion',
      name: 'Infiltración',
      text: 'Sobornáis a un centinela: uno de los guardaespaldas no llega.',
      cost: { oro: 10 },
      dropFoe: true,
      orders: 'Infiltración: su escolta está incompleta, ve directo a por el líder.',
    }),
    P({
      id: 'duelo',
      name: 'Desafío de campeones',
      text: 'Un reto público: +1 a las cargas, pero el sector entero lo sabrá (Amenaza +4).',
      boons: ['k+'],
      threat: 4,
      orders: 'Duelo: lleva a tu mejor unidad de cuerpo a cuerpo contra el líder.',
    }),
  ],
};

export const planOf = (kind: Kind, id?: string) => PLANS[kind].find((p) => p.id === id) ?? PLANS[kind][0];
