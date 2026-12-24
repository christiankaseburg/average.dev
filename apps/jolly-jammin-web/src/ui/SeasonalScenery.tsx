import { Box } from '@chakra-ui/react';
import type { SeasonId } from '../season/season';

export interface SeasonalSceneryProps {
  season: SeasonId;
}

function WinterPine({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="74" rx="46" ry="10" fill="#B8DDF3" opacity="0.7" />
      <rect x="-8" y="48" width="16" height="26" rx="4" fill="#8A5E42" stroke="#5E3D28" strokeWidth="2.5" />
      <path d="M-56 50 L0 -20 L56 50 Q0 62 -56 50 Z" fill="#3D8A70" stroke="#285F4D" strokeWidth="3" strokeLinejoin="round" />
      <path d="M-30 17 Q-12 24 0 12 Q14 25 32 18 L0 -20 Z" fill="#F2F9FF" opacity="0.96" />
      <path d="M-46 14 L0 -52 L46 14 Q0 24 -46 14 Z" fill="#469A7E" stroke="#285F4D" strokeWidth="3" strokeLinejoin="round" />
      <path d="M-24 -18 Q-10 -12 0 -22 Q12 -10 25 -17 L0 -52 Z" fill="#F5FBFF" opacity="0.97" />
      <path d="M-34 -20 L0 -80 L34 -20 Q0 -12 -34 -20 Z" fill="#52AC8D" stroke="#285F4D" strokeWidth="3" strokeLinejoin="round" />
      <path d="M-20 -46 Q-8 -40 0 -49 Q10 -39 20 -45 L0 -80 Z" fill="#FFFFFF" />
    </g>
  );
}

function WinterScenery() {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      style={{ width: '100%', height: '100%', display: 'block' }}
      aria-hidden="true"
    >
      {/* Subtle sky snowflakes */}
      <g fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity="0.55">
        <g transform="translate(225 180) scale(0.95)">
          <line x1="0" y1="-22" x2="0" y2="22" />
          <line x1="-19" y1="-11" x2="19" y2="11" />
          <line x1="19" y1="-11" x2="-19" y2="11" />
        </g>
        <g transform="translate(1220 205) scale(1.15)">
          <line x1="0" y1="-22" x2="0" y2="22" />
          <line x1="-19" y1="-11" x2="19" y2="11" />
          <line x1="19" y1="-11" x2="-19" y2="11" />
        </g>
        <g transform="translate(135 370) scale(0.65)" opacity="0.7">
          <line x1="0" y1="-22" x2="0" y2="22" />
          <line x1="-19" y1="-11" x2="19" y2="11" />
          <line x1="19" y1="-11" x2="-19" y2="11" />
        </g>
      </g>

      {/* Distant snow hills */}
      <path d="M0 640 Q260 540 540 620 T1120 605 T1440 630 L1440 900 L0 900 Z" fill="#E3F2FC" />
      <path d="M0 695 Q320 610 680 695 T1440 675 L1440 900 L0 900 Z" fill="#EEF7FE" />

      {/* Framing snow-dusted pine trees */}
      <WinterPine x={135} y={620} scale={1.55} />
      <WinterPine x={25} y={685} scale={1.05} />
      <WinterPine x={1305} y={625} scale={1.55} />
      <WinterPine x={1415} y={690} scale={1.0} />

      {/* Foreground snow drift */}
      <path d="M0 785 Q240 735 500 795 T1040 770 T1440 790 L1440 900 L0 900 Z" fill="#FFFFFF" opacity="0.92" />
    </svg>
  );
}

function BlossomTree({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="76" rx="52" ry="11" fill="#80C88F" opacity="0.45" />
      <path d="M-10 74 Q-7 25 -14 -4 L12 -4 Q7 25 12 74 Z" fill="#8E6045" stroke="#5E3D28" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="-38" cy="-12" r="34" fill="#FFB2CE" stroke="#CF6B94" strokeWidth="2.5" />
      <circle cx="38" cy="-10" r="32" fill="#FFBFD7" stroke="#CF6B94" strokeWidth="2.5" />
      <circle cx="0" cy="-42" r="42" fill="#FFA4C5" stroke="#CF6B94" strokeWidth="2.5" />
      <circle cx="-18" cy="-22" r="26" fill="#FFD1E3" />
      <circle cx="20" cy="-28" r="24" fill="#FFD9E8" />
    </g>
  );
}

function Daisy({ x, y, petal = '#FFFFFF' }: { x: number; y: number; petal?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle cx="0" cy="-6" r="4.5" fill={petal} />
      <circle cx="6" cy="-1" r="4.5" fill={petal} />
      <circle cx="4" cy="5.5" r="4.5" fill={petal} />
      <circle cx="-4" cy="5.5" r="4.5" fill={petal} />
      <circle cx="-6" cy="-1" r="4.5" fill={petal} />
      <circle cx="0" cy="0" r="4.2" fill="#FFD458" />
    </g>
  );
}

function SpringScenery() {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      style={{ width: '100%', height: '100%', display: 'block' }}
      aria-hidden="true"
    >
      {/* Soft clouds */}
      <g fill="#FFFFFF" opacity="0.65">
        <path d="M180 175a28 28 0 0 1 52-10 34 34 0 0 1 58 10 22 22 0 0 1 4 42H184a22 22 0 0 1-4-42z" />
        <path d="M1140 160a24 24 0 0 1 44-8 30 30 0 0 1 52 8 20 20 0 0 1 4 38h-96a20 20 0 0 1-4-38z" />
      </g>

      {/* Rolling green meadow hills */}
      <path d="M0 645 Q280 545 580 625 T1180 610 T1440 635 L1440 900 L0 900 Z" fill="#B6E6BE" />
      <path d="M0 700 Q340 620 710 700 T1440 680 L1440 900 L0 900 Z" fill="#98DA9E" />

      {/* Framing cherry blossom trees */}
      <BlossomTree x={135} y={625} scale={1.45} />
      <BlossomTree x={25} y={700} scale={0.95} />
      <BlossomTree x={1305} y={630} scale={1.45} />
      <BlossomTree x={1415} y={700} scale={0.92} />

      {/* Foreground meadow + wildflowers */}
      <path d="M0 780 Q260 735 560 790 T1120 770 T1440 785 L1440 900 L0 900 Z" fill="#82CC8E" />
      <Daisy x={180} y={815} />
      <Daisy x={255} y={838} petal="#FFD7E6" />
      <Daisy x={355} y={810} />
      <Daisy x={1090} y={812} petal="#FFF0A8" />
      <Daisy x={1195} y={835} />
      <Daisy x={1275} y={808} petal="#FFD7E6" />
    </svg>
  );
}

function PalmTree({ x, y, flip = 1, scale = 1 }: { x: number; y: number; flip?: number; scale?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale * flip} ${scale})`}>
      <ellipse cx="0" cy="88" rx="46" ry="10" fill="#D49E48" opacity="0.45" />
      <path d="M-8 88 Q-12 20 8 -58 L22 -52 Q4 20 12 88 Z" fill="#B57A4A" stroke="#7A4C28" strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M12 -52 Q-25 -78 -62 -52 Q-28 -50 12 -52 Z" fill="#3BA56A" stroke="#226841" strokeWidth="2.2" />
      <path d="M12 -52 Q-18 -108 -52 -96 Q-18 -74 12 -52 Z" fill="#4EC17E" stroke="#226841" strokeWidth="2.2" />
      <path d="M12 -52 Q48 -102 78 -72 Q42 -58 12 -52 Z" fill="#3BA56A" stroke="#226841" strokeWidth="2.2" />
      <path d="M12 -52 Q52 -66 78 -24 Q42 -36 12 -52 Z" fill="#5BD18B" stroke="#226841" strokeWidth="2.2" />
      <circle cx="8" cy="-42" r="7" fill="#7A4C28" />
      <circle cx="20" cy="-42" r="7" fill="#8C5930" />
    </g>
  );
}

function SummerScenery() {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      style={{ width: '100%', height: '100%', display: 'block' }}
      aria-hidden="true"
    >
      {/* Warm glowing sun */}
      <circle cx="1235" cy="185" r="88" fill="#FFE680" opacity="0.4" />
      <circle cx="1235" cy="185" r="56" fill="#FFD458" opacity="0.88" />

      {/* Fluffy sky clouds */}
      <g fill="#FFFFFF" opacity="0.78">
        <path d="M150 190a30 30 0 0 1 56-12 36 36 0 0 1 62 12 22 22 0 0 1 4 42H154a22 22 0 0 1-4-42z" />
        <path d="M980 145a22 22 0 0 1 40-8 28 28 0 0 1 48 8 18 18 0 0 1 4 34h-88a18 18 0 0 1-4-34z" />
      </g>

      {/* Turquoise ocean */}
      <rect x="0" y="615" width="1440" height="285" fill="#57C9E8" />
      <path d="M0 655 Q240 635 480 655 T960 655 T1440 655 L1440 900 L0 900 Z" fill="#42B7D9" />
      <path d="M0 700 Q260 682 520 700 T1040 700 T1440 700 L1440 900 L0 900 Z" fill="#FFFFFF" opacity="0.65" />

      {/* Golden sandy beach */}
      <path d="M0 720 Q360 665 760 728 T1440 705 L1440 900 L0 900 Z" fill="#FDE19C" />
      <path d="M0 795 Q290 755 620 805 T1220 780 T1440 798 L1440 900 L0 900 Z" fill="#F7CE73" />

      {/* Beach umbrella on right dune */}
      <g transform="translate(1205 710) rotate(11)">
        <line x1="0" y1="-48" x2="0" y2="54" stroke="#8E6045" strokeWidth="7" strokeLinecap="round" />
        <path d="M-64 -26 A64 46 0 0 1 64 -26 Z" fill="#F2556D" stroke="#A62039" strokeWidth="2.5" />
        <path d="M-24 -26 A28 46 0 0 1 24 -26 Z" fill="#FFFDF5" />
      </g>

      {/* Framing palm trees */}
      <PalmTree x={115} y={645} flip={1} scale={1.38} />
      <PalmTree x={1335} y={650} flip={-1} scale={1.3} />
    </svg>
  );
}

function AutumnTree({
  x,
  y,
  scale = 1,
  mainColor,
  hiColor,
  stroke,
}: {
  x: number;
  y: number;
  scale?: number;
  mainColor: string;
  hiColor: string;
  stroke: string;
}) {
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <ellipse cx="0" cy="76" rx="54" ry="11" fill="#C77B3B" opacity="0.35" />
      <path d="M-10 74 Q-7 25 -14 -4 L12 -4 Q7 25 12 74 Z" fill="#7D5037" stroke="#523220" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="-36" cy="-10" r="34" fill={mainColor} stroke={stroke} strokeWidth="2.5" />
      <circle cx="38" cy="-8" r="32" fill={mainColor} stroke={stroke} strokeWidth="2.5" />
      <circle cx="0" cy="-42" r="44" fill={hiColor} stroke={stroke} strokeWidth="2.5" />
      <circle cx="-18" cy="-22" r="26" fill={hiColor} opacity="0.7" />
    </g>
  );
}

function FallScenery() {
  return (
    <svg
      viewBox="0 0 1440 900"
      preserveAspectRatio="xMidYMax slice"
      style={{ width: '100%', height: '100%', display: 'block' }}
      aria-hidden="true"
    >
      {/* Rolling warm amber hills */}
      <path d="M0 640 Q270 545 560 625 T1140 605 T1440 630 L1440 900 L0 900 Z" fill="#F8CFA2" />
      <path d="M0 700 Q340 618 690 698 T1440 680 L1440 900 L0 900 Z" fill="#F1B87C" />

      {/* Framing autumn trees */}
      <AutumnTree x={135} y={625} scale={1.45} mainColor="#E05A2B" hiColor="#F28C38" stroke="#8C2F12" />
      <AutumnTree x={20} y={695} scale={1.0} mainColor="#D4A024" hiColor="#F4C744" stroke="#875E08" />
      <AutumnTree x={1305} y={630} scale={1.45} mainColor="#D1432A" hiColor="#EC7236" stroke="#7E2012" />
      <AutumnTree x={1418} y={698} scale={0.96} mainColor="#DE8D22" hiColor="#F7BE45" stroke="#8C4F0B" />

      {/* Foreground golden hills + leaf piles */}
      <path d="M0 780 Q250 738 520 792 T1060 772 T1440 788 L1440 900 L0 900 Z" fill="#E39B56" />
      <g>
        <ellipse cx="185" cy="798" rx="46" ry="14" fill="#D95324" opacity="0.85" />
        <ellipse cx="215" cy="804" rx="34" ry="11" fill="#F5B731" opacity="0.88" />
        <ellipse cx="1235" cy="802" rx="48" ry="14" fill="#C93F22" opacity="0.85" />
        <ellipse cx="1205" cy="808" rx="34" ry="11" fill="#F29430" opacity="0.88" />
      </g>
    </svg>
  );
}

/** Full-bleed flat-storybook seasonal environment landscape behind page cards. */
export function SeasonalScenery({ season }: SeasonalSceneryProps) {
  return (
    <Box
      position="fixed"
      inset="0"
      pointerEvents="none"
      zIndex={0}
      overflow="hidden"
      data-testid="seasonal-scenery"
      data-season={season}
    >
      {season === 'spring' ? (
        <SpringScenery />
      ) : season === 'summer' ? (
        <SummerScenery />
      ) : season === 'fall' ? (
        <FallScenery />
      ) : (
        <WinterScenery />
      )}
    </Box>
  );
}
