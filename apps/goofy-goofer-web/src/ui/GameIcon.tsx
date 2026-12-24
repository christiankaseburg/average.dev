import type { ItemIconKey, MinigameIconKey } from '@average.dev/goofy-goofer-shared';
import type { CSSProperties, ReactElement } from 'react';
import type { SeasonId } from '../season/season';

export type UiIconKey =
  | 'trophy'
  | 'crown'
  | 'players'
  | 'settings'
  | 'controls'
  | 'pause'
  | 'play'
  | 'leave'
  | 'stop'
  | 'ready'
  | 'waiting'
  | 'check'
  | 'close'
  | 'lock'
  | 'desktop'
  | 'mobile'
  | 'timer'
  | 'flag'
  | 'sparkle'
  | 'copy'
  | 'home'
  | 'rocket'
  | 'spectate'
  | 'dash'
  | 'star'
  | 'gift'
  | 'wave'
  | 'medal_1'
  | 'medal_2'
  | 'medal_3'
  | 'medal_4'
  | 'repeat'
  | 'auto'
  | 'up'
  | 'mystery'
  | 'party'
  | 'season_emblem'
  | 'volume_on'
  | 'volume_off'
  | 'arrow_right'
  | 'binoculars'
  | 'fullscreen'
  | 'book'
  | 'chevron_left'
  | 'chevron_right'
  | 'chevron_up'
  | 'chevron_down';

export type GameIconName = UiIconKey | MinigameIconKey | ItemIconKey;

export interface GameIconProps {
  name: GameIconName;
  size?: number | string;
  season?: SeasonId;
  color?: string;
  title?: string;
  style?: CSSProperties;
  className?: string;
}

function renderSeasonEmblem(season: SeasonId = 'winter'): ReactElement {
  switch (season) {
    case 'spring':
      return (
        <>
          <circle cx="16" cy="8.5" r="4.5" fill="#FF9EC4" stroke="#9B2D59" strokeWidth="1.8" />
          <circle cx="23" cy="13.5" r="4.5" fill="#FFB3D0" stroke="#9B2D59" strokeWidth="1.8" />
          <circle cx="20.5" cy="21.5" r="4.5" fill="#FF9EC4" stroke="#9B2D59" strokeWidth="1.8" />
          <circle cx="11.5" cy="21.5" r="4.5" fill="#FFB3D0" stroke="#9B2D59" strokeWidth="1.8" />
          <circle cx="9" cy="13.5" r="4.5" fill="#FF9EC4" stroke="#9B2D59" strokeWidth="1.8" />
          <circle cx="16" cy="15.8" r="4" fill="#FFD458" stroke="#9B6A08" strokeWidth="1.8" />
        </>
      );
    case 'summer':
      return (
        <>
          <g stroke="#E5940A" strokeWidth="2.6" strokeLinecap="round">
            <line x1="16" y1="3" x2="16" y2="6.5" />
            <line x1="16" y1="25.5" x2="16" y2="29" />
            <line x1="3" y1="16" x2="6.5" y2="16" />
            <line x1="25.5" y1="16" x2="29" y2="16" />
            <line x1="6.8" y1="6.8" x2="9.3" y2="9.3" />
            <line x1="22.7" y1="22.7" x2="25.2" y2="25.2" />
            <line x1="25.2" y1="6.8" x2="22.7" y2="9.3" />
            <line x1="9.3" y1="22.7" x2="6.8" y2="25.2" />
          </g>
          <circle cx="16" cy="16" r="7" fill="#FFD458" stroke="#C47B06" strokeWidth="2" />
        </>
      );
    case 'fall':
      return (
        <>
          <path
            d="M16 4l2.4 5.6 5.1-2-1.8 5.2 4.8 2.2-4.6 2.8 1.5 3.7-5.8-1.1V26h-3.2v-5.6l-5.8 1.1 1.5-3.7-4.6-2.8 4.8-2.2-1.8-5.2 5.1 2L16 4z"
            fill="#EE7B2E"
            stroke="#7F3308"
            strokeWidth="1.9"
            strokeLinejoin="round"
          />
          <path d="M16 10v16" stroke="#7F3308" strokeWidth="1.6" strokeLinecap="round" />
        </>
      );
    case 'winter':
    default:
      return (
        <>
          <g stroke="#2587BF" strokeWidth="2.4" strokeLinecap="round">
            <line x1="16" y1="4" x2="16" y2="28" />
            <line x1="5.6" y1="10" x2="26.4" y2="22" />
            <line x1="26.4" y1="10" x2="5.6" y2="22" />
          </g>
          <circle cx="16" cy="16" r="4" fill="#BCE7FF" stroke="#1D6B9A" strokeWidth="1.8" />
          <circle cx="16" cy="5.5" r="2" fill="#E8F7FF" stroke="#1D6B9A" strokeWidth="1.4" />
          <circle cx="16" cy="26.5" r="2" fill="#E8F7FF" stroke="#1D6B9A" strokeWidth="1.4" />
        </>
      );
  }
}

function renderMedal(rank: 1 | 2 | 3 | 4): ReactElement {
  const colors = {
    1: { fill: '#FFD458', rim: '#A76E06', ribbon: '#D7263D' },
    2: { fill: '#DFE9F2', rim: '#5E7488', ribbon: '#3BA5DE' },
    3: { fill: '#E8A56E', rim: '#7C4519', ribbon: '#2E8B57' },
    4: { fill: '#B9E3FA', rim: '#1D6B9A', ribbon: '#6C5CE7' },
  }[rank];
  return (
    <>
      <path d="M10 3l4 8h4l4-8" fill={colors.ribbon} stroke="#2A3B4B" strokeWidth="1.6" strokeLinejoin="round" />
      <circle cx="16" cy="19" r="9.5" fill={colors.fill} stroke={colors.rim} strokeWidth="2.2" />
      <text
        x="16"
        y="23"
        textAnchor="middle"
        fontSize="12"
        fontWeight="800"
        fill="#2A3B4B"
        fontFamily="Fredoka, system-ui, sans-serif"
      >
        {rank}
      </text>
    </>
  );
}

function renderIconBody(name: GameIconName, season: SeasonId = 'winter'): ReactElement {
  switch (name) {
    case 'season_emblem':
      return renderSeasonEmblem(season);
    case 'medal_1':
      return renderMedal(1);
    case 'medal_2':
      return renderMedal(2);
    case 'medal_3':
      return renderMedal(3);
    case 'medal_4':
      return renderMedal(4);
    case 'trophy':
      return (
        <>
          <path d="M9 6h14v7a7 7 0 0 1-14 0V6z" fill="#FFD458" stroke="#855D0B" strokeWidth="2" />
          <path d="M9 8H5.5a3.5 3.5 0 0 0 3.5 4.5M23 8h3.5a3.5 3.5 0 0 1-3.5 4.5" fill="none" stroke="#855D0B" strokeWidth="2" strokeLinecap="round" />
          <rect x="13.5" y="19" width="5" height="5" fill="#F5B731" stroke="#855D0B" strokeWidth="1.8" />
          <rect x="9.5" y="24" width="13" height="3.5" rx="1.5" fill="#D99A12" stroke="#855D0B" strokeWidth="1.8" />
        </>
      );
    case 'crown':
      return (
        <path
          d="M4 23L6 10l6.5 5.5L16 7l3.5 8.5L26 10l2 13H4z"
          fill="#FFD458"
          stroke="#855D0B"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
      );
    case 'players':
      return (
        <>
          <circle cx="11.5" cy="11.5" r="4.2" fill="#5FBBEC" stroke="#18435E" strokeWidth="2" />
          <path d="M4.5 25c0-4 3.2-6.5 7-6.5s7 2.5 7 6.5" fill="#3BA5DE" stroke="#18435E" strokeWidth="2" strokeLinecap="round" />
          <circle cx="21.5" cy="13" r="3.4" fill="#FFD458" stroke="#855D0B" strokeWidth="1.8" />
          <path d="M18.2 24.5c.4-3 2.5-5 5.2-5 2.4 0 4.1 1.6 4.1 5" fill="#F5B731" stroke="#855D0B" strokeWidth="1.8" strokeLinecap="round" />
        </>
      );
    case 'settings':
      return (
        <>
          <circle cx="16" cy="16" r="9.5" fill="#DCE8F2" stroke="#2A3B4B" strokeWidth="2.2" />
          <path
            d="M16 3v4M16 25v4M3 16h4M25 16h4M6.8 6.8l2.8 2.8M22.4 22.4l2.8 2.8M25.2 6.8l-2.8 2.8M9.6 22.4l-2.8 2.8"
            stroke="#2A3B4B"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="16" cy="16" r="4.5" fill="#3BA5DE" stroke="#18435E" strokeWidth="2" />
        </>
      );
    case 'controls':
      return (
        <>
          <rect x="3.5" y="10" width="25" height="13" rx="6.5" fill="#6C5CE7" stroke="#2D2275" strokeWidth="2" />
          <path d="M10.5 14v5M8 16.5h5" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="21" cy="15" r="1.8" fill="#FFD458" />
          <circle cx="23.5" cy="18" r="1.8" fill="#F2556D" />
        </>
      );
    case 'pause':
      return (
        <>
          <rect x="8.5" y="6.5" width="5.5" height="19" rx="2.2" fill="currentColor" />
          <rect x="18" y="6.5" width="5.5" height="19" rx="2.2" fill="currentColor" />
        </>
      );
    case 'play':
      return <path d="M9.5 6.5L25 16 9.5 25.5V6.5z" fill="currentColor" strokeLinejoin="round" />;
    case 'leave':
      return (
        <>
          <path d="M13 6H7a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h6" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
          <path d="M13 16h13M21 11l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'stop':
      return <rect x="7" y="7" width="18" height="18" rx="4" fill="currentColor" />;
    case 'ready':
    case 'check':
      return (
        <>
          <circle cx="16" cy="16" r="12" fill="#2E8B57" stroke="#0F3320" strokeWidth="2" />
          <path d="M10 16.5l4.2 4.2L22.5 11.5" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'waiting':
      return (
        <>
          <circle cx="16" cy="16" r="12" fill="#FFF3C7" stroke="#B07A0C" strokeWidth="2.2" />
          <path d="M16 9.5V16l4.5 2.8" fill="none" stroke="#855D0B" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'close':
      return (
        <path
          d="M9.5 9.5l13 13M22.5 9.5l-13 13"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      );
    case 'lock':
      return (
        <>
          <path d="M10.5 14V10.5a5.5 5.5 0 0 1 11 0V14" fill="none" stroke="#5E7488" strokeWidth="2.8" strokeLinecap="round" />
          <rect x="7.5" y="13.5" width="17" height="13" rx="3.5" fill="#F5B731" stroke="#855D0B" strokeWidth="2" />
          <circle cx="16" cy="20" r="2" fill="#855D0B" />
        </>
      );
    case 'desktop':
      return (
        <>
          <rect x="4" y="6" width="24" height="16" rx="3" fill="#B9E3FA" stroke="#18435E" strokeWidth="2.2" />
          <path d="M12 26h8M16 22v4" stroke="#18435E" strokeWidth="2.5" strokeLinecap="round" />
        </>
      );
    case 'mobile':
      return (
        <>
          <rect x="9" y="3.5" width="14" height="25" rx="3.5" fill="#B9E3FA" stroke="#18435E" strokeWidth="2.2" />
          <circle cx="16" cy="24" r="1.4" fill="#18435E" />
        </>
      );
    case 'timer':
      return (
        <>
          <circle cx="16" cy="17.5" r="10.5" fill="#FFFFFF" stroke="#18435E" strokeWidth="2.4" />
          <path d="M13 4h6M16 4v3M16 12v5.5l4 2.5" fill="none" stroke="#D7263D" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      );
    case 'flag':
      return (
        <>
          <path d="M8 27V5.5" stroke="#2A3B4B" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M8 6h17l-3.8 5.5L25 17H8V6z" fill="#D7263D" stroke="#6D0F1D" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 6v11M16.5 6v11" stroke="#fff" strokeWidth="1.8" opacity="0.6" />
        </>
      );
    case 'sparkle':
    case 'star':
      return (
        <path
          d="M16 3.5l3.6 7.5 8.2 1.1-6 5.7 1.5 8.2L16 22l-7.3 4 1.5-8.2-6-5.7 8.2-1.1L16 3.5z"
          fill="#FFD458"
          stroke="#9E6A06"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      );
    case 'copy':
      return (
        <>
          <rect x="11" y="9" width="14" height="17" rx="3" fill="#fff" stroke="currentColor" strokeWidth="2.3" />
          <path d="M7 21H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v1" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
        </>
      );
    case 'home':
      return (
        <>
          <path d="M4.5 15.5L16 5.5l11.5 10" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M7.5 14v12a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1V14" fill="currentColor" opacity="0.25" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
          <rect x="13" y="19" width="6" height="8" rx="1.2" fill="currentColor" />
        </>
      );
    case 'rocket':
      return (
        <>
          <path d="M16 3.5c5 3.5 7 9.5 6 15.5H10c-1-6 1-12 6-15.5z" fill="#fff" stroke="#2A3B4B" strokeWidth="2" />
          <path d="M10 15l-4 5.5h5M22 15l4 5.5h-5" fill="#D7263D" stroke="#6D0F1D" strokeWidth="1.8" strokeLinejoin="round" />
          <circle cx="16" cy="12" r="2.6" fill="#3BA5DE" stroke="#18435E" strokeWidth="1.6" />
          <path d="M13 19l3 7.5 3-7.5z" fill="#FFD458" stroke="#9E6A06" strokeWidth="1.5" strokeLinejoin="round" />
        </>
      );
    case 'repeat':
    case 'auto':
      return (
        <path
          d="M6.5 14a9.5 9.5 0 0 1 16-4.5L25 12M25.5 18a9.5 9.5 0 0 1-16 4.5L7 20M25 6.5V12h-5.5M7 25.5V20h5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'up':
      return <path d="M16 6L6.5 17h6v9h7v-9h6L16 6z" fill="currentColor" stroke="#fff" strokeWidth="1.6" strokeLinejoin="round" />;
    case 'spectate':
      return (
        <>
          <ellipse cx="16" cy="16" rx="12" ry="7.5" fill="#EAF3FA" stroke="#2A3B4B" strokeWidth="2.2" />
          <circle cx="16" cy="16" r="4" fill="#3BA5DE" stroke="#18435E" strokeWidth="2" />
          <circle cx="17.2" cy="14.8" r="1.2" fill="#fff" />
        </>
      );
    case 'dash':
      return (
        <path
          d="M18.5 3.5L7.5 17.5h7.5L13.5 28.5 24.5 14H17l1.5-10.5z"
          fill="#FFD458"
          stroke="#9E6A06"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      );
    case 'gift':
    case 'present_trap':
      return (
        <>
          <rect x="6" y="13" width="20" height="14" rx="2.5" fill="#D7263D" stroke="#6D0F1D" strokeWidth="2" />
          <rect x="4.5" y="9" width="23" height="5" rx="2" fill="#F2556D" stroke="#6D0F1D" strokeWidth="2" />
          <rect x="14" y="9" width="4" height="18" fill="#FFD458" />
          <path d="M16 9c-2-5-6.5-4.5-6-1.5S14 9 16 9c2 0 5.5-.5 6-1.5s-4-3.5-6 1.5z" fill="#FFD458" stroke="#9E6A06" strokeWidth="1.6" />
        </>
      );
    case 'wave':
    case 'party':
      return renderSeasonEmblem(season);
    case 'volume_on':
      return (
        <>
          <path d="M5 12h5l6.5-5.5v19L10 20H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 12z" fill="currentColor" />
          <path d="M21 11.5a6.5 6.5 0 0 1 0 9M24.2 8.2a11 11 0 0 1 0 15.6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
        </>
      );
    case 'volume_off':
      return (
        <>
          <path d="M5 12h5l6.5-5.5v19L10 20H5a1.5 1.5 0 0 1-1.5-1.5v-5A1.5 1.5 0 0 1 5 12z" fill="currentColor" opacity="0.65" />
          <path d="M21 12l6.5 8M27.5 12L21 20" stroke="#D7263D" strokeWidth="2.8" strokeLinecap="round" />
        </>
      );
    case 'arrow_right':
      return (
        <path
          d="M6.5 16h19M18 9l7.5 7-7.5 7"
          fill="none"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'binoculars':
      return (
        <>
          <rect x="4" y="12" width="10" height="12" rx="4.5" fill="currentColor" opacity="0.9" />
          <rect x="18" y="12" width="10" height="12" rx="4.5" fill="currentColor" opacity="0.9" />
          <path d="M13 15h6M7 12l2.2-5h3.5L13 12M25 12l-2.2-5h-3.5L19 12" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="9" cy="18" r="2.2" fill="#B9E3FA" />
          <circle cx="23" cy="18" r="2.2" fill="#B9E3FA" />
        </>
      );
    case 'fullscreen':
      return (
        <path
          d="M5 11.5V6a1 1 0 0 1 1-1h5.5M20.5 5H26a1 1 0 0 1 1 1v5.5M27 20.5V26a1 1 0 0 1-1 1h-5.5M11.5 27H6a1 1 0 0 1-1-1v-5.5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'book':
      return (
        <>
          <path d="M4.5 7.5A3 3 0 0 1 7.5 5H16v21H7.5a3 3 0 0 0-3 2V7.5z" fill="#B9E3FA" stroke="#18435E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M27.5 7.5A3 3 0 0 0 24.5 5H16v21h8.5a3 3 0 0 1 3 2V7.5z" fill="#FFF3C7" stroke="#855D0B" strokeWidth="2" strokeLinejoin="round" />
        </>
      );
    case 'chevron_left':
      return (
        <path
          d="M20 7l-9 9 9 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'chevron_right':
      return (
        <path
          d="M12 7l9 9-9 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'chevron_up':
      return (
        <path
          d="M7 20l9-9 9 9"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'chevron_down':
      return (
        <path
          d="M7 12l9 9 9-9"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      );
    case 'mystery':
      return (
        <>
          <circle cx="16" cy="16" r="12" fill="rgba(255,255,255,0.35)" stroke="rgba(255,255,255,0.9)" strokeWidth="2.2" />
          <text
            x="16"
            y="22"
            textAnchor="middle"
            fontSize="18"
            fontWeight="800"
            fill="#ffffff"
            fontFamily="Fredoka, system-ui, sans-serif"
          >
            ?
          </text>
        </>
      );

    // ---- Minigame icons ----
    case 'frosty_tiles':
      return (
        <>
          <path d="M16 4l11 6-11 6-11-6 11-6z" fill="#B9E3FA" stroke="#18435E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M5 10v8l11 6v-8L5 10z" fill="#5FBBEC" stroke="#18435E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M27 10v8l-11 6v-8l11-6z" fill="#3BA5DE" stroke="#18435E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M12 8.8l3.5 1.8" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </>
      );
    case 'candy_cane_dash':
    case 'candy_turbo':
      return (
        <>
          <path
            d="M11.5 27V11a5.5 5.5 0 0 1 11 0v1.5"
            fill="none"
            stroke="#fff"
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <path
            d="M11.5 27V11a5.5 5.5 0 0 1 11 0v1.5"
            fill="none"
            stroke="#931427"
            strokeWidth="7.5"
            strokeLinecap="round"
            opacity="0.18"
          />
          <path
            d="M11.5 27V11a5.5 5.5 0 0 1 11 0v1.5"
            fill="none"
            stroke="#D7263D"
            strokeWidth="4.2"
            strokeLinecap="round"
            strokeDasharray="4 4.5"
          />
        </>
      );
    case 'sleigh_race':
      return (
        <>
          <path d="M6 19h17l3-6H12l-2 4H6z" fill="#D7263D" stroke="#6D0F1D" strokeWidth="2" strokeLinejoin="round" />
          <path d="M5 24h21c2.5 0 3.5-2 2.5-3.5" fill="none" stroke="#F5B731" strokeWidth="2.8" strokeLinecap="round" />
          <path d="M10 19v5M21 19v5" stroke="#855D0B" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="15" cy="11" r="2.6" fill="#FFD458" stroke="#855D0B" strokeWidth="1.6" />
        </>
      );
    case 'downhill_sleigh':
      return (
        <>
          <path d="M3 26L13 8l6 9 4-5 6 14H3z" fill="#8CD0F4" stroke="#18435E" strokeWidth="2" strokeLinejoin="round" />
          <path d="M13 8l-3.6 6.4 3.6-1.2 2.7 2.2L13 8z" fill="#fff" />
          <path d="M23 12l-2.3 3.4 2.5-.6 2.1 2L23 12z" fill="#fff" />
        </>
      );
    case 'feast_square':
      return (
        <>
          <circle cx="16" cy="16" r="11" fill="#D8924C" stroke="#744314" strokeWidth="2.2" />
          <circle cx="12" cy="12" r="2" fill="#5A2F0F" />
          <circle cx="20" cy="13" r="1.8" fill="#5A2F0F" />
          <circle cx="15" cy="19.5" r="2.1" fill="#5A2F0F" />
          <circle cx="21" cy="20" r="1.6" fill="#5A2F0F" />
          <circle cx="10.5" cy="19" r="1.5" fill="#5A2F0F" />
        </>
      );

    // ---- Racing item icons ----
    case 'snowball':
      return (
        <>
          <circle cx="16" cy="16" r="10.5" fill="#F7FBFF" stroke="#3BA5DE" strokeWidth="2.4" />
          <path d="M10.5 12.5a6.5 6.5 0 0 1 5-3.5" fill="none" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="19.5" cy="19.5" r="2" fill="#DCE8F2" />
        </>
      );
    case 'triple_turbo':
      return (
        <>
          <path d="M8 23V12a3.5 3.5 0 0 1 7 0" fill="none" stroke="#D7263D" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="3 3" />
          <path d="M15 24V10a3.5 3.5 0 0 1 7 0" fill="none" stroke="#F2556D" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="3 3" />
          <path d="M22 23V13a3.5 3.5 0 0 1 6 0" fill="none" stroke="#B81B31" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="3 3" />
        </>
      );
    case 'frosty_shield':
      return (
        <>
          <path
            d="M16 4L26 8v8c0 6.5-4.5 10.6-10 12.5C10.5 26.6 6 22.5 6 16V8l10-4z"
            fill="#8CD0F4"
            stroke="#18435E"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
          <path d="M16 8v16M10.5 12.5l5.5 3.5 5.5-3.5" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.85" />
        </>
      );
    case 'golden_bell':
      return (
        <>
          <path d="M16 5a7 7 0 0 1 7 7v6l3 4H6l3-4v-6a7 7 0 0 1 7-7z" fill="#FFD458" stroke="#855D0B" strokeWidth="2.2" strokeLinejoin="round" />
          <circle cx="16" cy="24.5" r="2.8" fill="#D99A12" stroke="#855D0B" strokeWidth="1.8" />
          <circle cx="16" cy="4.2" r="1.8" fill="#D7263D" />
        </>
      );
  }
}

/**
 * Custom cozy, thick-outlined SVG icon library used in place of Unicode emojis so icons
 * look cohesive on every device and can adapt to the active season.
 */
export function GameIcon({
  name,
  size = '1.15em',
  season = 'winter',
  color,
  title,
  style,
  className,
}: GameIconProps) {
  const dimension = typeof size === 'number' ? `${size}px` : size;
  return (
    <svg
      width={dimension}
      height={dimension}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden={title ? undefined : 'true'}
      role={title ? 'img' : undefined}
      className={className}
      style={{
        display: 'inline-block',
        verticalAlign: '-0.18em',
        flexShrink: 0,
        color,
        ...style,
      }}
    >
      {title ? <title>{title}</title> : null}
      {renderIconBody(name, season)}
    </svg>
  );
}
