#!/usr/bin/env python3
"""🎨 Pinta con Gemini las fotos provisionales que faltan en public/<carpeta>/<clave>.jpg.

Usa como referencia de estilo las imágenes que ya hay en cada carpeta (la mano de la casa) y solo pinta lo que
falta: lo existente nunca se toca. La clave GEMINI_API_KEY se lee de .env.local (no se imprime).

    python3 scripts/pintar_fotos.py              # todo lo que falta
    python3 scripts/pintar_fotos.py edificios    # una carpeta
    python3 scripts/pintar_fotos.py edificios/oro --forzar   # repintar una
"""
import base64, io, json, os, re, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PUB = os.path.join(RAIZ, 'public')

def clave():
    for l in open(os.path.join(RAIZ, '.env.local'), encoding='utf-8'):
        m = re.match(r'\s*GEMINI_API_KEY\s*=\s*"?([^"\s]+)', l)
        if m: return m.group(1)
    sys.exit('Falta GEMINI_API_KEY en .env.local')

def modelo():
    for l in open(os.path.join(RAIZ, '.env.local'), encoding='utf-8'):
        m = re.match(r'\s*GEMINI_IMAGE_MODEL\s*=\s*"?([^"\s]+)', l)
        if m: return m.group(1)
    return 'gemini-3.1-flash-image'

CASA = ('Painted in EXACTLY the same art style, palette, brushwork and lighting as the reference images: grimdark gothic '
        'sci-fi oil painting, dramatic chiaroscuro, fire and forge glow, soot, rust, deep reds and blacks with touches of toxic '
        'green. The setting is the anarchist Chaos communes of a far-future galaxy: red-and-black banners, circle-A anarchist '
        'symbols painted on walls, eight-pointed Chaos stars, scrap-built industry run by workers. Original design, no text, '
        'no letters, no logos, no watermark, no frame.')

TOP = ('Straight top-down orthographic view from directly above, like a printed tabletop wargame battle mat seen from above: '
       'flat ground only, NO standing buildings, NO miniatures, NO people, no perspective, no horizon, no text, no grid lines, '
       'evenly lit so it works as a game board background, painterly grimdark texture with lots of small detail. Ground: ')
MAPAS = {
    'hammer-and-anvil': 'an ash-covered ruined city square: cracked flagstones, rubble, shell craters, scorched earth, a broken road across the middle',
    'dawn-of-war': 'a war-torn industrial wasteland: oily mud, tank tracks, craters, scattered girders and pipes, toxic puddles glowing green',
    'search-and-destroy': 'a shattered hive-city district: broken plazas, sewer grates, rubble fields, burnt vehicles seen from above',
    'crucible-of-battle': 'a cratered battlefield of red dust and black ash, trenches, barbed wire coils, spent shell casings',
    'sweeping-engagement': 'a frozen battlefield of dirty snow, ice-cracked asphalt, ash and frozen mud, burnt wreckage',
    'carguero-clase-gelida': 'the frost-covered metal cargo deck of a starship: riveted deck plates, ice crystals, hazard stripes, cargo rails',
    'crucero-de-escolta': 'the armoured interior deck of a warship: riveted steel floor, gun-deck markings, cable trenches, red emergency light',
    'muelle-orbital': 'an orbital dock floor: landing pad markings, fuel lines, magnetic clamps, oil stains on steel plates',
    'distrito-del-diezmo': 'a hive-city tithe district: cobbled streets, market rubble, gutters, sacks and broken carts seen from above',
    'muralla-de-la-colmena': 'the top of a hive-city wall: massive stone and rockcrete blocks, gun emplacement footprints, cracks and soot',
    'el-ultimo-bastion': 'a fortress courtyard under siege: rockcrete slabs, sandbag lines, craters, scorch marks, broken banners on the ground',
}
TERRENO = {
    'ruina': ('1:1', 'the rubble-strewn floor of a bombed-out gothic ruin seen from above: broken tiles, fallen masonry, burnt beams, dust'),
    'contenedor': ('16:9', 'a rusted shipping container seen from directly above: corrugated roof, rust, hazard stripes, a red-and-black anarchist circle-A daubed on it'),
    'barricada': ('21:9', 'a long barricade seen from directly above: sandbags, scrap plates, tyres and barbed wire'),
    'caja': ('1:1', 'a stack of military supply crates seen from directly above: wooden and steel crates, stencils, ropes'),
}
ESTRELLAS = {
    'enana-amarilla': 'a yellow dwarf star, warm golden sun with granulated surface and soft corona',
    'enana-roja': 'a small dim red dwarf star, deep crimson with dark sunspots and faint flares',
    'gigante-roja': 'a huge swollen red giant star, boiling orange-red surface, enormous convection cells, huge prominences',
    'gigante-azul': 'a blazing blue giant star, intense blue-white light, violent stellar wind',
    'enana-blanca': 'a tiny white dwarf star, piercing white-blue point of light with a faint glowing shell of old gas',
    'estrella-binaria': 'a binary star: a golden star and a smaller orange star orbiting close, a bridge of plasma flowing between them',
    'pulsar': 'a pulsar: a tiny spinning neutron star shooting two thin violet-white beams of light from its poles, magnetic field lines',
    'agujero-negro': 'a black hole: a perfectly black sphere surrounded by a glowing orange accretion disk, light bent around it (gravitational lensing)',
    'estrella-moribunda': 'a dying star: a dim grey-orange star shedding its outer layers in tattered smoke-like shells',
    'quasar': 'a quasar: a supermassive black hole with a blinding accretion disk and two colossal blue-white relativistic jets',
    'estrella-de-neutrones': 'a neutron star: a tiny incandescent blue-white sphere with crackling magnetic arcs and a faint hot halo',
    'magnetar': 'a magnetar: a neutron star wrapped in violent magenta and violet magnetic field loops, starquake cracks of light',
    'supergigante-azul': 'a blue supergiant star of overwhelming size and brilliance, blue-white glare and huge plasma storms',
    'wolf-rayet': 'a Wolf-Rayet star: a fierce blue-violet star inside a vast expanding shell of glowing red and blue gas',
    'enana-marron': 'a brown dwarf: a dim banded magenta-brown sub-star, like a glowing gas giant, faint red heat',
    'nebulosa-planetaria': 'a planetary nebula: a tiny white star at the centre of a glowing ring of turquoise, red and gold gas',
    'hipergigante-roja': 'a red hypergiant: a monstrous dark-red star with a turbulent surface and clouds of ejected dust around it',
    'estrella-del-caos': 'a warp-tainted star: a sickly star with purple and green warp fire licking its surface, an eight-pointed shimmer',
}
ESPACIO = {
    'nebulosa-roja': 'a deep-space backdrop: a vast crimson and black nebula, distant stars, dust lanes',
    'nebulosa-violeta': 'a deep-space backdrop: a violet and magenta warp-touched nebula with dark dust clouds and distant stars',
    'nebulosa-verde': 'a deep-space backdrop: a toxic green and teal nebula, dark filaments, a faint distant galaxy',
}

SPACE = ('Painted in EXACTLY the same art style, palette and brushwork as the reference images: grimdark sci-fi oil '
         'painting of deep space, dramatic light, rich colour. No text, no letters, no logos, no symbols, no watermark, no frame.')

# carpeta: (proporción, ancho final, texto de encuadre, {clave: descripción})
LOTES = {
    'edificios': ('1:1', 640, 'A wide establishing view of one building or industrial complex, workers busy around it.', {
        'silo': 'armoured storage silos and blast-proof vaults, cargo cranes, stacked crates',
        'prospeccion': 'deep-core prospecting drills and boring towers on a barren asteroid, ore spoil heaps',
        'oro': 'a gold mine: glowing gold ore carts, smelted gold ingots, guarded vault doors',
        'diamantes': 'a diamond mine: crystal-studded cavern, cutting lasers, sorting tables of raw diamonds',
        'gas': 'a gas harvester: tall siphon towers and pressure tanks drawing exotic glowing gas from a gas giant atmosphere',
        'fundicion': 'a foundry: molten metal pouring from huge crucibles, workers in heat aprons',
        'procesado': 'a food processing plant: canning lines, fermentation vats, sacks and tins of food',
        'fabrica': 'a consumer goods factory: assembly lines making clothes, tools and small heretic luxuries',
        'polvorin': 'a munitions plant: promethium tanks, demolition charges, shells stacked under warning glyphs',
        'armeria': 'a small arms factory: racks of bolt guns, chainswords on workbenches, ammunition belts',
        'pesada': 'a heavy armaments plant: tank hulls and walking war engines on a gantry assembly line, sparks',
        'estacion': 'a reactivated orbital trading station: docking arms, smugglers trading cargo, neon lanterns',
        'laboratorio': 'a warp research hub built around a glowing purple warp rift, instruments, robed researchers',
        'centro': 'a research center: cogitator banks, scholars at long tables, holo-charts of stars',
        'biblioteca': 'a warp library: chained grimoires, towering shelves, forbidden archives lit by candles',
        'carreteras': 'a logistics hub: highways, shuttle pads, cargo conveyor belts and docks crossing a whole planet',
        'escuela': 'a free commune school: children and teachers learning together in a rebuilt chapel, chalkboards, workshop tools, warm light, hopeful',
        'admin': 'an administrative hall where the local assembly meets in a circle, raised hands voting, a guillotine in the corner',
        'ocio': 'an entertainment hub: taverns, a heretic theatre stage, war-musicians playing, crowd celebrating',
        'altar': 'a sacrificial altar of the Chaos gods: dark stone altar with braziers and chained offerings, ominous but not gory',
        'coliseo': 'an arena: gladiators fighting in a scrap-built coliseum, roaring crowd',
        'cuartel': 'barracks and training grounds: squads drilling, weapon racks, banners of the legion',
        'bateria': 'a planetary defence battery: huge artillery cannons aimed at the sky, crews loading shells',
        'arcologia': 'an arcology: a colossal vertical hive-city tower with terraces, gardens and thousands of lit windows',
        'khorne': 'a monument to the Blood God: brass skull-throne monolith, rivers of red light, crimson banners',
        'tzeentch': 'a monument to the Changer of Ways: twisting blue-and-pink crystal spire, floating eyes, warp flames',
        'nurgle': 'a monument to the Plague Father: rotting green bell tower, flies, bloated jolly decay, sickly mist',
        'slaanesh': 'a monument to the Prince of Excess: sensuous purple-and-pink marble spire, silks, perfumed haze',
    }),
    'defensas': ('1:1', 640, 'A ground-level view of a planetary defence installation.', {
        'antiaerea': 'anti-aircraft flak batteries firing tracers into a night sky',
        'escudo': 'a void-shield generator projecting a shimmering dome over a fortified town',
        'minas': 'a minefield: warning signs, buried charges, craters, barbed wire',
        'puesto': 'a fortified outpost on a hill: sandbags, watch lights, a red-and-black flag',
        'atalaya': 'a lonely watchtower with a great sensor array scanning the stars on a free unclaimed world',
        'ruinas': 'ancient alien ruins half-buried in sand, strange glowing glyphs',
        'punto': 'a strategic waypoint beacon station in empty space, blinking lights, a few ships passing',
        'chatarra': 'a scrapyard of wrecked starships and tanks, scavengers salvaging parts',
    }),
    'modulos': ('1:1', 512, 'A close-up studio-like painting of a starship weapon or module, on a dark background.', {
        'laser': 'a starship laser battery firing red beams',
        'cinetico': 'a kinetic macro-cannon broadside firing heavy shells',
        'misiles': 'a starship torpedo and missile launcher bay with warheads',
        'abordaje': 'boarding torpedoes and assault claws, armoured boarding parties ready',
        'escudo': 'a starship void-shield projector crackling with energy',
        'blindaje': 'thick layered starship armour plating with rivets and scorched impacts',
    }),
    'planetas': ('1:1', 768, 'A whole planet seen from orbit, against deep space, matching the reference planets.', {
        'colmena': 'a hive world covered in continent-sized cities, lit at night, smog',
        'forja': 'a forge world of endless factories and volcano-fed furnaces, glowing orange',
        'agricola': 'an agricultural world of vast fields and farm terraces, green and gold',
        'helado': 'an ice world of glaciers and blue frozen seas',
        'jardin': 'a lush garden world, forests, oceans and clouds, beautiful and rare',
        'muerto': 'a dead world, grey and cratered, airless',
        'tumba': 'a tomb world with geometric ancient structures glowing faint green beneath its surface',
        'estacion_cuerpo': 'a huge derelict space station orbiting a small moon',
        'anomalia': 'a warp anomaly: a swirling purple-red tear in space with a broken planet at its heart',
    }),
    'naves': ('16:9', 1024, 'A starship in space, side three-quarter view, matching the reference ships.', {
        'fragata': 'a sleek fast attack frigate with forward guns, anarchist Chaos colours',
        'acorazado': 'a colossal battleship, cathedral-like superstructure, broadside batteries, anarchist Chaos colours',
        'nave_tau': 'an enemy alien warship with smooth curved ochre and white hull plates and blue thrusters (original alien design); it belongs to an alien empire, so it carries NO anarchist, circle-A or Chaos symbols at all, only clean alien markings',
        'nave_defensa': 'an orbital defence platform bristling with turrets above a planet',
        'nave_llama': 'a burning Chaos warship of a fire cult, hull wreathed in black flames, red-and-black',
    }),
    'recursos': ('1:1', 256, 'A single object as a painted game icon, centred, on a plain very dark background, strong silhouette.', {
        'ceramita': 'a stack of grey ceramite armour plates',
        'alimentos': 'a crate of food: bread, tins and dried rations',
        'agua': 'a steel water canister with droplets',
        'bienes': 'a bundle of consumer goods: clothes, tools, a small music box',
        'armas': 'a bolt pistol and a chainsword crossed',
        'explosivos': 'a bundle of demolition charges with a lit fuse',
        'oro': 'a pile of gold ingots',
        'diamantes': 'a cluster of brilliant raw diamonds',
        'adamantium': 'a dark gleaming bar of adamantium metal with a blue sheen',
        'materia': 'a glass flask of glowing purple dark matter',
    }),
    'unidades': ('3:4', 765, 'A photograph of a single painted tabletop wargame miniature unit on its base, studio-lit on a dark '
                  'background or on a ruined battlefield diorama, matching the reference photos exactly in style and paint quality.', {}),
    'mapas': ('4:3', 1500, TOP, {k: v for k, v in MAPAS.items()}),
    'terreno': ('1:1', 640, TOP, TERRENO),
    'estrellas': ('1:1', 768, 'A single celestial object, centred, filling about half of the frame, painted against a PURE BLACK '
                  'empty background (no other stars, no nebula, nothing around it; the edges of the image must be pure black). '
                  'Grimdark painterly space art matching the reference planets.', ESTRELLAS),
    'espacio': ('16:9', 1920, 'A painted deep-space backdrop for a space battle map, wide and dark so ships stand out, matching '
                'the reference planets in style. No planets in the foreground, no ships.', ESPACIO),
    'retratos': ('1:1', 800, 'A head-and-shoulders portrait, looking at the viewer, matching the reference portraits.', {
        'morvax': 'Morvax Rust-Crown, the pirate god: a towering old corsair king with a crown of rusted iron, scarred grin, gold teeth, a coat of stolen admirals\' medals, a hook-blade',
        'brandt': 'a stern middle-aged male planetary governor of the anarchist communes, worker\'s coat with a red-and-black sash, grey stubble, holding a ledger',
        'austral': 'a sharp-eyed female planetary governor of the anarchist communes, cropped silver hair, leather coat, red-and-black scarf, a data-slate',
    }),
}

ALIAS = {'csm_chaos_lord', 'csm_dark_apostle', 'csm_cultist_mob', 'csm_chosen', 'csm_raptors', 'csm_warp_talons', 'csm_accursed_cultists', 'csm_helbrute', 'csm_venomcrawler', 'csm_defiler', 'csm_forgefiend', 'csm_chaos_predator_destructor', 'csm_chaos_rhino'}  # comparten foto con una unidad de la Cruzada (src/play/UnitPhoto.tsx)


def lote_unidades():
    """Las fichas del creador de ejércitos (Caos y Marines) y las de la Cruzada que aún no tienen foto."""
    items = {}
    sim = {'csm_master_of_executions', 'csm_master_of_possession', 'csm_possessed', 'csm_legionaries', 'csm_lord_discordant_on_helstalker',
           'csm_chaos_terminator_squad', 'csm_havocs', 'csm_obliterators'}  # ya tienen la foto de su miniatura
    for fac, f in (('csm', 'csm.ts'), ('sm', 'sm.ts')):
        txt = open(os.path.join(RAIZ, 'src', 'data', 'catalogo', f), encoding='utf-8').read()
        for m in re.finditer(r'\{"id":"([a-z0-9_]+)","name":"([^"]+)".*?"role":"([a-z_]+)".*?"kw":\[([^\]]*)\]', txt):
            fid, name, role, kw = m.groups()
            if fid in sim or fid in ALIAS: continue
            kws = ', '.join(k.strip('"').lower() for k in kw.split(',')[:6])
            if fac == 'csm':
                items[fid] = (f'"{name}" ({role}; {kws}) of a Chaos Space Marine warband, painted in the army\'s colours like the '
                              'references: yellow-gold and black power armour with purple and bronze accents, spikes, trophies, '
                              'a red-and-black anarchist circle-A emblem')
            else:
                items[fid] = (f'"{name}" ({role}; {kws}) of a loyalist Space Marine army, the enemy: deep blue power armour with '
                              'gold trim and white details, Imperial eagles and purity seals, NO Chaos or anarchist symbols')
    items['warpsmith'] = 'a Chaos Warpsmith: a techno-heretic engineer marine with mechadendrites and a flamer, yellow-gold and black armour'
    items['cultists'] = 'a mob of Chaos cultists: ragged human rebels with autoguns and red-and-black scarves, anarchist circle-A daubed on their gear'
    items['forgefiend'] = 'a Forgefiend: a daemonic war-engine on four mechanical legs with twin ectoplasma cannons, yellow-gold and black'
    return items

def refs_de(carpeta):
    """Hasta 3 imágenes de la casa como referencia de estilo (las de su carpeta; si no tiene, edificios y naves)."""
    d = os.path.join(PUB, carpeta)
    fs = [os.path.join(d, f) for f in sorted(os.listdir(d)) if f.endswith('.jpg')] if os.path.isdir(d) else []
    if carpeta == 'retratos': fs = [os.path.join(d, f) for f in ('ysolda.jpg', 'llama.jpg', 'circe.jpg')]
    if carpeta in ('estrellas', 'espacio'): fs = [os.path.join(PUB, 'planetas', f) for f in ('volcanico.jpg', 'gaseoso.jpg', 'anomalia.jpg')]
    if carpeta in ('mapas', 'terreno'): fs = [os.path.join(PUB, 'edificios', f) for f in ('mina.jpg', 'colonia.jpg')]
    if carpeta == 'unidades': fs = [os.path.join(d, f) for f in ('chaos_lord.jpg', 'legionaries.jpg', 'raptors.jpg')]
    if carpeta in ('modulos', 'recursos') or (not fs and carpeta not in ('mapas', 'terreno', 'estrellas', 'espacio')): fs = [os.path.join(PUB, 'edificios', 'mina.jpg'), os.path.join(PUB, 'naves', 'carguero.jpg')]
    out = []
    for f in [x for x in fs if os.path.exists(x)][:3]:
        im = Image.open(f).convert('RGB'); im.thumbnail((640, 640))
        b = io.BytesIO(); im.save(b, 'JPEG', quality=85)
        out.append({'inline_data': {'mime_type': 'image/jpeg', 'data': base64.b64encode(b.getvalue()).decode()}})
    return out

def pinta(carpeta, k, desc, ratio, ancho, encuadre, refs, key, mod):
    dest = os.path.join(PUB, carpeta, f'{k}.jpg')
    os.makedirs(os.path.dirname(dest), exist_ok=True)
    if isinstance(desc, tuple): ratio, desc = desc  # (proporción propia, descripción)
    # el espacio no lleva banderas ni símbolos: solo el estilo pictórico de la casa
    casa = SPACE if carpeta in ('estrellas', 'espacio') else CASA
    body = {'contents': [{'parts': [{'text': f'{casa}\n\n{encuadre}\nSubject: {desc}.'}, *refs]}],
            'generationConfig': {'responseModalities': ['IMAGE'], 'imageConfig': {'aspectRatio': ratio}}}
    req = urllib.request.Request(f'https://generativelanguage.googleapis.com/v1beta/models/{mod}:generateContent',
                                 data=json.dumps(body).encode(), headers={'Content-Type': 'application/json', 'x-goog-api-key': key})
    for intento in range(3):
        try:
            d = json.load(urllib.request.urlopen(req, timeout=180))
            parts = d['candidates'][0]['content']['parts']
            data = next(p.get('inlineData', p.get('inline_data'))['data'] for p in parts if p.get('inlineData') or p.get('inline_data'))
            im = Image.open(io.BytesIO(base64.b64decode(data))).convert('RGB')
            im = im.resize((ancho, round(im.height * ancho / im.width)), Image.LANCZOS)
            tmp = f'{dest}.tmp'
            im.save(tmp, 'JPEG', quality=86, optimize=True)
            os.replace(tmp, dest)  # atómico: nunca queda una imagen a medias
            return f'✓ {carpeta}/{k}'
        except Exception as e:
            err = str(e)[:120]
    return f'✗ {carpeta}/{k}: {err}'

def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    forzar = '--forzar' in sys.argv
    key, mod = clave(), modelo()
    tareas = []
    LOTES['unidades'] = (*LOTES['unidades'][:3], lote_unidades())
    for carpeta, (ratio, ancho, encuadre, items) in LOTES.items():
        refs = None
        for k, desc in items.items():
            if args and carpeta not in args and f'{carpeta}/{k}' not in args: continue
            if not forzar and any(os.path.exists(os.path.join(PUB, carpeta, f'{k}.{e}')) for e in ('jpg', 'png', 'webp')): continue
            refs = refs if refs is not None else refs_de(carpeta)
            tareas.append((carpeta, k, desc, ratio, ancho, encuadre, refs, key, mod))
    print(f'{len(tareas)} imágenes por pintar con {mod}', flush=True)
    with ThreadPoolExecutor(3) as ex:
        resultados = list(ex.map(lambda t: pinta(*t), tareas))
    fallos = 0
    for r in resultados:
        print(r, flush=True)
        fallos += r.startswith('✗')
    if fallos:
        print(f'{fallos} imágenes sin pintar', file=sys.stderr)
        sys.exit(1)

if __name__ == '__main__':
    main()
