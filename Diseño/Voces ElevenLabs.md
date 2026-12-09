# Voces de los personajes · ElevenLabs Voice Design

Fase 1 del plan de ElevenLabs: una voz propia para cada uno de los 14 papeles de `voz-proxy.ts`.

Cada ficha tiene:
- **Quién es**: resumen en español, sacado de la personalidad que ya tiene en el juego.
- **Descripción para Voice Design**: el texto que se le manda a ElevenLabs. Va en inglés porque así lo entiende mejor; el acento pedido es español de España.
- **Frase de prueba**: lo que dirá en las muestras (más de 100 caracteres, en su estilo).
- **Ajustes**: velocidad, estabilidad y estilo con que la usará el juego.

Reglas comunes:
- Ninguna voz imita a una persona real; Bombast es una sátira con voz original.
- Calidad de estudio y sin efectos de radio en la voz: el filtro de vox se pone después en el navegador (fase 5).
- Al jugar en inglés hablarán inglés con su acento: es el precio de una sola voz por personaje. Si molesta, se diseña una segunda voz inglesa para quien lo necesite.

---

## 1. La Cogitadora · `cogitador`
**Quién es:** la Cogitadora Maldita, comisaria y maestra del Rey. Te tutea, te enseña y te humilla con el mismo tono. Fría, segura, sarcástica; en el modo película es el mando del Imperio.

**Descripción para Voice Design:**
> A synthetic female machine voice: a war cogitator, an ancient battle computer that has learned to speak. Clearly robotic and artificial, metallic and slightly vocoded, with a faint electronic buzz and digital resonance; flat, precise, emotionless intonation broken only by cold machine sarcasm. Clipped mechanical diction, evenly spaced syllables, medium-slow pace. Castilian Spanish accent, studio quality.

**Frase de prueba:** «Otra vez has dejado a tus Legionarios al descubierto, Majestad. Fascinante. Si lo que buscas es perder con estilo, vas por muy buen camino.»

**Ajustes:** velocidad 1.0 · estabilidad 0.55 · estilo 0.35

## 2. Circe · `circe`
**Quién es:** la comandante del Caos en el modo película; insulta por el vox, aprende de cada partida y disfruta ganando. Joven, rapidísima, burlona.

**Descripción para Voice Design:**
> A young woman in her early twenties with a bright, quick, playful voice and a Castilian Spanish accent. Confident and mischievous, a commander who enjoys winning far too much: teasing, laughs in the middle of sentences, sudden drops into a cold, cruel whisper. Fast lively pace, expressive, clear and close to the microphone, studio quality.

**Frase de prueba:** «¿Eso era tu flanco? Qué mono. Mis Terminators ya están dentro, Cogitadora, y te prometo que no van a llamar a la puerta.»

**Ajustes:** velocidad 1.08 · estabilidad 0.35 · estilo 0.6

## 3. El comandante rival · `rival`
**Quién es:** la voz genérica del mando enemigo cuando DeepSeek dirige al oponente en una batalla.

**Descripción para Voice Design:**
> A man in his fifties with a deep, cold, measured voice and a Castilian Spanish accent. An enemy field commander giving orders over a war table: disciplined, contemptuous of his foe, calm even when losing. Slightly gravelly from years of shouting on battlefields. Medium pace, firm, studio quality.

**Frase de prueba:** «Vuestro avance es previsible, herejes. Escuadras, mantened la posición. Dejad que se acerquen; luego no dejéis ni las cenizas.»

**Ajustes:** velocidad 1.0 · estabilidad 0.5 · estilo 0.4

## 4. Khorne · `khorne`
**Quién es:** el Dios de la Sangre. Solo le importan la matanza y el valor; desprecia la magia y la cobardía.

**Descripción para Voice Design:**
> An enormous, ancient male voice, impossibly deep and guttural, like a war god speaking through boiling blood and clashing iron. Speaks in short, brutal sentences, each one landing like an axe blow; barely restrained fury that erupts into roars. Castilian Spanish accent. Very slow and heavy pace, huge chest resonance, studio quality.

**Frase de prueba:** «¡SANGRE! No me hables de planes, gusano. Tráeme cráneos. Carga, mata, muere si hace falta… pero que la tierra quede ROJA.»

**Ajustes:** velocidad 0.85 · estabilidad 0.3 · estilo 0.8

## 5. Tzeentch · `tzeentch`
**Quién es:** el Arquitecto del Destino. Intrigante, cambiante, siempre tres jugadas por delante.

**Descripción para Voice Design:**
> An androgynous, ageless voice that seems to shift as it speaks: smooth and amused, sliding between a soft whisper and a sly, knowing tone, as if several minds were speaking in turn. Riddling, elegant, faintly mocking, never in a hurry yet never still. Castilian Spanish accent. Medium-fast pace with unexpected pauses, airy and intimate, studio quality.

**Frase de prueba:** «Crees que elegiste ese camino, pequeño rey. Qué tierno. Yo lo tejí hace siglos… y aún me queda un hilo que no has visto.»

**Ajustes:** velocidad 1.05 · estabilidad 0.3 · estilo 0.7

## 6. Nurgle · `nurgle`
**Quién es:** el Abuelo. Cariñoso, paternal, encantado con la podredumbre; quiere que todos acepten su «regalo».

**Descripción para Voice Design:**
> An old, jovial, grandfatherly male voice, warm and affectionate, but wet and phlegmy, with a bubbling chuckle and the occasional rattling cough. He speaks to everyone like a beloved grandchild, delighted by decay. Castilian Spanish accent. Slow, comfortable pace, round and thick timbre, studio quality.

**Frase de prueba:** «Ay, mi niño, mírate, tan cansado… Ven, siéntate con el Abuelo. Todo se pudre al final; lo bonito es pudrirse acompañado.»

**Ajustes:** velocidad 0.88 · estabilidad 0.4 · estilo 0.6

## 7. Slaanesh · `slaanesh`
**Quién es:** el Príncipe del Exceso. Seductor, caprichoso, peligroso; todo lo convierte en placer o en tedio.

**Descripción para Voice Design:**
> A sensual, velvety voice of indeterminate gender, leaning feminine: an intimate whisper far too close to the ear, savouring every word, purring and languid, with sudden flashes of bored cruelty. Castilian Spanish accent. Slow, lingering pace, breathy and soft, studio quality.

**Frase de prueba:** «Mmm… más. Siempre más. Esa victoria tuya ha sido deliciosa, mi rey, pero ya me aburre. Sorpréndeme… o te olvidaré.»

**Ajustes:** velocidad 0.92 · estabilidad 0.35 · estilo 0.7

## 8. Capitán Severus Varn · `varn`
**Quién es:** capitán Ultramarine. Noble, severo, devoto; habla como quien ya ha ganado. En la Cruzada también pone voz a algunos gobernadores.

**Descripción para Voice Design:**
> A man in his forties with a powerful, noble baritone and a Castilian Spanish accent. A superhuman space knight captain: unshakeable, solemn, devout, speaking with absolute certainty and controlled contempt for traitors. Resonant chest voice, like a commander addressing his brothers in a cathedral. Medium-slow pace, studio quality.

**Frase de prueba:** «Hermanos, el Emperador observa. Que ningún hereje cruce esta línea. Hoy no defendemos un mundo: defendemos la luz misma.»

**Ajustes:** velocidad 0.95 · estabilidad 0.55 · estilo 0.35

## 9. Coronel Ilse Brandt · `brandt`
**Quién es:** coronel cadia de la Guardia Imperial. Disciplinada, seca, eficiente, sin una palabra de más. También pone voz a gobernadores en la Cruzada.

**Descripción para Voice Design:**
> A woman in her late forties with a firm, clipped, no-nonsense voice and a Castilian Spanish accent. A veteran artillery colonel: disciplined, efficient, dry, giving orders over the noise of guns without ever losing composure. Slightly hoarse from years of shouting. Brisk pace, precise diction, studio quality.

**Frase de prueba:** «Coordenadas confirmadas. Todas las baterías, fuego a discreción. Primera línea, preparada. Cadia resiste, y vosotros también.»

**Ajustes:** velocidad 1.05 · estabilidad 0.5 · estilo 0.35

## 10. Lord Gobernador Augustus Bombast · `bombast`
**Quién es:** el Lord Gobernador imperial. Sátira: megalómano, fanfarrón, lo repite todo en superlativos y siempre vuelve a hablar de sí mismo. Su voz es original; no imita a ningún político real.

**Descripción para Voice Design:**
> An original voice: a pompous, blustering aristocrat in his late sixties, delighted to hear himself talk. Booming, self-satisfied, theatrical, speaking in grand superlatives, repeating himself, wandering off topic and always circling back to his own greatness; quick to sound deeply offended. Castilian Spanish accent. Lively, uneven pace with dramatic pauses, rich and nasal, studio quality. Not an imitation of any real person.

**Frase de prueba:** «Escúchame bien, Pequeño Rey de la Roca: yo hago los mejores tratos. Los mejores. Nadie ha visto nunca un trato como este. Créeme. Tremendo.»

**Ajustes:** velocidad 1.1 · estabilidad 0.3 · estilo 0.75

## 11. Comandante Fuego Austral · `austral`
**Quién es:** comandante t'au de la casta del Fuego. Educado, calculador, paciente; negocia con lógica y porcentajes por el Bien Supremo.

**Descripción para Voice Design:**
> A calm, polite, cultured male voice in his thirties with a Castilian Spanish accent. A calculating alien commander devoted to a higher cause: measured, courteous, faintly condescending, every sentence logical and exact, never raising his voice. Smooth, clean and slightly airy timbre. Even, unhurried pace, studio quality.

**Frase de prueba:** «Su propuesta es interesante, Rey Anarquista. Mis cálculos le dan un sesenta y dos por ciento de éxito… con nosotros. Sin nosotros, bastante menos.»

**Ajustes:** velocidad 0.95 · estabilidad 0.55 · estilo 0.3

## 12. Kaudillo Grakkuz · `grakkuz`
**Quién es:** kaudillo orko. Enorme, bruto, a gritos, habla en jerga orka, se ríe de todo y solo respeta la fuerza y el botín.

**Descripción para Voice Design:**
> A massive, brutish, gravelly male voice, booming and rough, like a giant green warlord shouting over engines and gunfire. Coarse, loud, laughing at everything with a big belly laugh, impatient and hungry for a fight. Castilian Spanish accent mangled into a thick, lisping slang. Fast, chaotic pace, very loud and raspy, studio quality.

**Frase de prueba:** «¡WAAAGH! ¿Pakto? ¡Ezo ez bueno zi hay pelea y dientez pa mí! ¡Loz umiez del Imperio van a zaber lo que ez una buena paliza!»

**Ajustes:** velocidad 0.9 · estabilidad 0.3 · estilo 0.7

## 13. Señora de la Pira Vhorska · `vhorska`
**Quién es:** señora de la guerra de la Legión de la Llama Negra, tu aliada. Orgullosa, ardiente, teatral; frases cortas e imágenes de fuego y ceniza.

**Descripción para Voice Design:**
> A woman in her forties with a deep, smoky, commanding voice and a Castilian Spanish accent. A proud, fiery chaos warlord: theatrical and intense, short powerful sentences, a dangerous warmth like embers that could flare at any moment. Slightly husky, as if from breathing smoke. Medium-slow pace with dramatic weight, studio quality.

**Frase de prueba:** «Mis hogueras arden en tres mundos, Rey. Dame naves y te daré ceniza imperial hasta el horizonte. La Llama Negra no pide permiso.»

**Ajustes:** velocidad 0.9 · estabilidad 0.4 · estilo 0.65

## 14. Morvax Corona-de-Óxido · `morvax`
**Quién es:** el Dios Pirata del enclave secreto. Viejo renegado lleno de implantes oxidados y con corona de chatarra: codicioso, burlón, elegante a su manera, desconfiado y peligroso.

**Descripción para Voice Design:**
> An old male voice in his sixties, raspy and rusty, with a slight mechanical crackle from old augmetic implants and a Castilian Spanish accent. A greedy, mocking pirate lord with a strange elegance: amused, sly, chuckling through scrap-iron teeth, always weighing the price of everything. Medium pace, lazy and confident, studio quality.

**Frase de prueba:** «Ah, el Rey Anarquista en mi bahía. Qué honor… y qué caro. Aquí todo tiene precio, amigo, hasta el aire que estás respirando.»

**Ajustes:** velocidad 0.95 · estabilidad 0.35 · estilo 0.7

---

## Siguiente paso, cuando las fichas estén aprobadas
1. Un script pide a ElevenLabs 3 muestras de cada voz y las guarda como MP3 para escucharlas, sin crear nada todavía en la cuenta.
2. Eliges una muestra por personaje (o se retoca la descripción y se repite).
3. Se guardan las elegidas como voces de la cuenta y sus identificadores pasan a `voz-proxy.ts`. Los `ELEVENLABS_VOZ_<PAPEL>` de `.env.local` siguen pudiendo cambiar cualquiera.

---

## Elección (2026-12-09)
Guardadas en la cuenta; sus identificadores están en `scripts/voces-elegidas.json`.
- **Circe:** la muestra 3 de la Cogitadora original, en los dos idiomas.
- **Khorne, Nurgle, Slaanesh, Brandt, Bombast, Grakkuz, Vhorska y Morvax:** la muestra 3, en los dos idiomas.
- **La Cogitadora:** rediseñada como máquina (cogitador de guerra que habla); muestras nuevas pendientes de elegir.
- **Tzeentch y Austral:** la muestra 3, en los dos idiomas.
- **Rival y Varn:** se eliminan.
