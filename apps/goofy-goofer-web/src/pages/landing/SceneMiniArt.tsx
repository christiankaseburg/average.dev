import { Box } from '@chakra-ui/react';
import type { SeasonId } from '../../season/season';

export interface SceneMiniArtProps {
  kind: 'host' | 'parties';
  season: SeasonId;
}

const SEASON_GROUND: Readonly<Record<SeasonId, { sky: string; ground: string; tree: string }>> = {
  winter: { sky: '#DDF0FC', ground: '#F4FAFF', tree: '#429B7B' },
  spring: { sky: '#E3F7EB', ground: '#9ADBA0', tree: '#FFA8CA' },
  summer: { sky: '#C8F0FF', ground: '#FDE19C', tree: '#43B874' },
  fall: { sky: '#FFE4C7', ground: '#F0B675', tree: '#E0622C' },
};

/** Small storybook SVG artwork tile matching the two option cards on the home page. */
export function SceneMiniArt({ kind, season }: SceneMiniArtProps) {
  const palette = SEASON_GROUND[season];

  return (
    <Box
      w={{ base: '84px', sm: '104px' }}
      h={{ base: '84px', sm: '104px' }}
      flexShrink={0}
      borderRadius="2xl"
      overflow="hidden"
      borderWidth="2px"
      borderColor="white"
      boxShadow="0 8px 18px -10px rgba(24, 67, 94, 0.35)"
      style={{ background: palette.sky }}
      aria-hidden="true"
    >
      {kind === 'host' ? (
        <svg viewBox="0 0 112 112" width="100%" height="100%">
          {/* Bunting banner */}
          <path d="M8 22 Q56 40 104 20" fill="none" stroke="#855D0B" strokeWidth="2.5" />
          <path d="M22 26l6 13 7-11z" fill="#F2556D" />
          <path d="M44 30l6 13 7-12z" fill="#FFD458" />
          <path d="M68 29l6 13 7-13z" fill="#3BA5DE" />
          {/* Hill ground */}
          <path d="M0 78 Q56 64 112 78 L112 112 L0 112 Z" fill={palette.ground} />
          {/* Small seasonal tree */}
          <rect x="18" y="64" width="6" height="16" rx="2" fill="#7D5037" />
          <circle cx="21" cy="58" r="13" fill={palette.tree} />
          {/* Cozy campfire */}
          <ellipse cx="76" cy="84" rx="14" ry="4" fill="#9E6E46" opacity="0.55" />
          <rect x="65" y="80" width="22" height="5" rx="2.5" fill="#7A4C28" transform="rotate(-12 76 82)" />
          <rect x="65" y="80" width="22" height="5" rx="2.5" fill="#5E3A1E" transform="rotate(12 76 82)" />
          <path d="M76 58 C84 68 87 75 76 82 C65 75 68 68 76 58 Z" fill="#F59E0B" />
          <path d="M76 66 C80 71 82 76 76 80 C70 76 72 71 76 66 Z" fill="#FFE680" />
          {/* Big party star */}
          <path d="M52 44l3.5 7 7.5 1-5.5 5.2 1.3 7.4L52 61l-6.8 3.6 1.3-7.4L41 52l7.5-1L52 44z" fill="#FFD458" stroke="#A66D06" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      ) : (
        <svg viewBox="0 0 112 112" width="100%" height="100%">
          {/* Soft clouds */}
          <circle cx="24" cy="24" r="10" fill="#FFFFFF" opacity="0.8" />
          <circle cx="34" cy="24" r="12" fill="#FFFFFF" opacity="0.8" />
          <circle cx="88" cy="20" r="9" fill="#FFFFFF" opacity="0.75" />
          {/* Ground */}
          <path d="M0 78 Q56 66 112 78 L112 112 L0 112 Z" fill={palette.ground} />
          {/* Cute castle clubhouse */}
          <rect x="28" y="48" width="56" height="36" rx="4" fill="#CBE6F7" stroke="#5389B0" strokeWidth="2.5" />
          <rect x="22" y="34" width="16" height="50" rx="3" fill="#B6DCF4" stroke="#5389B0" strokeWidth="2.5" />
          <rect x="74" y="34" width="16" height="50" rx="3" fill="#B6DCF4" stroke="#5389B0" strokeWidth="2.5" />
          <path d="M18 35 L30 16 L42 35 Z" fill="#F2556D" stroke="#931427" strokeWidth="2" strokeLinejoin="round" />
          <path d="M70 35 L82 16 L94 35 Z" fill="#3BA5DE" stroke="#18435E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M46 84 V66 A10 10 0 0 1 66 66 V84 Z" fill="#8A5E42" stroke="#5E3D28" strokeWidth="2.2" />
          {/* Two little friend silhouettes */}
          <circle cx="20" cy="82" r="7" fill="#F2556D" stroke="#931427" strokeWidth="2" />
          <circle cx="20" cy="72" r="5" fill="#FFE0B5" stroke="#8A5E42" strokeWidth="1.6" />
          <circle cx="92" cy="82" r="7" fill="#2E8B57" stroke="#154A2F" strokeWidth="2" />
          <circle cx="92" cy="72" r="5" fill="#FFE0B5" stroke="#8A5E42" strokeWidth="1.6" />
          {/* Tiny flag */}
          <line x1="56" y1="48" x2="56" y2="31" stroke="#5389B0" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M56 32 L70 37 L56 42 Z" fill="#FFD458" />
        </svg>
      )}
    </Box>
  );
}
