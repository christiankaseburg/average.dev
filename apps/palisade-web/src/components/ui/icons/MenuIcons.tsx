import type { IconProps } from './types';

export function MenuSwordIcon({ size = 26, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Faceted steel blade */}
      <polygon points="26,4 22,5 12,15 15,18 25,8" fill="#f3f7fa" />
      <polygon points="26,4 25,8 15,18 16.5,19.5 27,9" fill="#9fb0c2" />
      <line x1="25" y1="5" x2="13.5" y2="16.5" stroke="#5b6d80" strokeWidth="1" />
      {/* Bronze crossguard */}
      <path
        d="M9 14L18 23L16 25L7 16Z"
        fill="#d99326"
        stroke="#5c350a"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Leather grip */}
      <path
        d="M11 20L6 25L7.8 26.8L12.8 21.8Z"
        fill="#6e421e"
        stroke="#361f0b"
        strokeWidth="1.1"
      />
      {/* Golden pommel */}
      <circle cx="5.8" cy="26.6" r="2.2" fill="#f0b640" stroke="#5c350a" strokeWidth="1.1" />
    </svg>
  );
}

/**
 * Multi-tone burnished bronze compass icon for Find Game home button.
 */
export function MenuCompassIcon({ size = 26, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <circle cx="16" cy="16" r="11" fill="#2d4c73" stroke="#5a3d14" strokeWidth="1.8" />
      <circle cx="16" cy="16" r="9.4" stroke="#f0be59" strokeWidth="1.6" />
      <polygon points="16,7.5 19,16 16,16" fill="#f4cf72" />
      <polygon points="16,7.5 13,16 16,16" fill="#c78a22" />
      <polygon points="16,24.5 19,16 16,16" fill="#dce4ee" />
      <polygon points="16,24.5 13,16 16,16" fill="#90a0b5" />
      <circle cx="16" cy="16" r="2" fill="#5c3a0f" stroke="#f8d885" strokeWidth="1" />
    </svg>
  );
}

/**
 * Multi-tone iron blacksmith anvil & hammer icon for Developer Studio home button.
 */
export function MenuAnvilIcon({ size = 26, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Hammer handle */}
      <path d="M12.5 13.5L22.5 7.5" stroke="#8a5a32" strokeWidth="2.6" strokeLinecap="round" />
      {/* Hammer head */}
      <path
        d="M11 9.5L15 7L17.5 11L13.5 13.5Z"
        fill="#a3b1bf"
        stroke="#394450"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      {/* Anvil top horn & body */}
      <path
        d="M4 16H24L28 13.5H20L19 16H4Z"
        fill="#8e9ba8"
        stroke="#2b333c"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path
        d="M8.5 16C8.5 19.5 10.5 21 11.5 22.5L9 26.5H23L20.5 22.5C21.5 21 22.5 19.5 22.5 16"
        fill="#626e7b"
        stroke="#2b333c"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect x="9" y="25" width="14" height="2" rx="0.5" fill="#444e59" />
    </svg>
  );
}

/**
 * Multi-tone stone/bronze gear accented with green olive leaves matching the
 * Settings icon in the Palisade Home reference mockup.
 */
export function MenuSettingsGearIcon({ size = 26, className }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Green olive sprigs flanking gear */}
      <path
        d="M6.5 24C4.2 19.5 4.2 13 7.5 9"
        stroke="#4f7a38"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
      <ellipse cx="5.2" cy="14" rx="2.6" ry="1.3" transform="rotate(-35 5.2 14)" fill="#6d9c49" />
      <ellipse cx="5" cy="19" rx="2.6" ry="1.3" transform="rotate(20 5 19)" fill="#58853c" />
      <ellipse cx="8" cy="24" rx="2.6" ry="1.2" transform="rotate(42 8 24)" fill="#6d9c49" />

      {/* Metallic bronze/stone gear */}
      <path
        d="M14.2 6.5H17.8L18.6 9.3L21 10.4L23.5 8.8L26 11.3L24.4 13.8L25.5 16.2L28.3 17V20.6L25.5 21.4L24.4 23.8L26 26.3L23.5 28.8L21 27.2L18.6 28.3L17.8 31.1H14.2L13.4 28.3L11 27.2L8.5 28.8L6 26.3L7.6 23.8L6.5 21.4L3.7 20.6V17L6.5 16.2L7.6 13.8L6 11.3L8.5 8.8L11 10.4L13.4 9.3L14.2 6.5Z"
        transform="translate(1.5 -2) scale(0.9)"
        fill="#a8b0b8"
        stroke="#394048"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="15.9" cy="15.1" r="4.6" fill="#d9c6a3" stroke="#5b4d37" strokeWidth="1.4" />
      <circle cx="15.9" cy="15.1" r="2.2" fill="#5b4d37" />
    </svg>
  );
}

/**
 * Carved gold-and-timber Palisade emblem crowned by arched olive laurel wreaths
 * above and below, matching the reference mockup across Light and Dark skies.
 */

export function PauseResumeIcon({ size = 22, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <polygon
        points="6,4 20,12 6,20"
        fill="#fff2cc"
        stroke="#5c3609"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <polygon points="8,7.2 16.5,12 8,12" fill="#ffffff" fillOpacity="0.45" />
    </svg>
  );
}

/**
 * Carved open doorway + exit arrow icon for Leave Game in the Pause Menu.
 */
export function PauseLeaveIcon({ size = 22, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M4 3H13V21H4V3Z" fill="#8f6237" stroke="#331e0b" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M6.5 5H11V19H6.5V5Z" fill="#593a1d" />
      <path d="M11 12H20.5M17.5 8.5L21 12L17.5 15.5" stroke="#f0b640" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Crossed swords & skull icon for crimson End Game button in the Pause Menu.
 */
export function PauseEndGameIcon({ size = 24, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      {/* Crossed blades behind skull */}
      <path d="M4 23L24 5M24 23L4 5" stroke="#c9d3de" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M5 19L9 23M23 19L19 23" stroke="#e3a638" strokeWidth="2" strokeLinecap="round" />
      {/* Bone-white skull */}
      <path
        d="M9 12.5C9 8.9 11.2 6.5 14 6.5C16.8 6.5 19 8.9 19 12.5C19 14.5 18 16.1 16.8 17V19.5H11.2V17C10 16.1 9 14.5 9 12.5Z"
        fill="#f7f1e3"
        stroke="#3b120e"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12.6" r="1.45" fill="#3b120e" />
      <circle cx="16" cy="12.6" r="1.45" fill="#3b120e" />
      <path d="M13 17V19M15 17V19" stroke="#3b120e" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Multi-tone faceted bronze & crimson-plumed Spartan helmet crest for the
 * Customize Character home menu button.
 */
export function MenuCharacterCrestIcon({ size = 26, className }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      height={size}
      viewBox="0 0 32 32"
      width={size}
    >
      {/* Crimson plume */}
      <path
        d="M8.5 10C10.5 4.2 15.5 3.2 21 5C23.5 5.8 25.2 7.8 25.8 10.5C22.4 9 19 8.8 16 9C13 8.8 10.5 9.2 8.5 10Z"
        fill="#c94336"
        stroke="#4f1610"
        strokeLinejoin="round"
        strokeWidth="1.3"
      />
      <path d="M11 8.5C13.5 5.5 18 5 22.5 7.2" stroke="#f08275" strokeLinecap="round" strokeWidth="1.1" />
      {/* Bronze helmet shell */}
      <path
        d="M8 15.5C8 10.2 11.6 7.5 16 7.5C20.4 7.5 24 10.2 24 15.5V22.5L19.5 26.5H17.2V17.5H14.8V26.5H12.5L8 22.5V15.5Z"
        fill="#d99d3b"
        stroke="#4d300b"
        strokeLinejoin="round"
        strokeWidth="1.4"
      />
      {/* Highlight facet */}
      <path
        d="M9.8 15.5C9.8 11.5 12.2 9.2 16 9.2V16H9.8V15.5Z"
        fill="#f7d57e"
        fillOpacity="0.65"
      />
      {/* Dark visor T-slit */}
      <path
        d="M11 16H21V18.2H17.2V25.2H14.8V18.2H11V16Z"
        fill="#2e2112"
      />
      {/* Cheek rivet studs */}
      <circle cx="11.2" cy="21.5" fill="#f7d57e" r="1" />
      <circle cx="20.8" cy="21.5" fill="#f7d57e" r="1" />
    </svg>
  );
}
