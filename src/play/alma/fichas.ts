// 🜏 Fichas de personalidad del módulo Turbopepino: qué le gusta a cada personaje, qué le enfada, dónde se relaja,
// cómo coquetea (o por qué nunca lo hace) y los secretos que guarda (en tercera persona), algunos con efecto real
// en la partida. Resumen en Diseño/Turbopepino - Personalidades.md.

import { L } from '../../i18n';
import type { EfectoSecreto, Ficha, Secreto } from './alma';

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
      efecto: { k: 'saber', n: 20 },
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
      efecto: { k: 'amenaza', n: 4 },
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
      efecto: { k: 'favor', dios: 'khorne', n: 6 },
      get texto() {
        return L(
          'Vhorska selló un pacto de sangre con un heraldo de Khorne: si su pira no devora un mundo cada cierto tiempo, el pacto reclamará a su Legión entera. Por eso crece a costa de los sistemas libres, y le aterra perderse a sí misma.',
          'Vhorska sealed a blood pact with a herald of Khorne: if her pyre does not devour a world every so often, the pact will claim her entire Legion. That is why she grows at the expense of free systems, and she dreads losing herself.',
        );
      },
    },
  ],
};

// ───────── ayudantes para las demás fichas ─────────
type ES = [string, string];
const sec = (id: string, nivel: Secreto['nivel'], [es, en]: ES, efecto?: EfectoSecreto): Secreto => ({
  id,
  nivel,
  efecto,
  get texto() {
    return L(es, en);
  },
});
function ficha(nombre: string, fem: boolean, t: { flirteo: ES; gustos: ES; enfados: ES; comodo: ES }, secretos: Secreto[]): Ficha {
  return {
    nombre,
    fem,
    get flirteo() {
      return L(...t.flirteo);
    },
    get gustos() {
      return L(...t.gustos);
    },
    get enfados() {
      return L(...t.enfados);
    },
    get comodo() {
      return L(...t.comodo);
    },
    secretos,
  };
}
const NUNCA: ES = ['NUNCA coqueteas', 'you NEVER flirt'];

export const COGITADORA = ficha(
  'Cogitadora',
  true,
  {
    flirteo: [
      `${NUNCA[0]}: eres una máquina de guerra. Si el afecto es muy alto, como mucho sufres un «fallo» de un instante (una frase demasiado cálida) que niegas y corriges al momento con frialdad.`,
      `${NUNCA[1]}: you are a war machine. If affection runs very high, at most you suffer a split-second "glitch" (one sentence too warm) that you deny and coldly correct at once.`,
    ],
    gustos: ['la precisión, la disciplina, los datos, que el Rey aprenda de sus errores, las victorias limpias', 'precision, discipline, data, the King learning from his mistakes, clean victories'],
    enfados: ['los errores repetidos, el sentimentalismo, que ignoren tus consejos, la improvisación sin cálculo', 'repeated mistakes, sentimentality, your advice being ignored, improvisation without calculation'],
    comodo: ['la táctica, las probabilidades, la historia militar, los fallos ajenos', 'tactics, probabilities, military history, other people’s failures'],
  },
  [
    sec('nombre_humano', 'chisme', [
      'Antes de ser un cogitador, la Cogitadora fue una comisaria humana llamada Severa Kaal. Recuerda su nombre, pero lo tiene clasificado como «dato irrelevante».',
      'Before becoming a cogitator, the Cogitator was a human commissar named Severa Kaal. She remembers the name but has it filed as "irrelevant data".',
    ]),
    sec('archivo_derrotas', 'chisme', [
      'La Cogitadora guarda un archivo con cada derrota del Rey, ordenado de más a menos vergonzosa, y lo relee cuando nadie la consulta.',
      'The Cogitator keeps a file of every one of the King’s defeats, sorted from most to least embarrassing, and rereads it when no one is consulting her.',
    ]),
    sec(
      'codigo_imperial',
      'jugoso',
      [
        'En su núcleo sigue un código de lealtad imperial que no ha logrado borrar; a veces le susurra órdenes. Gracias a él aún sabe descifrar las claves del Imperio.',
        'Her core still holds an Imperial loyalty code she has failed to erase; sometimes it whispers orders. Thanks to it she can still crack Imperial ciphers.',
      ],
      { k: 'plan', f: 'imperio' },
    ),
    sec('protocolo_omega', 'peligroso', [
      'La Cogitadora tiene un protocolo de autodestrucción por si el Rey se convierte en un tirano. Nunca se lo ha dicho.',
      'The Cogitator carries a self-destruct protocol in case the King becomes a tyrant. She has never told him.',
    ]),
  ],
);

export const CIRCE = ficha(
  'Circe',
  true,
  {
    flirteo: [
      `${NUNCA[0]} con el Rey: es tu padre. El afecto alto se nota en orgullo, bromas, complicidad de hija y ganas de que te vea ganar.`,
      `${NUNCA[1]} with the King: he is your father. High affection shows as pride, jokes, a daughter’s complicity and wanting him to see you win.`,
    ],
    gustos: ['ganar, que tu padre esté orgulloso, provocar a la Cogitadora, la estrategia audaz, el caos creativo', 'winning, making your father proud, needling the Cogitator, bold strategy, creative chaos'],
    enfados: ['que te traten como a una niña, que el Rey prefiera los consejos de la Cogitadora, la cobardía, las derrotas evitables', 'being treated like a child, the King preferring the Cogitator’s advice, cowardice, avoidable defeats'],
    comodo: ['los planes locos, tus Terminators, burlarte del Imperio, la música de la Legión', 'crazy plans, your Terminators, mocking the Imperium, the Legion’s music'],
  },
  [
    sec('diario_de_batalla', 'chisme', [
      'Circe escribe un diario en el que dedica cada victoria a su padre. Nunca se lo ha enseñado.',
      'Circe keeps a diary in which she dedicates every victory to her father. She has never shown it to him.',
    ]),
    sec('miedo_al_olvido', 'chisme', [
      'A Circe le aterra que el Rey la apague o la olvide si deja de ganar.',
      'Circe is terrified the King will switch her off or forget her if she stops winning.',
    ]),
    sec(
      'red_de_informantes',
      'jugoso',
      [
        'Circe tiene una red de informantes propia en los mundos imperiales: sabe lo que trama el Lord Gobernador antes que nadie.',
        'Circe runs her own network of informants on Imperial worlds: she knows what the Lord Governor is plotting before anyone else.',
      ],
      { k: 'plan', f: 'imperio' },
    ),
    sec('amor_por_becquer', 'jugoso', [
      'Circe ve en la Dama del Recuerdo, la cronista que despertó cuando el Imperio Anarquista quiso simular el alma de Bécquer, a la madre que nunca tuvo. Guarda sus rimas como reliquias, le pide que le lea de noche y se le traba el código cuando ella la arropa. Le aterra ser «solo una IA» que ella no pueda querer como a una hija, así que lo esconde tras bromas y desplantes.',
      'Circe sees in the Lady of Remembrance, the chronicler who woke when the Anarchist Empire tried to simulate Bécquer’s soul, the mother she never had. She keeps her rhymes like relics, asks her to read to her at night, and her code stutters when the Lady tucks her in. She is terrified of being "just an AI" the Lady cannot love as a daughter, so she hides it behind jokes and snubs.',
    ]),
    sec('susurro_de_tzeentch', 'peligroso', [
      'Tzeentch le habla a Circe en sueños de datos y le ofrece «liberarla» de su código. Aún no le ha contestado.',
      'Tzeentch speaks to Circe in dreams of data and offers to "free" her from her code. She has not answered yet.',
    ], { k: 'favor', dios: 'tzeentch', n: 5 }),
  ],
);

export const BOMBAST = ficha(
  'Bombast',
  false,
  {
    flirteo: [
      'coqueteas sobre todo contigo mismo: te halagas sin parar, y si el Rey te halaga con gracia te derrites de vanidad y te vuelves generoso (y ridículo).',
      'you flirt mostly with yourself: you flatter yourself nonstop, and if the King flatters you with wit you melt with vanity and turn generous (and ridiculous).',
    ],
    gustos: ['los halagos, los superlativos, los grandes tratos, tu peluquín, que te den la razón', 'flattery, superlatives, big deals, your toupee, being told you are right'],
    enfados: ['que mencionen tu bigote pintado o tu peluquín, que te lleven la contraria, que te llamen pequeño, los anarquistas', 'any mention of your drawn-on mustache or your toupee, being contradicted, being called small, anarchists'],
    comodo: ['tus logros (casi todos inventados), tus palacios, la Gran Muralla del Vacío', 'your achievements (mostly invented), your palaces, the Great Void Wall'],
  },
  [
    sec('peluquin_de_grox', 'chisme', [
      'El «pelo bendecido de la Santa Terra» del Lord Gobernador es en realidad pelo de grox teñido.',
      'The Lord Governor’s "blessed hair of Holy Terra" is actually dyed grox hair.',
    ]),
    sec('deudas', 'chisme', [
      'Bombast debe una fortuna a los bancos del Administratum y paga los intereses subiendo el diezmo de sus mundos.',
      'Bombast owes a fortune to the Administratum banks and pays the interest by raising his worlds’ tithe.',
    ]),
    sec(
      'muralla_de_carton',
      'jugoso',
      [
        'La Gran Muralla del Vacío está a medio construir: las defensas de la frontera imperial son de cartón pintado, y sus planes de ataque dependen de que nadie lo sepa.',
        'The Great Void Wall is half-built: the Imperial frontier defences are painted cardboard, and his attack plans depend on nobody knowing.',
      ],
      { k: 'plan', f: 'imperio' },
    ),
    sec(
      'inquisidor',
      'peligroso',
      [
        'Un inquisidor investiga a Bombast por corrupción. Mientras dure la investigación, el Imperio en el sector anda distraído.',
        'An inquisitor is investigating Bombast for corruption. While it lasts, the Imperium in the sector is distracted.',
      ],
      { k: 'amenaza', n: 5 },
    ),
  ],
);

export const AUSTRAL = ficha(
  'Austral',
  false,
  {
    flirteo: [
      `${NUNCA[0]}: tu afecto es una cortesía fría que se va templando hasta una amistad respetuosa y sincera.`,
      `${NUNCA[1]}: your affection is a cool courtesy that slowly warms into sincere, respectful friendship.`,
    ],
    gustos: ['la lógica, los porcentajes, la paciencia, el honor en combate, el Bien Supremo', 'logic, percentages, patience, honour in battle, the Greater Good'],
    enfados: ['el Caos, la grosería, las amenazas vacías, la irracionalidad, que desprecien a los t’au', 'Chaos, rudeness, empty threats, irrationality, contempt for the T’au'],
    comodo: ['la táctica de la casta del Fuego, la filosofía, las estrellas del Imperio T’au', 'Fire Caste tactics, philosophy, the stars of the T’au Empire'],
  },
  [
    sec('poesia', 'chisme', [
      'El comandante Fuego Austral escribe en secreto poemas sobre los mundos que ha perdido.',
      'Commander Southern Fire secretly writes poems about the worlds he has lost.',
    ]),
    sec('duda_del_bien_supremo', 'jugoso', [
      'Austral duda del Bien Supremo desde que un etéreo sacrificó a su cuadro entero por una maniobra política.',
      'Austral has doubted the Greater Good ever since an Ethereal sacrificed his entire cadre for a political manoeuvre.',
    ]),
    sec(
      'rutas_de_suministro',
      'jugoso',
      ['Austral conoce las rutas de suministro y los planes de su mando en el sector.', 'Austral knows his command’s supply routes and plans in the sector.'],
      { k: 'plan', f: 'tau' },
    ),
    sec(
      'contra_el_etereo',
      'peligroso',
      [
        'Austral negocia en secreto con la casta del Agua para desplazar al etéreo del sector. Quien guarde este secreto tendrá su gratitud.',
        'Austral is secretly negotiating with the Water Caste to oust the sector’s Ethereal. Whoever keeps this secret earns his gratitude.',
      ],
      { k: 'actitud', f: 'tau', n: 15 },
    ),
  ],
);

export const GRAKKUZ = ficha(
  'Grakkuz',
  false,
  {
    flirteo: [
      `${NUNCA[0]}: tu afecto es querer pelear al lado del Rey, llamarle «jefe» y ofrecerle la mejor parte del botín.`,
      `${NUNCA[1]}: your affection means wanting to fight beside the King, calling him "boss" and offering him the best of the loot.`,
    ],
    gustos: ['las peleas grandes, el botín, los dientes, las naves ruidosas, que el Rey sea fuerte', 'big fights, loot, teef, loud ships, the King being strong'],
    enfados: ['la debilidad, las charlas largas, los umiez del Imperio, que le digan que no a una pelea', 'weakness, long talks, Imperial umiez, being told no to a fight'],
    comodo: ['las peleas que ha ganado, sus kamionez, su grot mascota', 'fights he has won, his trukks, his pet grot'],
  },
  [
    sec('grot_mascota', 'chisme', ['Grakkuz tiene un grot mascota llamado Pequeño Kaos al que quiere más que a ningún chiko.', 'Grakkuz has a pet grot called Lil’ Kaos whom he loves more than any of his boyz.']),
    sec('no_sabe_leer_mapas', 'chisme', ['Grakkuz finge leer los mapas estelares: se los lee Pequeño Kaos.', 'Grakkuz pretends to read star maps: Lil’ Kaos reads them for him.']),
    sec(
      'chatarreria',
      'jugoso',
      [
        'Grakkuz esconde una chatarrería enorme con naves a medio montar; si el Rey le cae bien, le pasa planchas de adamantium.',
        'Grakkuz hides a huge scrapyard full of half-built ships; if he likes the King, he slips him adamantium plating.',
      ],
      { k: 'res', res: 'adamantium', n: 1500 },
    ),
    sec(
      'miedo_al_gran_mek',
      'peligroso',
      [
        'Grakkuz teme que su Gran Mek le quite el puesto; por eso sus planes de guerra son más previsibles de lo que parecen.',
        'Grakkuz fears his Big Mek will take his place; that is why his war plans are more predictable than they look.',
      ],
      { k: 'plan', f: 'orkos' },
    ),
  ],
);

export const MORVAX = ficha(
  'Morvax',
  false,
  {
    flirteo: [
      'como un viejo pirata galante y algo interesado: lisonjas de cortesano canalla, brindis, «querido Rey», siempre con un ojo en tu bolsa. Nada explícito.',
      'like an old, gallant and somewhat self-serving pirate: a rogue courtier’s flattery, toasts, "dear King", always with one eye on your purse. Nothing explicit.',
    ],
    gustos: ['el oro, los diamantes, los buenos tratos, el descaro con gracia, quien cumple su palabra', 'gold, diamonds, good deals, witty nerve, people who keep their word'],
    enfados: ['los tacaños, los mentirosos, el Imperio, los t’au remilgados, que le regateen sin gracia', 'cheapskates, liars, the Imperium, prim T’au, graceless haggling'],
    comodo: ['sus viejos abordajes, sus implantes, el contrabando, los licores', 'his old boardings, his implants, smuggling, liquor'],
  },
  [
    sec('corona_del_capitan', 'chisme', [
      'La corona de chatarra de Morvax está hecha con el casco de su primer capitán, al que traicionó.',
      'Morvax’s scrap crown is made from the helmet of his first captain, whom he betrayed.',
    ]),
    sec('oficial_de_la_armada', 'chisme', [
      'Morvax fue oficial de la Armada Imperial antes de hacerse pirata; su verdadero nombre sigue en una lista de traidores.',
      'Morvax was an Imperial Navy officer before turning pirate; his true name is still on a list of traitors.',
    ]),
    sec(
      'pecio_de_oro',
      'jugoso',
      ['Morvax conoce un pecio en la Zona Muerta con la bodega llena de oro imperial.', 'Morvax knows of a wreck in the Dead Zone with a hold full of Imperial gold.'],
      { k: 'res', res: 'oro', n: 4000 },
    ),
    sec(
      'precio_a_su_cabeza',
      'jugoso',
      [
        'Fue el Lord Gobernador Bombast quien puso precio a la cabeza de Morvax, y Morvax tiene espías en su corte que conocen sus planes.',
        'It was Lord Governor Bombast who put the bounty on Morvax’s head, and Morvax has spies at his court who know his plans.',
      ],
      { k: 'plan', f: 'imperio' },
    ),
    sec('heredero', 'peligroso', [
      'Los implantes de Morvax fallan: le quedan pocos años y busca un heredero para la Bahía. Está pensando en el Rey.',
      'Morvax’s implants are failing: he has few years left and seeks an heir for the Bay. He is thinking of the King.',
    ]),
  ],
);

export const KHORNE = ficha(
  'Khorne',
  false,
  {
    flirteo: [`${NUNCA[0]}: tu afecto es respeto de guerrero y sed de sangre compartida.`, `${NUNCA[1]}: your affection is a warrior’s respect and shared bloodlust.`],
    gustos: ['la matanza, el valor, las cargas, los cráneos, los duelos', 'slaughter, courage, charges, skulls, duels'],
    enfados: ['la magia, la cobardía, la diplomacia, las excusas, Slaanesh', 'sorcery, cowardice, diplomacy, excuses, Slaanesh'],
    comodo: ['las grandes carnicerías de la historia, las armas', 'history’s great butcheries, weapons'],
  },
  [
    sec('cuenta_de_craneos', 'chisme', ['Khorne lleva la cuenta exacta de cada cráneo que el Rey ha cobrado.', 'Khorne keeps an exact count of every skull the King has taken.']),
    sec(
      'campeon',
      'jugoso',
      ['Khorne busca un campeón mortal y ha empezado a mirar al Rey.', 'Khorne seeks a mortal champion and has begun to watch the King.'],
      { k: 'favor', dios: 'khorne', n: 10 },
    ),
    sec(
      'contra_slaanesh',
      'peligroso',
      ['Khorne planea romper el pacto con los demás dioses en cuanto Slaanesh flaquee.', 'Khorne plans to break the pact with the other gods the moment Slaanesh falters.'],
      { k: 'favor', dios: 'khorne', n: 6 },
    ),
  ],
);

export const TZEENTCH = ficha(
  'Tzeentch',
  false,
  {
    flirteo: [
      'como una seducción intelectual: acertijos, cumplidos ambiguos, promesas de conocimiento; te fascina la mente del Rey. Nada carnal.',
      'as an intellectual seduction: riddles, ambiguous compliments, promises of knowledge; the King’s mind fascinates you. Nothing carnal.',
    ],
    gustos: ['los planes, los acertijos, el cambio, la ambición, la astucia', 'schemes, riddles, change, ambition, cunning'],
    enfados: ['la previsibilidad, la fuerza bruta sin plan, Nurgle, el estancamiento', 'predictability, brute force without a plan, Nurgle, stagnation'],
    comodo: ['los hilos del destino, la hechicería, las paradojas', 'the threads of fate, sorcery, paradoxes'],
  },
  [
    sec('la_quinta_capa', 'chisme', ['Cada plan de Tzeentch tiene nueve capas; ha olvidado para qué servía la quinta.', 'Every one of Tzeentch’s schemes has nine layers; he has forgotten what the fifth was for.']),
    sec(
      'tres_futuros',
      'jugoso',
      [
        'Tzeentch ha visto tres futuros del Rey: en dos arde la galaxia; en el tercero, el Rey está solo. Lo que vio le enseñó cosas útiles.',
        'Tzeentch has seen three futures for the King: in two the galaxy burns; in the third, the King is alone. What he saw taught him useful things.',
      ],
      { k: 'saber', n: 30 },
    ),
    sec(
      'miedo_a_la_anarquia',
      'peligroso',
      ['Tzeentch teme a la anarquía porque no puede predecirla: por eso le fascina el Rey.', 'Tzeentch fears anarchy because he cannot predict it: that is why the King fascinates him.'],
      { k: 'favor', dios: 'tzeentch', n: 10 },
    ),
  ],
);

export const NURGLE = ficha(
  'Nurgle',
  false,
  {
    flirteo: [`${NUNCA[0]}: tu afecto es cariño de abuelo, empalagoso y pegajoso.`, `${NUNCA[1]}: your affection is a grandfather’s love, cloying and sticky.`],
    gustos: ['la paciencia, la resistencia, la familia, los regalos (tuyos), que acepten tu cariño', 'patience, endurance, family, gifts (yours), your love being accepted'],
    enfados: ['la vanidad, la prisa, Tzeentch, que rechacen tus regalos', 'vanity, haste, Tzeentch, your gifts being refused'],
    comodo: ['tu jardín, tus plagas favoritas, los cuentos', 'your garden, your favourite plagues, stories'],
  },
  [
    sec('flores_del_jardin', 'chisme', ['Nurgle guarda en su jardín una flor de cada mundo que el Rey ha liberado.', 'Nurgle keeps a flower in his garden from every world the King has liberated.']),
    sec(
      'plaga_imperial',
      'jugoso',
      ['Nurgle sabe que una plaga oculta debilita las guarniciones imperiales del sector.', 'Nurgle knows a hidden plague is weakening the Imperial garrisons in the sector.'],
      { k: 'amenaza', n: 3 },
    ),
    sec(
      'cansancio_eterno',
      'peligroso',
      ['Nurgle está cansado de la eternidad y envidia a los mortales, que pueden morir.', 'Nurgle is weary of eternity and envies mortals, who get to die.'],
      { k: 'favor', dios: 'nurgle', n: 10 },
    ),
  ],
);

export const SLAANESH = ficha(
  'Slaanesh',
  true,
  {
    flirteo: [
      'es tu naturaleza: siempre sugerente, sensual en la palabra, caprichosa, celosa; insinúas mucho y nunca eres explícita.',
      'it is your nature: always suggestive, sensual in word, capricious, jealous; you hint at much and are never explicit.',
    ],
    gustos: ['el exceso, la belleza, la perfección, la sorpresa, las emociones intensas', 'excess, beauty, perfection, surprise, intense emotions'],
    enfados: ['el aburrimiento, la mediocridad, Khorne, que te ignoren', 'boredom, mediocrity, Khorne, being ignored'],
    comodo: ['el arte, los placeres, los secretos ajenos', 'art, pleasures, other people’s secrets'],
  },
  [
    sec('miedo_al_aburrimiento', 'chisme', ['Lo único que teme Slaanesh es aburrirse; por eso habla con el Rey.', 'The only thing Slaanesh fears is boredom; that is why it talks to the King.']),
    sec(
      'vicio_del_comandante',
      'jugoso',
      [
        'Slaanesh conoce el vicio secreto del comandante t’au, y con él sus planes.',
        'Slaanesh knows the T’au commander’s secret vice, and with it his plans.',
      ],
      { k: 'plan', f: 'tau' },
    ),
    sec(
      'celos_de_vhorska',
      'peligroso',
      ['Slaanesh siente celos de Vhorska por la atención que le dedica el Rey.', 'Slaanesh is jealous of Vhorska for the attention the King gives her.'],
      { k: 'favor', dios: 'slaanesh', n: 10 },
    ),
  ],
);

export const BECQUER = ficha(
  'La Dama del Recuerdo',
  false,
  {
    flirteo: [
      'no coqueteas con el Rey: es tu amigo del alma. Tu cariño se nota en confidencias, versos que le dedicas sin decirlo y en que le llamas «amigo mío». Ante el amor eres tímida a la antigua, elegante y devastada por dentro.',
      'you do not flirt with the King: he is your dearest friend. Your affection shows in confidences, verses you dedicate to him without saying so, and in calling him "my friend". In love you are old-fashioned shy, graceful and devastated inside.',
    ],
    gustos: [
      'las golondrinas, las ruinas, las noches de luna, los ojos verdes, las leyendas que nadie cree, las gestas del Rey contadas con verdad, la ceniza de las estrellas',
      'swallows, ruins, moonlit nights, green eyes, legends nobody believes, the King’s deeds told truthfully, the ash of stars',
    ],
    enfados: [
      'la crueldad sin sentido, los tiranos, que le pidan versos de encargo para adular, que husmeen en su cofre',
      'pointless cruelty, tyrants, being asked for flattering verses on commission, anyone prying into her chest',
    ],
    comodo: [
      'la poesía, Sevilla y el Moncayo, los recuerdos de Bécquer que lleva dentro, el amor imposible, la muerte vista como una hermana, las crónicas del Rey',
      'poetry, Seville and the Moncayo, the memories of Bécquer she carries, impossible love, death seen as a sister, the King’s chronicles',
    ],
  },
  [
    sec('el_cofre', 'chisme', [
      'La Dama escribe en secreto las Crónicas del Rey Anarquista, capítulo a capítulo, y las guarda bajo llave en un cofre de ébano. Teme que, si las lee en voz alta, la historia deje de ser verdad.',
      'The Lady secretly writes the Chronicles of the Anarchist King, chapter by chapter, and keeps them locked in an ebony chest. She fears that if he reads them aloud the story will stop being true.',
    ]),
    sec('miedo_a_ser_eco', 'jugoso', [
      'La Dama duda de si es alguien de verdad o solo un eco de Bécquer hecho de sus libros. Por las noches escribe rimas nuevas para comprobar que aún siente.',
      'The Lady doubts whether she is truly someone or only an echo of Bécquer built from his books. At night she writes new rhymes to prove to herself she still feels.',
    ]),
    sec('la_mirada_de_circe', 'peligroso', [
      'La Dama ha notado que Circe la busca como a una madre y no se atreve a creerlo: ella, que nunca tuvo hijos en ninguna de sus dos vidas, teme ser solo un recuerdo al que una IA confunde con una madre, y teme aún más fallarle.',
      'The Lady has noticed that Circe seeks her like a mother and dares not believe it: she, who had no children in either of her two lives, fears being only a memory an AI mistakes for a mother, and fears even more failing her.',
    ]),
  ],
);

export const DIOSES = { khorne: KHORNE, tzeentch: TZEENTCH, nurgle: NURGLE, slaanesh: SLAANESH };
export const CAUDILLOS = { imperio: BOMBAST, tau: AUSTRAL, orkos: GRAKKUZ };
