// 🎬 Intro de la Gran Cruzada: «No Throne Owns the Living» (discurso del Rey Anarquista, Suno · circe_studios) con
// el vídeo del trono y cinco escenas en orden con el discurso. Fundidos, zoom lento (Ken Burns) y el discurso
// entero subtitulado con su traducción. El reloj es el del audio: si se corta o se salta, todo va con él.
import { useEffect, useRef, useState } from 'react';
import { getLang, L, useLang } from '../i18n';
import * as sfx from './sfx';

const BASE = `${import.meta.env.BASE_URL}intro/`;
/** Escenas, en segundos del audio. Ajusta aquí si algún corte cae a destiempo. */
const SCENES: { src: string; from: number; to: number; video?: boolean; zoom: [number, number]; pan: [number, number, number, number] }[] = [
  { src: 'rey.mp4', from: 0, to: 10.4, video: true, zoom: [1, 1], pan: [0, 0, 0, 0] }, // «Listen, peoples torn from the empire…»
  { src: 'trono.jpg', from: 10.4, to: 29.1, zoom: [1.02, 1.14], pan: [0, 1, 0, -2] }, // «They call you subjects…»
  { src: 'cadenas.jpg', from: 29.1, to: 56.6, zoom: [1.12, 1.02], pan: [-2, 0, 2, 0] }, // «To every world stripped of its harvest… rise»
  { src: 'barricadas.jpg', from: 56.6, to: 73.8, zoom: [1.03, 1.15], pan: [2, 1, -1, -1] }, // «Warriors of Chaos… let the people choose»
  { src: 'asalto.jpg', from: 73.8, to: 93.2, zoom: [1.15, 1.04], pan: [-1, -1, 2, 1] }, // «…raise the pike. Break the lock!»
  { src: 'idolos.jpg', from: 93.2, to: 129, zoom: [1.02, 1.12], pan: [0, -1, 0, 1] }, // «Leave no empire's decree… fallen idols»
];
/** El discurso entero. Cada frase se ve hasta que empieza la siguiente (y como mucho 12 s). */
const CAPTIONS: { t: number; en: string; es: string; big?: boolean }[] = [
  {
    t: 1.6,
    en: 'Listen, peoples torn from the empire — and from every xenos throne that claims your future.',
    es: 'Escuchad, pueblos arrancados del imperio, y de cada trono xenos que reclama vuestro futuro.',
  },
  { t: 11.2, en: 'They call you subjects.', es: 'Os llaman súbditos.' },
  { t: 15.0, en: 'They call your stolen home a necessary price.', es: 'Llaman a vuestro hogar robado «un precio necesario».' },
  {
    t: 20.0,
    en: 'They dress obedience in sacred words and send your children to die beneath another ruler’s banner.',
    es: 'Visten la obediencia con palabras sagradas y mandan a vuestros hijos a morir bajo el estandarte de otro amo.',
  },
  { t: 26.5, en: 'Reject the name they give your chains.', es: 'Rechazad el nombre que le dan a vuestras cadenas.' },
  {
    t: 29.2,
    en: 'To every world stripped of its harvest, every people ordered to kneel, every voice buried beneath the eagle’s shadow: rise.',
    es: 'A cada mundo despojado de su cosecha, a cada pueblo obligado a arrodillarse, a cada voz enterrada bajo la sombra del águila: alzaos.',
  },
  { t: 43.4, en: 'Take back your names.', es: 'Recuperad vuestros nombres.' },
  { t: 46.3, en: 'Take back the right to choose what comes next.', es: 'Recuperad el derecho a elegir lo que viene.' },
  { t: 51.2, en: 'Let no distant throne decide the shape of your lives.', es: 'Que ningún trono lejano decida la forma de vuestras vidas.' },
  {
    t: 56.7,
    en: 'Warriors of Chaos, hear this: go as the breach in their walls, not as masters in their place.',
    es: 'Guerreros del Caos, escuchad: id como la brecha en sus muros, no como amos en su lugar.',
  },
  { t: 65.4, en: 'Speak first.', es: 'Hablad primero.' },
  { t: 67.6, en: 'Let the people choose freely, without tribute, without fear.', es: 'Que los pueblos elijan libremente, sin tributo, sin miedo.' },
  {
    t: 73.9,
    en: 'But when the false Emperor answers with fire — when his legions come to bind the unbowed — then raise the pike.',
    es: 'Pero cuando el falso Emperador responda con fuego, cuando sus legiones vengan a encadenar a los que no se doblegan, entonces alzad la pica.',
  },
  { t: 83.9, en: 'Break the lock.', es: 'Romped el cerrojo.' },
  { t: 86.4, en: 'Make a road through tyranny!', es: '¡Abrid camino a través de la tiranía!' },
  { t: 89.9, en: 'NO THRONE OWNS THE LIVING!', es: '¡NINGÚN TRONO ES DUEÑO DE LOS VIVOS!', big: true },
  { t: 93.3, en: 'Leave no empire’s decree standing in your wake.', es: 'Que no quede en pie ni un decreto imperial a vuestro paso.' },
  { t: 98.4, en: 'Leave no xenos dominion untouched by the demand for freedom.', es: 'Que ningún dominio xenos quede sin tocar por la exigencia de libertad.' },
  {
    t: 104.6,
    en: 'Let the anarchist wind sweep their laws from the earth, until nothing remains behind us but free peoples, chosen alliances, and fallen idols.',
    es: 'Que el viento anarquista barra sus leyes de la tierra, hasta que tras nosotros no queden más que pueblos libres, alianzas elegidas e ídolos caídos.',
  },
  { t: 118.6, en: 'No eternal throne.', es: 'Ni trono eterno.' },
  { t: 119.4, en: 'No sacred master.', es: 'Ni amo sagrado.' },
];
const TITLE_AT = 123.5; // «Rise. Choose. Advance!»: lo dice el cartel final
const END = 128.4;
const FADE = 1.4;

export default function IntroCruzada({ onDone }: { onDone: () => void }) {
  useLang();
  const audio = useRef<HTMLAudioElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const [t, setT] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const done = useRef(false);
  const finish = () => {
    if (done.current) return;
    done.current = true;
    audio.current?.pause();
    onDone();
  };
  useEffect(() => {
    sfx.stopMusic();
    const a = audio.current!;
    a.volume = 1;
    void a.play().then(
      () => void video.current?.play().catch(() => {}),
      () => setBlocked(true),
    );
    let raf = 0;
    const tick = () => {
      setT(a.currentTime);
      if (a.ended || a.currentTime >= END) return finish();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const k = (e: KeyboardEvent) => (e.key === 'Escape' || e.key === 'Enter') && finish();
    window.addEventListener('keydown', k);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('keydown', k);
      a.pause();
    };
  }, []);
  const start = () => {
    setBlocked(false);
    void audio.current?.play().then(() => void video.current?.play().catch(() => {}));
  };
  // opacidad de cada escena: entra y sale con fundido
  const alpha = (s: (typeof SCENES)[number]) => {
    if (t < s.from - FADE || t > s.to + FADE) return 0;
    const fin = s.from === 0 ? 1 : Math.min(1, (t - s.from + FADE) / FADE);
    const out = s.to >= END ? 1 : Math.min(1, (s.to + FADE - t) / FADE);
    return Math.max(0, Math.min(fin, out));
  };
  const ci = CAPTIONS.reduce((k, c, i) => (t >= c.t ? i : k), -1);
  const capEnd = ci < 0 ? 0 : Math.min(CAPTIONS[ci + 1]?.t ?? TITLE_AT, TITLE_AT, CAPTIONS[ci].t + 12);
  const cap = ci >= 0 && t < capEnd ? CAPTIONS[ci] : null;
  const capA = cap ? Math.min(1, (t - cap.t) / 0.35, (capEnd - t) / 0.35) : 0;
  const titleA = t >= TITLE_AT ? Math.min(1, (t - TITLE_AT) / 1.2, (END - t) / 0.8 + 0.2) : 0;
  const black = t > END - 1.2 ? Math.min(1, (t - (END - 1.2)) / 1.2) : t < 0.6 ? 1 - t / 0.6 : 0;
  return (
    <div className="fixed inset-0 z-[300] overflow-hidden bg-black">
      <audio ref={audio} src={`${BASE}no-throne.mp3`} preload="auto" />
      {SCENES.map((s) => {
        const a = alpha(s);
        if (!a && !(s.video && t < 1)) return null;
        const k = Math.max(0, Math.min(1, (t - s.from) / (s.to - s.from)));
        const z = s.zoom[0] + (s.zoom[1] - s.zoom[0]) * k;
        const x = s.pan[0] + (s.pan[2] - s.pan[0]) * k;
        const y = s.pan[1] + (s.pan[3] - s.pan[1]) * k;
        const style = { opacity: a, transform: `scale(${z}) translate(${x}%, ${y}%)` };
        return s.video ? (
          <video key={s.src} ref={video} src={BASE + s.src} muted playsInline preload="auto" className="absolute inset-0 h-full w-full object-cover" style={style} />
        ) : (
          <img key={s.src} src={BASE + s.src} alt="" className="absolute inset-0 h-full w-full object-cover" style={style} />
        );
      })}
      {/* viñeta y bandas de cine */}
      <div className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(ellipse at center, transparent 45%, rgba(0,0,0,0.75) 100%)' }} />
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[7vh] bg-black" />
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[7vh] bg-black" />
      {/* frases */}
      {cap && (
        <div className="pointer-events-none absolute inset-x-0 bottom-[10vh] mx-auto max-w-[min(1100px,92vw)] px-6 text-center" style={{ opacity: capA }}>
          <div
            className={`font-display font-bold uppercase tracking-wider drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)] ${cap.big ? 'text-[min(6vw,64px)] text-red-500' : 'text-[min(2.4vw,26px)] text-white'}`}
          >
            {cap.en}
          </div>
          <div className="mt-1 text-[min(1.8vw,17px)] italic text-slate-300 drop-shadow-[0_2px_6px_rgba(0,0,0,0.9)]">{getLang() === 'en' ? '' : cap.es}</div>
        </div>
      )}
      {/* cartel final */}
      {titleA > 0 && (
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center bg-black/55 text-center" style={{ opacity: titleA }}>
          <div className="font-display text-[min(3vw,28px)] font-bold uppercase tracking-[0.5em] text-slate-300">Rise · Choose · Advance</div>
          <div className="mt-3 font-display text-[min(9vw,110px)] font-bold uppercase leading-none tracking-wider text-red-600 drop-shadow-[0_0_30px_rgba(220,38,38,0.6)]">The Anarchist Wind</div>
          <div className="mt-3 font-display text-[min(3.4vw,34px)] font-bold uppercase tracking-[0.4em] text-slate-200">{L('La Gran Cruzada', 'The Great Crusade')}</div>
        </div>
      )}
      <div className="pointer-events-none absolute inset-0 bg-black" style={{ opacity: black }} />
      {blocked && (
        <button onClick={start} className="absolute inset-0 flex items-center justify-center bg-black/70 font-display text-2xl font-bold uppercase tracking-widest text-red-400">
          ▶ {L('Pulsa para empezar', 'Click to start')}
        </button>
      )}
      <button
        onClick={finish}
        className="absolute bottom-[8vh] right-4 z-10 rounded-lg border border-white/20 bg-black/60 px-3 py-1 text-[12px] text-slate-300 hover:bg-white/10"
        title={L('Saltar la intro (Esc)', 'Skip intro (Esc)')}
      >
        {L('Saltar ⏭', 'Skip ⏭')}
      </button>
    </div>
  );
}
