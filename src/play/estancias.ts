// 🏛 FICHAS DE ESTANCIA: cómo es cada sala del palacio, siempre igual (arquitectura, mobiliario y dónde está cada cosa). El
// director de cada película NO inventa la sala: parte de esta ficha, que se copia tal cual al encargo de todos los planos.
// Están escritas a partir de las fotos de public/estancias, que el pintor recibe además como referencia.
export interface Ficha {
  lugar: string; // el sitio, en inglés, para el pintor
  planta: string; // dónde está cada cosa (izquierda/derecha según mira la cámara maestra) y dónde se sienta la gente
}

const FICHAS: Record<string, Ficha> = {
  comedor: {
    lugar:
      'A PRIVATE dining room inside a ruined gothic cathedral: bare grey stone walls and pointed arches, tall gothic windows with cracked stained glass behind the table, black anarchist banners (a red circled A) hanging from the stone pillars, a big stone hearth with a log fire at one end, a tapestry on the long wall. One single long rough-hewn oak table with heavy carved wooden chairs (no benches), pewter goblets and jugs, looted governor’s crockery, bread, roast meat and a few candles in iron holders. The room is otherwise EMPTY of people: no soup kitchen, no crowd, no tents, no other tables.',
    planta:
      'The long table runs left to right across the room. The hearth is at the LEFT end behind the head seat (the King’s seat, at the left head of the table); the arched door is at the RIGHT end behind the foot seat. Guests sit along the two long sides, the near side facing the camera, the far side with their backs to the windows; the first guest sits at the King’s right hand.',
  },
  aposentos: {
    lugar:
      'The King’s private chambers: a stone-walled room with a big carved stone fireplace with a burning log fire and candles on the mantel on the LEFT wall; a high-backed carved wooden armchair with red upholstery facing the fire; in the centre a low carved wooden coffee table holding a pewter jug, a pewter goblet, a bowl of apples, a candle and some letters; on the RIGHT, a dark tufted-leather chaise longue with fur throws and cushions under a tall gothic stained-glass window that looks out over a distant spired city; wooden bookcases full of books on both sides, heraldic tapestries on the walls, a red patterned rug on the flagstones, a hooded black cloak hanging from a wall hook, a wooden chest with a book at the front left. Nobody else: no guards, no servants.',
    planta:
      'The fireplace and the armchair are on the LEFT of the frame; the chaise longue and the window on the RIGHT; the coffee table between them in the centre. The King’s own seat is the armchair by the fire; whoever he receives takes the chaise longue.',
  },
  jardin: {
    lugar:
      'The Garden of the Realm: an overgrown gothic garden of ash and dead starlight, a cobbled path, a wrought-iron gate with a skull on the left, stone gargoyles crouching on pedestals, a carved stone balustrade with melted candles on the right, a vine-covered stone gazebo with a glass dome at the right rear, twisted wisteria trees with purple blossoms framing the scene, skulls half-hidden in the undergrowth and, far behind, the ruined spires of the palace in the mist under a stormy sky. Empty of other people.',
    planta:
      'The cobbled path runs from the gate (left, far) towards the camera and the balustrade (right). The gazebo stands at the right rear; the walkers move along the path, the King always on the left side of whoever he talks to.',
  },
  biblioteca: {
    lugar:
      'The Library: a vast multi-storey gothic hall with vaulted ceilings, balconies with stone balustrades decorated with skulls, two black iron spiral staircases, tall bookshelves with rolling ladders, lanterns hanging from chains, red-and-black banners, narrow windows high up. In the foreground one big carved oak reading table with candles, desk lamps, stacks of books and open tomes, and high-backed wooden chairs. Only a few hooded scribes, tiny and far away on the balconies.',
    planta:
      'The reading table stands in the foreground at the right of the frame, with the balcony balustrade behind it; the spiral staircases are at the left rear; shelves with ladders line the right. One person sits on each side of the table.',
  },
  trono: {
    lugar:
      'The Throne Hall: a gothic hall of rusted iron and stone with stained-glass windows and stone balconies; a throne of scrap iron, skulls and horns on a stepped stone dais with a skull on each step; a huge tattered banner with a burning orange-red Chaos star behind it; wall braziers; black anarchist banners. The hall is empty and quiet unless the passage calls for an audience.',
    planta:
      'The throne stands at the centre of the dais, facing the camera; the standing places are on the dais to its left and right; the steps run down towards the camera.',
  },
};

/** La ficha de una estancia (`comedor`, `aposentos`, `jardin`, `biblioteca`, `trono`), o undefined si no la tiene. */
export const fichaEstancia = (k?: string): Ficha | undefined => (k ? FICHAS[k] : undefined);
