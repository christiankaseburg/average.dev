export function LaurelBranchSvg({
  flip = false,
  className,
}: {
  flip?: boolean;
  className?: string;
}) {
  return (
    <svg
      width="32"
      height="18"
      viewBox="0 0 32 18"
      fill="none"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      <path
        d="M2 14C9 12 18 9 30 4"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <ellipse cx="9" cy="10" rx="3.2" ry="1.4" transform="rotate(-35 9 10)" fill="currentColor" />
      <ellipse cx="15" cy="8" rx="3.2" ry="1.4" transform="rotate(-38 15 8)" fill="currentColor" />
      <ellipse cx="22" cy="5.5" rx="3" ry="1.3" transform="rotate(-42 22 5.5)" fill="currentColor" />
      <ellipse cx="12" cy="13.2" rx="2.8" ry="1.2" transform="rotate(14 12 13.2)" fill="currentColor" />
      <ellipse cx="19" cy="10.8" rx="2.7" ry="1.2" transform="rotate(12 19 10.8)" fill="currentColor" />
    </svg>
  );
}


export type StoneCornerPosition = 'tl' | 'tr' | 'bl' | 'br';
export type StoneCornerVariant = 'laurel' | 'meander' | 'stud' | 'filigree';

export interface StoneCornerMedallionSvgProps {
  corner: StoneCornerPosition;
  variant?: StoneCornerVariant;
  isDark?: boolean;
  className?: string;
}

/**
 * Sculpted rounded sandstone/slate corner ornament matching the Palisade
 * reference frames (olive laurel, Greek-key meander, rounded stud, or filigree).
 */
export function StoneCornerMedallionSvg({
  corner,
  variant = 'laurel',
  isDark = false,
  className,
}: StoneCornerMedallionSvgProps) {
  const scaleX = corner === 'tr' || corner === 'br' ? -1 : 1;
  const scaleY = corner === 'bl' || corner === 'br' ? -1 : 1;
  const transform = `scale(${scaleX}, ${scaleY})`;

  const stoneBase = isDark ? '#3a4659' : '#e5d5b7';
  const stoneHighlight = isDark ? '#54647d' : '#f7efe0';
  const stoneBorder = isDark ? '#1e2736' : '#7b6444';
  const bronze = isDark ? '#d99e3c' : '#c78c28';
  const bronzeLight = isDark ? '#f5cf73' : '#f0c45c';
  const bronzeDark = isDark ? '#6e4710' : '#70490f';

  if (variant === 'meander') {
    return (
      <svg
        aria-hidden="true"
        className={className}
        data-corner={corner}
        data-corner-variant={variant}
        fill="none"
        height="30"
        style={{ transform, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.35))' }}
        viewBox="0 0 30 30"
        width="30"
      >
        <path
          d="M3 22V8C3 5.23858 5.23858 3 8 3H22C24.2091 3 26 4.79086 26 7V10.5C26 11.6046 25.1046 12.5 24 12.5H12.5V24C12.5 25.1046 11.6046 26 10.5 26H7C4.79086 26 3 24.2091 3 22Z"
          fill={bronze}
          stroke={bronzeDark}
          strokeWidth="1.6"
        />
        <path
          d="M7 22V8C7 7.44772 7.44772 7 8 7H22V10H10V22H7Z"
          fill={bronzeLight}
          fillOpacity="0.4"
        />
        <path
          d="M21 7.5H11C9.067 7.5 7.5 9.067 7.5 11V21M16.5 7.5V10.2H10.2V16.5H7.5"
          stroke={bronzeDark}
          strokeWidth="1.4"
          strokeLinecap="square"
        />
        <circle cx="9.2" cy="9.2" r="1.4" fill={bronzeLight} />
      </svg>
    );
  }

  if (variant === 'filigree') {
    return (
      <svg
        aria-hidden="true"
        className={className}
        data-corner={corner}
        data-corner-variant={variant}
        fill="none"
        height="26"
        style={{ transform, filter: 'drop-shadow(0 1px 3px rgba(0,0,0,0.45))' }}
        viewBox="0 0 26 26"
        width="26"
      >
        <path
          d="M2 22V6C2 3.79086 3.79086 2 6 2H22L19 5.5H6.5C5.94772 5.5 5.5 5.94772 5.5 6.5V19L2 22Z"
          fill={bronze}
          stroke={bronzeDark}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
        <path
          d="M3.8 18.5V6.2C3.8 4.87452 4.87452 3.8 6.2 3.8H18.5"
          stroke={bronzeLight}
          strokeWidth="1.1"
          strokeLinecap="round"
        />
        <polygon
          points="7,2 10.5,5.5 7,9 3.5,5.5"
          fill={bronzeLight}
          stroke={bronzeDark}
          strokeWidth="1"
          transform="translate(-1.5, -0.5)"
        />
      </svg>
    );
  }

  if (variant === 'stud') {
    return (
      <svg
        aria-hidden="true"
        className={className}
        data-corner={corner}
        data-corner-variant={variant}
        fill="none"
        height="24"
        style={{ transform, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.3))' }}
        viewBox="0 0 24 24"
        width="24"
      >
        <rect
          x="2.5"
          y="2.5"
          width="17"
          height="17"
          rx="6"
          fill={stoneBase}
          stroke={stoneBorder}
          strokeWidth="1.6"
        />
        <path
          d="M5.5 14V8.5C5.5 6.84315 6.84315 5.5 8.5 5.5H14"
          stroke={stoneHighlight}
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="11" cy="11" r="3.4" fill={bronze} stroke={bronzeDark} strokeWidth="1.2" />
        <circle cx="10.2" cy="10.2" r="1.1" fill={bronzeLight} />
      </svg>
    );
  }

  // Default: sculpted rounded stone cap with golden olive laurel sprigs & bronze stud
  return (
    <svg
      aria-hidden="true"
      className={className}
      data-corner={corner}
      data-corner-variant={variant}
      fill="none"
      height="32"
      style={{ transform, filter: 'drop-shadow(0 2px 4px rgba(0,0,0,0.32))' }}
      viewBox="0 0 32 32"
      width="32"
    >
      {/* Rounded stone corner block */}
      <rect
        x="3"
        y="3"
        width="18"
        height="18"
        rx="6"
        fill={stoneBase}
        stroke={stoneBorder}
        strokeWidth="1.6"
      />
      <path
        d="M6 15.5V8.5C6 7.11929 7.11929 6 8.5 6H15.5"
        stroke={stoneHighlight}
        strokeWidth="1.3"
        strokeLinecap="round"
      />
      {/* Olive laurel leaves fanning along top and side */}
      <path d="M12 10C17 7.5 22 7 28 7.5" stroke={bronzeDark} strokeWidth="1.1" strokeLinecap="round" />
      <ellipse cx="19" cy="6.2" rx="3.3" ry="1.4" transform="rotate(-18 19 6.2)" fill={bronzeLight} stroke={bronzeDark} strokeWidth="0.7" />
      <ellipse cx="24.5" cy="6.4" rx="3" ry="1.3" transform="rotate(-6 24.5 6.4)" fill={bronze} stroke={bronzeDark} strokeWidth="0.7" />
      <ellipse cx="21.5" cy="9.4" rx="2.7" ry="1.2" transform="rotate(20 21.5 9.4)" fill={bronzeLight} stroke={bronzeDark} strokeWidth="0.7" />
      <path d="M10 12C7.5 17 7 22 7.5 28" stroke={bronzeDark} strokeWidth="1.1" strokeLinecap="round" />
      <ellipse cx="6.2" cy="19" rx="1.4" ry="3.3" transform="rotate(18 6.2 19)" fill={bronzeLight} stroke={bronzeDark} strokeWidth="0.7" />
      <ellipse cx="6.4" cy="24.5" rx="1.3" ry="3" transform="rotate(6 6.4 24.5)" fill={bronze} stroke={bronzeDark} strokeWidth="0.7" />
      <ellipse cx="9.4" cy="21.5" rx="1.2" ry="2.7" transform="rotate(-20 9.4 21.5)" fill={bronzeLight} stroke={bronzeDark} strokeWidth="0.7" />
      {/* Centered bronze rivet */}
      <circle cx="11.5" cy="11.5" r="3.2" fill={bronze} stroke={bronzeDark} strokeWidth="1.1" />
      <circle cx="10.7" cy="10.7" r="1" fill={bronzeLight} />
    </svg>
  );
}

export interface HangingBannerRibbonSvgProps {
  side: 'left' | 'right';
  className?: string;
}

/**
 * Royal-blue Mediterranean swallowtail banner trimmed in gold, tucked behind
 * the top edges of Find Games header plaque and panel cards.
 */
export function HangingBannerRibbonSvg({ side, className }: HangingBannerRibbonSvgProps) {
  return (
    <svg
      width="18"
      height="42"
      viewBox="0 0 18 42"
      fill="none"
      className={className}
      style={{
        transform: side === 'right' ? 'scaleX(-1)' : undefined,
        filter: 'drop-shadow(0 3px 4px rgba(0,0,0,0.34))',
      }}
      aria-hidden="true"
    >
      <path
        d="M2 1H16V39L9 31L2 39V1Z"
        fill="#2d5da3"
        stroke="#183561"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M5 1V32.5L9 28L13 32.5V1" stroke="#eab64d" strokeWidth="1.2" />
      <rect x="1.5" y="0.5" width="15" height="3.2" rx="1" fill="#eab64d" stroke="#7a5110" strokeWidth="0.9" />
    </svg>
  );
}

export interface TabLaurelFrameSvgProps {
  side: 'left' | 'right';
  className?: string;
}

/**
 * Compact golden olive laurel flourish flanking active tab labels.
 */
export function TabLaurelFrameSvg({ side, className }: TabLaurelFrameSvgProps) {
  return (
    <svg
      width="14"
      height="20"
      viewBox="0 0 14 20"
      fill="none"
      className={className}
      style={side === 'right' ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      <path d="M11 17C5 14 3.5 9 5.5 3" stroke="#6e4409" strokeWidth="1.2" strokeLinecap="round" />
      <ellipse cx="4.5" cy="12.5" rx="2.8" ry="1.3" transform="rotate(-35 4.5 12.5)" fill="#fff0ad" stroke="#7a4e0c" strokeWidth="0.6" />
      <ellipse cx="4.2" cy="8.5" rx="2.7" ry="1.2" transform="rotate(-12 4.2 8.5)" fill="#fff0ad" stroke="#7a4e0c" strokeWidth="0.6" />
      <ellipse cx="6.2" cy="4.8" rx="2.5" ry="1.1" transform="rotate(24 6.2 4.8)" fill="#fff0ad" stroke="#7a4e0c" strokeWidth="0.6" />
      <ellipse cx="7.4" cy="15.2" rx="2.4" ry="1.1" transform="rotate(-62 7.4 15.2)" fill="#f5d172" stroke="#7a4e0c" strokeWidth="0.6" />
    </svg>
  );
}

/**
 * Faceted raised fist emblem for Quick Select slot [1] matching gameplay HUD mockups.
 */
