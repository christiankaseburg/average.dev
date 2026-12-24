import { Box, Image } from '@chakra-ui/react';
import { resolvePublicUrl, type SeasonId } from '../../season/season';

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

/** Small storybook artwork tile matching the two option cards on the home page. */
export function SceneMiniArt({ kind, season }: SceneMiniArtProps) {
  const palette = SEASON_GROUND[season];
  const mascotSrc = resolvePublicUrl('/assets/brand/favicon.webp');

  return (
    <Box
      position="relative"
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
        <>
          <svg
            viewBox="0 0 112 112"
            width="100%"
            height="100%"
            style={{ position: 'absolute', inset: 0 }}
          >
            {/* Bunting banner */}
            <path d="M6 18 Q56 36 106 16" fill="none" stroke="#855D0B" strokeWidth="2.5" />
            <path d="M18 22l6 13 7-11z" fill="#F2556D" />
            <path d="M44 27l6 12 7-11z" fill="#FFD458" />
            <path d="M72 25l6 13 7-13z" fill="#3BA5DE" />
            {/* Hill ground */}
            <path d="M0 78 Q56 64 112 78 L112 112 L0 112 Z" fill={palette.ground} />
            {/* Small seasonal tree */}
            <rect x="14" y="64" width="6" height="16" rx="2" fill="#7D5037" />
            <circle cx="17" cy="58" r="13" fill={palette.tree} />
            {/* Cozy campfire */}
            <ellipse cx="86" cy="86" rx="13" ry="4" fill="#9E6E46" opacity="0.55" />
            <rect x="76" y="82" width="20" height="4.5" rx="2.2" fill="#7A4C28" transform="rotate(-12 86 84)" />
            <rect x="76" y="82" width="20" height="4.5" rx="2.2" fill="#5E3A1E" transform="rotate(12 86 84)" />
            <path d="M86 62 C93 70 95 77 86 83 C77 77 79 70 86 62 Z" fill="#F59E0B" />
            <path d="M86 69 C90 73 91 77 86 81 C81 77 82 73 86 69 Z" fill="#FFE680" />
          </svg>
          <Image
            src={mascotSrc}
            alt=""
            position="absolute"
            left="50%"
            bottom="10px"
            transform="translateX(-50%)"
            w="62%"
            h="62%"
            objectFit="contain"
            filter="drop-shadow(0 6px 8px rgba(24, 67, 94, 0.25))"
          />
        </>
      ) : (
        <svg viewBox="0 0 112 112" width="100%" height="100%">
          {/* Soft clouds */}
          <circle cx="24" cy="24" r="10" fill="#FFFFFF" opacity="0.8" />
          <circle cx="34" cy="24" r="12" fill="#FFFFFF" opacity="0.8" />
          <circle cx="88" cy="20" r="9" fill="#FFFFFF" opacity="0.75" />
          {/* Ground */}
          <path d="M0 78 Q56 66 112 78 L112 112 L0 112 Z" fill={palette.ground} />
          {/* Cute clubhouse */}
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
          {/* Tiny music-note flag */}
          <line x1="56" y1="48" x2="56" y2="31" stroke="#5389B0" strokeWidth="2.5" strokeLinecap="round" />
          <path d="M56 32 L70 37 L56 42 Z" fill="#FFD458" />
        </svg>
      )}
    </Box>
  );
}
