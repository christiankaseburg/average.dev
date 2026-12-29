import { LaurelBranchSvg } from './OrnamentSvgs';

export interface PalisadeCrestLogoProps {
  subtitle?: string;
  size?: 'sm' | 'md' | 'lg';
  asHeading?: boolean;
  transitionName?: string;
}

/**
 * Multi-tone faceted gladius sword icon for the Start Game home button.
 */

export function PalisadeCrestLogo({
  subtitle,
  size = 'lg',
  asHeading = true,
  transitionName,
}: PalisadeCrestLogoProps) {
  const fontSize =
    size === 'sm'
      ? 'clamp(1.2rem, 1rem + 0.8vw, 1.55rem)'
      : size === 'md'
        ? 'clamp(1.7rem, 1.25rem + 1.8vw, 2.5rem)'
        : 'clamp(2.75rem, 1.8rem + 4.2vw, 4.8rem)';

  const showArchLaurels = size === 'lg';
  const titleTextStyle = {
    fontFamily: 'var(--font-display)',
    fontSize,
    fontWeight: 900,
    letterSpacing: '0.07em',
    lineHeight: 1,
    background: 'linear-gradient(180deg, #ffedab 0%, #f0b640 46%, #b86c10 100%)',
    WebkitBackgroundClip: 'text',
    WebkitTextFillColor: 'transparent',
    WebkitTextStroke: size === 'lg' ? '2px #4c2c0a' : '1px #4c2c0a',
    paintOrder: 'stroke fill',
    filter:
      size === 'lg'
        ? 'drop-shadow(0 5px 0 #3f2207) drop-shadow(0 10px 18px rgba(0, 0, 0, 0.52))'
        : 'drop-shadow(0 2px 0 #3f2207) drop-shadow(0 5px 10px rgba(0, 0, 0, 0.45))',
  } as const;
  const subtitleStyle = {
    margin: 0,
    marginTop: '0.35rem',
    padding: '0.2rem 1.1rem',
    borderRadius: '0.45rem',
    fontFamily: 'var(--font-display)',
    fontSize: size === 'sm' ? '0.65rem' : '0.82rem',
    fontWeight: 700,
    letterSpacing: '0.18em',
    textTransform: 'uppercase',
    color: 'var(--palisade-heading)',
    background: 'var(--palisade-panel-bg-strong)',
    border: '1.5px solid var(--palisade-panel-border-strong)',
    boxShadow: '0 6px 16px rgba(0,0,0,0.28)',
    outline: 'none',
    width: 'fit-content',
  } as const;

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        position: 'relative',
        userSelect: 'none',
        width: 'fit-content',
        ...(transitionName ? { viewTransitionName: transitionName } : {}),
      }}
    >
      {showArchLaurels && (
        <svg
          width="170"
          height="32"
          viewBox="0 0 170 32"
          fill="none"
          aria-hidden="true"
          style={{ marginBottom: '-10px', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))' }}
        >
          <path d="M18 28C44 10 66 5 83 5" stroke="#d89d2b" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M152 28C126 10 104 5 87 5" stroke="#d89d2b" strokeWidth="2.2" strokeLinecap="round" />
          {[32, 48, 65, 80].map((cx, i) => (
            <ellipse
              key={`l-${cx}`}
              cx={cx}
              cy={19 - i * 4.5}
              rx="6.5"
              ry="2.8"
              transform={`rotate(${-30 + i * 10} ${cx} ${19 - i * 4.5})`}
              fill="#f0be52"
              stroke="#784a0c"
              strokeWidth="0.9"
            />
          ))}
          {[138, 122, 105, 90].map((cx, i) => (
            <ellipse
              key={`r-${cx}`}
              cx={cx}
              cy={19 - i * 4.5}
              rx="6.5"
              ry="2.8"
              transform={`rotate(${30 - i * 10} ${cx} ${19 - i * 4.5})`}
              fill="#f0be52"
              stroke="#784a0c"
              strokeWidth="0.9"
            />
          ))}
        </svg>
      )}

      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: size === 'sm' ? '0.3rem' : '0.5rem',
        }}
      >
        {!showArchLaurels && (
          <span
            style={{
              color: '#e5a93c',
              display: 'inline-flex',
              filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))',
            }}
          >
            <LaurelBranchSvg />
          </span>
        )}
        {asHeading && !subtitle ? (
          <h1 tabIndex={-1} style={{ margin: 0, outline: 'none', ...titleTextStyle }}>
            PALISADE
          </h1>
        ) : (
          <span style={titleTextStyle}>PALISADE</span>
        )}
        {!showArchLaurels && (
          <span
            style={{
              color: '#e5a93c',
              display: 'inline-flex',
              filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))',
            }}
          >
            <LaurelBranchSvg flip />
          </span>
        )}
      </div>

      {showArchLaurels && (
        <svg
          width="160"
          height="24"
          viewBox="0 0 160 24"
          fill="none"
          aria-hidden="true"
          style={{ marginTop: '-6px', filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))' }}
        >
          <path d="M22 4C48 16 68 20 82 18" stroke="#d89d2b" strokeWidth="2" strokeLinecap="round" />
          <path d="M138 4C112 16 92 20 78 18" stroke="#d89d2b" strokeWidth="2" strokeLinecap="round" />
          {[36, 52, 68].map((cx, i) => (
            <ellipse
              key={`bl-${cx}`}
              cx={cx}
              cy={10 + i * 3.2}
              rx="6"
              ry="2.5"
              transform={`rotate(${24 - i * 8} ${cx} ${10 + i * 3.2})`}
              fill="#e6ad3a"
              stroke="#784a0c"
              strokeWidth="0.9"
            />
          ))}
          {[124, 108, 92].map((cx, i) => (
            <ellipse
              key={`br-${cx}`}
              cx={cx}
              cy={10 + i * 3.2}
              rx="6"
              ry="2.5"
              transform={`rotate(${-24 + i * 8} ${cx} ${10 + i * 3.2})`}
              fill="#e6ad3a"
              stroke="#784a0c"
              strokeWidth="0.9"
            />
          ))}
        </svg>
      )}

      {subtitle &&
        (asHeading ? (
          <h1 tabIndex={-1} style={subtitleStyle}>
            {subtitle}
          </h1>
        ) : (
          <span style={subtitleStyle}>{subtitle}</span>
        ))}
    </div>
  );
}

