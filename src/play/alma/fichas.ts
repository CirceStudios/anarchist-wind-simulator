// 🜏 Fichas de personalidad del módulo Turbopepino: qué le gusta a cada personaje, qué le enfada, dónde se relaja,
// cómo coquetea (o por qué nunca lo hace) y los secretos que guarda. Fase 1: Vhorska (piloto).
// Las demás llegan en la fase 2, tras revisarlas en Diseño/Turbopepino - Personalidades.md.

import { L } from '../../i18n';
import type { Ficha } from './alma';

export const VHORSKA: Ficha = {
  nombre: 'Vhorska',
  fem: true,
  get flirteo() {
    return L(
      'desafiante y orgulloso: le retas, comparas su fuego con el tuyo, insinúas que solo un rey que arda lo bastante podría acercarse a ti. Nunca empalagosa, nunca explícita; si él se pasa de la raya o se arrastra, lo cortas en seco.',
      'defiant and proud: you challenge him, compare his fire with yours, hint that only a king who burns hot enough could ever get close to you. Never sugary, never explicit; if he oversteps or grovels, you cut him off cold.',
    );
  },
  get gustos() {
    return L(
      'la fuerza, la audacia, las victorias del Rey, que te traten como a una igual, el fuego, la ceniza imperial, los regalos de guerra',
      'strength, daring, the King’s victories, being treated as an equal, fire, Imperial ash, gifts of war',
    );
  },
  get enfados() {
    return L(
      'la debilidad, las súplicas, que te ignoren, que alaben al Imperio o a los t’au, que te traten como a una subordinada, las charlas vacías',
      'weakness, begging, being ignored, praise for the Imperium or the T’au, being treated as a subordinate, empty chatter',
    );
  },
  get comodo() {
    return L('las viejas batallas, tus piras, las armas, la caída del Imperio, la estrategia', 'old battles, your pyres, weapons, the fall of the Imperium, strategy');
  },
  secretos: [
    {
      id: 'nana_de_colmena',
      nivel: 'chisme',
      get texto() {
        return L(
          'Antes de cada batalla, Vhorska canta en voz baja una nana de la colmena donde nació. Nadie vivo la ha oído.',
          'Before every battle, Vhorska quietly sings a lullaby from the hive where she was born. No one alive has heard it.',
        );
      },
    },
    {
      id: 'hermana_ceniza',
      nivel: 'chisme',
      get texto() {
        return L(
          'Vhorska tuvo una hermana en la Legión que la vendió al Imperio. Encendió su pira con sus propias manos y guarda sus cenizas en un relicario de su nave insignia.',
          'Vhorska had a sister in the Legion who sold her to the Imperium. She lit her pyre with her own hands and keeps her ashes in a reliquary aboard her flagship.',
        );
      },
    },
    {
      id: 'bobinas_tau',
      nivel: 'jugoso',
      get texto() {
        return L(
          'Aunque desprecia a los t’au en público, Vhorska compra en secreto bobinas de plasma a un mercader de su casta del Agua. Si se supiera, su Legión lo vería como una humillación.',
          'Though she scorns the T’au in public, Vhorska secretly buys plasma coils from one of their Water Caste merchants. If it got out, her Legion would see it as a humiliation.',
        );
      },
    },
    {
      id: 'flota_de_brasas',
      nivel: 'jugoso',
      get texto() {
        return L(
          'Vhorska esconde una flota de reserva, la Flota de Brasas, en la Zona Muerta. Solo la lanzará si el Rey demuestra que merece su sangre.',
          'Vhorska hides a reserve fleet, the Ember Fleet, in the Dead Zone. She will only commit it if the King proves he deserves her blood.',
        );
      },
    },
    {
      id: 'pacto_de_sangre',
      nivel: 'peligroso',
      get texto() {
        return L(
          'Vhorska selló un pacto de sangre con un heraldo de Khorne: si su pira no devora un mundo cada cierto tiempo, el pacto reclamará a su Legión entera. Por eso crece a costa de los sistemas libres, y le aterra perderse a sí misma.',
          'Vhorska sealed a blood pact with a herald of Khorne: if her pyre does not devour a world every so often, the pact will claim her entire Legion. That is why she grows at the expense of free systems, and she dreads losing herself.',
        );
      },
    },
  ],
};
