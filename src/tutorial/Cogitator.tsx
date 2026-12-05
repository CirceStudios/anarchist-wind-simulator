// El Cogitador: máquina poseída con pantalla CRT, pinchos, cadenas y tentáculos.
import { Mood } from './scenes';

interface Props {
  mood: Mood;
  talking: boolean;
  walking: boolean;
  facing: 'left' | 'right';
  size?: number;
}

const FACE: Record<Mood, { browL: string; browR: string; pupil: [number, number]; eye: number; mouth: 'grin' | 'open' | 'flat' | 'wavy' | 'evil' }> = {
  feliz: { browL: 'M44 34 Q49 31 54 33', browR: 'M66 33 Q71 31 76 34', pupil: [0, 0], eye: 5.2, mouth: 'grin' },
  emocionado: { browL: 'M44 31 Q49 27 54 30', browR: 'M66 30 Q71 27 76 31', pupil: [0, -0.5], eye: 6, mouth: 'open' },
  pensando: { browL: 'M44 35 L54 35', browR: 'M66 31 Q71 27 76 30', pupil: [1.4, -1.6], eye: 5, mouth: 'flat' },
  preocupado: { browL: 'M44 33 Q49 31 54 30', browR: 'M66 30 Q71 31 76 33', pupil: [0, 0.8], eye: 5.4, mouth: 'wavy' },
  malvado: { browL: 'M44 31 L55 36', browR: 'M65 36 L76 31', pupil: [0, 0.6], eye: 4.8, mouth: 'evil' },
};

export default function Cogitator({ mood, talking, walking, facing, size = 96 }: Props) {
  const f = FACE[mood];
  const flip = facing === 'left' ? 'scale(-1,1) translate(-120,0)' : undefined;

  return (
    <svg
      width={size}
      height={size * 0.95}
      viewBox="0 0 120 114"
      className={`cogitator ${walking ? 'is-walking' : ''} ${talking ? 'is-talking' : ''}`}
      style={{ overflow: 'visible' }}
    >
      <defs>
        <linearGradient id="cog-rust" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8a7564" />
          <stop offset="0.5" stopColor="#5d4a3d" />
          <stop offset="1" stopColor="#3b2d25" />
        </linearGradient>
        <linearGradient id="cog-side" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#3a2c24" />
          <stop offset="1" stopColor="#5a463a" />
        </linearGradient>
        <radialGradient id="cog-screen" cx="0.5" cy="0.45" r="0.7">
          <stop offset="0" stopColor="#2f4a34" />
          <stop offset="1" stopColor="#0f1a12" />
        </radialGradient>
        <linearGradient id="cog-tent" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#9b5a93" />
          <stop offset="1" stopColor="#6b3566" />
        </linearGradient>
        <pattern id="cog-scan" width="2" height="2" patternUnits="userSpaceOnUse">
          <rect width="2" height="1" fill="rgba(0,0,0,0.25)" />
        </pattern>
      </defs>

      {/* sombra */}
      <ellipse cx="60" cy="108" rx="42" ry="5" fill="rgba(0,0,0,0.45)" className="cog-shadow" />

      <g transform={flip}>
        {/* cables por el suelo */}
        <g stroke="#2a2a2a" strokeWidth="1.6" fill="none" strokeLinecap="round">
          <path d="M40 92 Q30 104 14 106" />
          <path d="M52 94 Q50 106 40 110" />
          <path d="M70 94 Q76 106 90 108" />
          <path d="M80 92 Q96 100 108 104" />
        </g>

        {/* tentáculos-patas */}
        <g fill="none" stroke="url(#cog-tent)" strokeLinecap="round">
          <path className="cog-tent t1" d="M28 86 Q14 92 10 104 Q8 110 14 108" strokeWidth="5" />
          <path className="cog-tent t2" d="M46 92 Q40 102 34 108" strokeWidth="5.5" />
          <path className="cog-tent t3" d="M78 92 Q86 102 92 108" strokeWidth="5.5" />
          <path className="cog-tent t4" d="M92 84 Q108 88 110 100 Q112 108 104 106" strokeWidth="5" />
          <path className="cog-tent t5" d="M22 62 Q6 56 8 40 Q9 32 15 34" strokeWidth="4.5" />
          <path className="cog-tent t6" d="M100 66 Q116 60 114 48 Q113 42 108 44" strokeWidth="4" />
        </g>

        <g className="cog-body">
          {/* pinchos */}
          <g fill="#6f6a66" stroke="#2c2a28" strokeWidth="0.6">
            {[24, 33, 42, 51, 60, 69, 78, 87, 96].map((x, i) => (
              <polygon key={x} points={`${x - 3},20 ${x + 3},20 ${x + (i % 2 ? 1 : -1)},${i % 3 === 0 ? 2 : 7}`} />
            ))}
            <polygon points="18,30 20,24 4,20" />
            <polygon points="102,28 100,22 116,16" />
          </g>

          {/* lateral */}
          <polygon points="14,26 24,20 24,92 14,86" fill="url(#cog-side)" stroke="#221a15" strokeWidth="0.8" />
          {/* caja frontal */}
          <rect x="24" y="20" width="80" height="72" rx="4" fill="url(#cog-rust)" stroke="#221a15" strokeWidth="1" />
          {/* manchas de óxido y sangre */}
          <circle cx="98" cy="30" r="3" fill="#6b1e1a" opacity="0.7" />
          <circle cx="30" cy="84" r="2.4" fill="#7a3a1e" opacity="0.6" />
          <path d="M96 24 L97 34" stroke="#5b1512" strokeWidth="1.2" opacity="0.7" />

          {/* cadena */}
          <g fill="none" stroke="#a8a29e" strokeWidth="1.2">
            {[0, 1, 2, 3, 4].map((i) => (
              <ellipse key={i} cx={26 + i * 5} cy={21 + i * 1.6} rx="2.6" ry="1.5" transform={`rotate(${i % 2 ? 60 : 20} ${26 + i * 5} ${21 + i * 1.6})`} />
            ))}
          </g>

          {/* marco de la pantalla */}
          <rect x="32" y="25" width="56" height="44" rx="6" fill="#4a4440" stroke="#1d1a18" strokeWidth="1.2" />
          <rect x="35" y="28" width="50" height="38" rx="5" fill="url(#cog-screen)" />
          {/* texto verde de fondo */}
          <g fill="#7cf29a" opacity="0.35" fontSize="2.6" fontFamily="monospace">
            <text x="37" y="32">+++ 0110 CHAOS 1000</text>
            <text x="37" y="64">RENEGADE.RAIDERS.EXE</text>
          </g>

          {/* calavera */}
          <g className="cog-face">
            <path d="M60 31 C48 31 43 39 43 46 C43 52 46 55 49 57 L49 61 L71 61 L71 57 C74 55 77 52 77 46 C77 39 72 31 60 31 Z" fill="#efe6c6" />
            <path d={f.browL} stroke="#1a1a1a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <path d={f.browR} stroke="#1a1a1a" strokeWidth="1.8" fill="none" strokeLinecap="round" />
            <g className="cog-eyes">
              <circle cx="50" cy="44" r={f.eye} fill="#fff" stroke="#1a1a1a" strokeWidth="1" />
              <circle cx="70" cy="44" r={f.eye} fill="#fff" stroke="#1a1a1a" strokeWidth="1" />
              <circle cx={50 + f.pupil[0]} cy={44 + f.pupil[1]} r="2.2" fill="#111" />
              <circle cx={70 + f.pupil[0]} cy={44 + f.pupil[1]} r="2.2" fill="#111" />
            </g>
            <path d="M58.5 51 L60 48.5 L61.5 51 Z" fill="#1a1a1a" />
            <g className="cog-mouth">
              {f.mouth === 'grin' && (
                <>
                  <path d="M51 54 Q60 59 69 54" stroke="#1a1a1a" strokeWidth="1.5" fill="#2a1a12" />
                  <rect x="57" y="55" width="2.8" height="3.4" fill="#fff" stroke="#1a1a1a" strokeWidth="0.4" />
                  <rect x="60.2" y="55" width="2.8" height="3.4" fill="#fff" stroke="#1a1a1a" strokeWidth="0.4" />
                </>
              )}
              {f.mouth === 'open' && (
                <>
                  <path d="M50 53 Q60 63 70 53 Z" fill="#2a1a12" stroke="#1a1a1a" strokeWidth="1.2" />
                  <rect x="57" y="53.4" width="2.8" height="3.4" fill="#fff" />
                  <rect x="60.2" y="53.4" width="2.8" height="3.4" fill="#fff" />
                </>
              )}
              {f.mouth === 'flat' && (
                <>
                  <path d="M53 55.5 L67 55" stroke="#1a1a1a" strokeWidth="1.5" />
                  <rect x="58.4" y="55.6" width="2.6" height="2.8" fill="#fff" stroke="#1a1a1a" strokeWidth="0.4" />
                </>
              )}
              {f.mouth === 'wavy' && <path d="M51 56 Q54 54 57 56 T63 56 T69 56" stroke="#1a1a1a" strokeWidth="1.5" fill="none" />}
              {f.mouth === 'evil' && (
                <>
                  <path d="M48 52 Q60 62 72 52 Q60 57 48 52 Z" fill="#2a1a12" stroke="#1a1a1a" strokeWidth="1.2" />
                  <path d="M53 54 L55 57 L57 55 L59 57.5 L61 55.2 L63 57.5 L65 55 L67 56.6" stroke="#fff" strokeWidth="0.9" fill="none" />
                </>
              )}
            </g>
          </g>
          <rect x="35" y="28" width="50" height="38" rx="5" fill="url(#cog-scan)" />
          <rect x="35" y="28" width="50" height="38" rx="5" fill="none" stroke="#7cf29a" strokeOpacity="0.25" />

          {/* panel inferior */}
          <rect x="30" y="73" width="68" height="15" rx="2" fill="#4b3d33" stroke="#221a15" strokeWidth="0.8" />
          <circle cx="40" cy="80.5" r="3.2" fill="#2a2420" stroke="#8a7a6a" strokeWidth="0.8" />
          <line x1="40" y1="80.5" x2="42" y2="78.5" stroke="#d6c8b0" strokeWidth="0.8" />
          <rect x="70" y="76" width="2" height="8" fill="#8a7a6a" />
          <rect x="76" y="75" width="2" height="9" fill="#8a7a6a" />
          <circle cx="88" cy="78" r="1.8" fill="#ef4444" className="cog-led-r" />
          <circle cx="93" cy="78" r="1.8" fill="#22c55e" className="cog-led-g" />
          {/* estrella del caos */}
          <g transform="translate(56 80.5)" stroke="#a89c8c" strokeWidth="0.9">
            {[0, 45, 90, 135].map((a) => (
              <line key={a} x1="-5" y1="0" x2="5" y2="0" transform={`rotate(${a})`} />
            ))}
            <circle r="1.6" fill="#4b3d33" />
          </g>
          {/* estandarte */}
          <g transform="translate(104 30)">
            <line x1="0" y1="-12" x2="0" y2="10" stroke="#6f6a66" strokeWidth="1" />
            <path d="M0 -10 L10 -10 L9 6 L5 3 L1 7 Z" fill="#d9ccae" stroke="#7a6a5a" strokeWidth="0.5" className="cog-flag" />
            <circle cx="5" cy="-4" r="2" fill="#3a2c24" />
          </g>
        </g>
      </g>
    </svg>
  );
}
