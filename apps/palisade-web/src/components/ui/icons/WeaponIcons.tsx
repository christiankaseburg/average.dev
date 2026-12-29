import type { IconProps } from './types';

export function WeaponFistIcon({ size = 34, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {/* Forearm wrist cuff */}
      <path d="M13 28L12 35H27L28 28H13Z" fill="#a86d48" stroke="#3b2210" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M22 28L21.5 35H27L28 28H22Z" fill="#7c4a2b" />
      {/* Palm & fist block */}
      <path d="M11 20C11 16 12 12 16 11H28C31 11 32 14 32 19C32 25 29 29 25 29H15C12 29 11 25 11 20Z" fill="#d99a6c" stroke="#3b2210" strokeWidth="1.6" strokeLinejoin="round" />
      {/* Facet shading */}
      <path d="M21 11H28C31 11 32 14 32 19C32 25 29 29 25 29H20L21 11Z" fill="#bf7e52" fillOpacity="0.65" />
      {/* Four curled knuckles */}
      <rect x="13" y="10" width="4.4" height="9" rx="2" fill="#e8b389" stroke="#3b2210" strokeWidth="1.4" />
      <rect x="17.2" y="9" width="4.5" height="9.5" rx="2" fill="#e8b389" stroke="#3b2210" strokeWidth="1.4" />
      <rect x="21.5" y="9.5" width="4.5" height="9.5" rx="2" fill="#d99a6c" stroke="#3b2210" strokeWidth="1.4" />
      <rect x="25.8" y="11" width="4.2" height="9" rx="2" fill="#c48155" stroke="#3b2210" strokeWidth="1.4" />
      {/* Folded thumb */}
      <path d="M10.5 21C10.5 18 13.5 16.5 17 17.2L22 18.2C24 18.7 24.5 21.8 22 22.8L16 23.2C12.5 23.5 10.5 22.8 10.5 21Z" fill="#e8b389" stroke="#3b2210" strokeWidth="1.4" strokeLinejoin="round" />
      {/* Knuckle specular highlight */}
      <path d="M15 11.8H19.5" stroke="#fae2c8" strokeWidth="1.1" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Faceted silver & bronze gladius sword illustration for Quick Select slot [2].
 */
export function WeaponSwordIcon({ size = 34, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {/* Blade halves */}
      <polygon points="32,7 27,8.5 15,20.5 18.5,24 30.5,12" fill="#f3f7fc" stroke="#2f3a47" strokeWidth="1.5" strokeLinejoin="round" />
      <polygon points="32,7 30.5,12 18.5,24 20.5,26 33.5,12.5" fill="#9eb0c4" stroke="#2f3a47" strokeWidth="1.2" strokeLinejoin="round" />
      <line x1="30.5" y1="8.5" x2="17" y2="22" stroke="#5c6f82" strokeWidth="1.2" />
      {/* Crossguard */}
      <path d="M11 19L22 30L19.5 32.5L8.5 21.5Z" fill="#e3a638" stroke="#472807" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M11 19L16.5 24.5L14 27L8.5 21.5Z" fill="#f7d378" />
      {/* Leather grip */}
      <path d="M14 26L8 32L10.5 34.5L16.5 28.5Z" fill="#6e421e" stroke="#311b08" strokeWidth="1.4" strokeLinejoin="round" />
      {/* Pommel */}
      <circle cx="8" cy="33" r="3" fill="#f0b640" stroke="#472807" strokeWidth="1.4" />
      <circle cx="7.2" cy="32.2" r="0.9" fill="#fff0b8" />
    </svg>
  );
}

/**
 * Faceted recurve bow and nocked arrow illustration for Quick Select slot [3].
 */
export function WeaponBowIcon({ size = 34, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {/* Bowstring */}
      <line x1="11" y1="29" x2="29" y2="11" stroke="#e5dcc8" strokeWidth="1.4" />
      {/* Recurve wooden limbs */}
      <path d="M10 30C6.5 21 9.5 14 15 11.5C20.5 9 25 7.5 30 10" stroke="#42240c" strokeWidth="5.4" strokeLinecap="round" fill="none" />
      <path d="M10 30C6.5 21 9.5 14 15 11.5C20.5 9 25 7.5 30 10" stroke="#a66832" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <path d="M10.5 28C8 21.5 10.5 15.5 15.5 12.8" stroke="#d49556" strokeWidth="1.2" strokeLinecap="round" fill="none" />
      {/* Arrow shaft */}
      <line x1="14" y1="26" x2="31" y2="9" stroke="#5c3614" strokeWidth="2.8" strokeLinecap="round" />
      <line x1="14" y1="26" x2="31" y2="9" stroke="#c78b4b" strokeWidth="1.4" strokeLinecap="round" />
      {/* Steel arrowhead */}
      <polygon points="33.5,6.5 26.5,8.5 31.5,13.5" fill="#dfe7f0" stroke="#2f3a47" strokeWidth="1.2" strokeLinejoin="round" />
      {/* Feathered fletching */}
      <path d="M14 26L10 27.5L12.5 23.5M15.5 24.5L13 29.5L17 27" fill="#c94b3b" stroke="#4d1812" strokeWidth="0.9" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Faceted arcane bronze & sapphire staff emblem for Mage Quick Select slot.
 */
export function WeaponMageStaffIcon({ size = 34, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      {/* Staff shaft */}
      <line x1="9" y1="33" x2="27" y2="15" stroke="#3b2310" strokeWidth="5.2" strokeLinecap="round" />
      <line x1="9" y1="33" x2="27" y2="15" stroke="#8a582b" strokeWidth="2.8" strokeLinecap="round" />
      {/* Bronze cradle */}
      <path d="M21 15C21 10 25 7 30 7C33 7 34 9 34 12C34 17 30 21 25 21" stroke="#d99a32" strokeWidth="2.6" strokeLinecap="round" fill="none" />
      {/* Glowing sapphire crystal orb */}
      <polygon points="28,7.5 33,12 28,17.5 23,12" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.3" strokeLinejoin="round" />
      <polygon points="28,7.5 33,12 28,12" fill="#bae6fd" />
      <circle cx="28" cy="12" r="2.2" fill="#f0f9ff" fillOpacity="0.85" />
    </svg>
  );
}

/**
 * Octagonal bronze & dark-slate shield medallion containing a faceted ruby heart
 * matching the top-left HP bar crest in Desktop & Mobile gameplay mockups.
 */
export function HudHeartMedallionIcon({ size = 50, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 56 56" fill="none" className={className} aria-hidden="true">
      {/* Outer octagonal bronze bezel */}
      <polygon
        points="17,3 39,3 53,17 53,39 39,53 17,53 3,39 3,17"
        fill="#6b5130"
        stroke="#2b1e10"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
      {/* Highlight upper edge */}
      <polygon
        points="18.5,6 37.5,6 50,18.5 50,37.5 37.5,50 18.5,50 6,37.5 6,18.5"
        fill="#3d2f22"
        stroke="#c99a4b"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Inner faceted shield plate */}
      <path
        d="M14 14H42V28C42 36 35 42.5 28 45C21 42.5 14 36 14 28V14Z"
        fill="#241c15"
        stroke="#9b7844"
        strokeWidth="1.4"
      />
      {/* Ruby faceted heart jewel */}
      <path
        d="M28 40C28 40 16.5 32.5 16.5 24.5C16.5 20.4 19.7 17.5 23.4 17.5C25.8 17.5 27.2 18.8 28 20.4C28.8 18.8 30.2 17.5 32.6 17.5C36.3 17.5 39.5 20.4 39.5 24.5C39.5 32.5 28 40 28 40Z"
        fill="#c9352b"
        stroke="#4f120d"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Top-left bright facet */}
      <path
        d="M28 21.5C26.5 18.6 22 18.2 19.5 20.8C17.6 22.8 18 26 20 28.5L28 36V21.5Z"
        fill="#f06658"
        fillOpacity="0.65"
      />
      <ellipse cx="22.2" cy="22.6" rx="2.3" ry="1.4" transform="rotate(-35 22.2 22.6)" fill="#ffd1ca" />
    </svg>
  );
}

/**
 * Stylized upward leap arrow icon for the circular mobile JUMP button.
 */
export function ActionJumpIcon({ size = 24, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path
        d="M14 4L22 13H17V21H11V13H6L14 4Z"
        fill="#f5cf6e"
        stroke="#3b260b"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      <path d="M8 24H20" stroke="#e3c88e" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Faceted wooden-handled blacksmith hammer icon for Build buttons & HUD prompts.
 */
export function ActionBuildHammerIcon({ size = 22, className }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <path d="M6.5 23L16.5 11.5" stroke="#3b220e" strokeWidth="4.8" strokeLinecap="round" />
      <path d="M6.5 23L16.5 11.5" stroke="#a66d37" strokeWidth="2.6" strokeLinecap="round" />
      <path
        d="M12.5 7.5L17.5 3.5L23.5 9L20.5 12.5L17.5 10L15 12.5L12.5 7.5Z"
        fill="#c9d3de"
        stroke="#2f3a47"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M17.5 4.5L22.5 9L20 11.5L15.5 7Z" fill="#eef3f8" fillOpacity="0.6" />
    </svg>
  );
}

/**
 * Play triangle icon styled for Resume Game in the Pause Menu.
 */
