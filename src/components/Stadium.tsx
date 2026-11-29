import { mulberry32 } from "../game/rng";

const rng = mulberry32(300);
const between = (lo: number, hi: number) => lo + rng() * (hi - lo);

const towers = Array.from({ length: 46 }, (_, i) => {
  const width = between(26, 58);
  const x = i * 36 + between(-10, 10) - 20;
  const centre = Math.abs(x - 800) / 800;
  const height = between(60, 150) + (rng() < 0.22 ? between(70, 170) : 0) + (1 - centre) * 30;
  return { x, width, height, spire: rng() < 0.3, shade: Math.floor(rng() * 3), far: i % 2 === 0 };
});
const stars = Array.from({ length: 120 }, () => ({ x: between(0, 1600), y: between(0, 520), r: between(0.5, 1.7), o: between(0.3, 1) }));
const clouds = [
  [180, 150, 1.25], [520, 70, 0.8], [760, 230, 1.0], [1080, 110, 1.35], [1400, 250, 0.95], [1330, 60, 0.6], [60, 330, 0.8], [960, 380, 0.7],
].map(([x, y, s]) => ({ x, y, s }));

function Floodlight({ x }: { x: number }) {
  return (
    <g>
      <polygon className="beam" points={`${x - 34},372 ${x + 34},372 ${x + 330},900 ${x - 330},900`} />
      <rect className="pole" x={x - 5} y={380} width={10} height={260} />
      <rect className="pole" x={x - 40} y={338} width={80} height={50} rx={5} transform={`rotate(-6 ${x} 363)`} />
      {[0, 1, 2].flatMap((row) =>
        [0, 1, 2, 3, 4].map((col) => (
          <circle key={`${row}-${col}`} className="lamp" cx={x - 28 + col * 14} cy={350 + row * 13} r={4.6} transform={`rotate(-6 ${x} 363)`} />
        )),
      )}
    </g>
  );
}

/** The whole backdrop is drawn here so the page ships no artwork files. Day and night are two palettes in CSS. */
export function Stadium() {
  return (
    <svg className="stadium" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="sky-top" />
          <stop offset="0.55" className="sky-mid" />
          <stop offset="1" className="sky-low" />
        </linearGradient>
        <linearGradient id="grass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="grass-far" />
          <stop offset="1" className="grass-near" />
        </linearGradient>
        <linearGradient id="pitch" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="pitch-far" />
          <stop offset="1" className="pitch-near" />
        </linearGradient>
        <pattern id="crowd" width="14" height="12" patternUnits="userSpaceOnUse">
          <rect width="14" height="12" className="stand" />
          <rect x="1" y="2" width="4" height="3" className="fan-a" />
          <rect x="8" y="1" width="4" height="3" className="fan-b" />
          <rect x="4" y="7" width="4" height="3" className="fan-c" />
          <rect x="11" y="8" width="3" height="3" className="fan-a" />
        </pattern>
        <radialGradient id="sun" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" className="sun-core" />
          <stop offset="0.55" className="sun-core" />
          <stop offset="1" className="sun-edge" />
        </radialGradient>
        <clipPath id="field">
          <path d="M-100 900 L-100 742 Q800 588 1700 742 L1700 900 Z" />
        </clipPath>
      </defs>

      <rect width="1600" height="640" fill="url(#sky)" />
      <g className="stars">
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} opacity={s.o} />
        ))}
      </g>
      <circle className="sun" cx="800" cy="604" r="120" fill="url(#sun)" />
      <g className="clouds">
        {clouds.map((c, i) => (
          <g key={i} transform={`translate(${c.x} ${c.y}) scale(${c.s})`}>
            <ellipse cx="0" cy="0" rx="74" ry="24" />
            <ellipse cx="-34" cy="-16" rx="38" ry="24" />
            <ellipse cx="18" cy="-24" rx="46" ry="32" />
            <ellipse cx="58" cy="-8" rx="32" ry="20" />
          </g>
        ))}
      </g>

      {towers.map((t, i) => (
        <g key={i} className={t.far ? "tower far" : `tower shade-${t.shade}`}>
          <rect x={t.x} y={640 - t.height} width={t.width} height={t.height + 10} />
          {t.spire && <polygon points={`${t.x + t.width / 2 - 5},${640 - t.height} ${t.x + t.width / 2},${610 - t.height} ${t.x + t.width / 2 + 5},${640 - t.height}`} />}
          {!t.far &&
            Array.from({ length: Math.floor(t.height / 16) }, (_, row) => (
              <rect key={row} className="windows" x={t.x + 5} y={648 - t.height + row * 16} width={t.width - 10} height={4} />
            ))}
        </g>
      ))}

      <Floodlight x={420} />
      <Floodlight x={1180} />

      <path className="stand-roof" d="M-100 626 Q800 566 1700 626 L1700 650 Q800 590 -100 650 Z" />
      <path fill="url(#crowd)" d="M-100 642 Q800 584 1700 642 L1700 760 Q800 640 -100 760 Z" />
      <path className="hoarding" d="M-100 742 Q800 588 1700 742 L1700 758 Q800 604 -100 758 Z" />

      <path fill="url(#grass)" d="M-100 900 L-100 752 Q800 598 1700 752 L1700 900 Z" />
      <g clipPath="url(#field)" className="stripes">
        {Array.from({ length: 13 }, (_, i) => (
          <polygon key={i} points={`${800 + (i - 6.5) * 150},600 ${800 + (i - 6) * 150},600 ${800 + (i - 6) * 520},900 ${800 + (i - 6.5) * 520},900`} />
        ))}
      </g>
      <path className="rope" d="M-100 812 Q800 640 1700 812" />
      <polygon fill="url(#pitch)" points="752,684 848,684 912,900 688,900" />
      <g className="crease">
        <line x1="738" y1="702" x2="862" y2="702" />
        <line x1="756" y1="690" x2="844" y2="690" />
        <line x1="758" y1="690" x2="754" y2="702" />
        <line x1="842" y1="690" x2="846" y2="702" />
      </g>
      <rect className="vignette" width="1600" height="900" />
    </svg>
  );
}
