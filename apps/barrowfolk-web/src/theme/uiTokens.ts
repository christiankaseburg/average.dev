export const UI_SURFACE = {
  pageBg: 'linear-gradient(160deg, #ffe0ab 0%, #f5d08f 55%, #e8be78 100%)',
  headerBg: 'rgba(255, 245, 222, 0.92)',
  panel: 'rgba(255, 248, 232, 0.94)',
  panelSolid: '#fff7e6',
  card: 'rgba(247, 234, 206, 0.94)',
  cardMuted: 'rgba(237, 219, 184, 0.78)',
  input: '#fffdf7',
  slotEmpty: 'rgba(235, 217, 181, 0.72)',
  slotEquipped: 'rgba(248, 237, 212, 0.98)',
  thumbnailWell: 'radial-gradient(circle at 50% 44%, #fffdf7 0%, #f0dbb0 100%)',
  thumbnailWellEmpty: 'rgba(224, 202, 162, 0.82)',
} as const;

export const UI_BORDER = {
  subtle: 'rgba(92, 68, 42, 0.26)',
  strong: 'rgba(74, 54, 32, 0.5)',
  accent: 'rgba(47, 93, 58, 0.72)',
  armor: 'rgba(47, 93, 58, 0.58)',
  danger: 'rgba(153, 27, 27, 0.65)',
  success: 'rgba(39, 103, 73, 0.7)',
} as const;

export const UI_TEXT = {
  primary: '#231a11',
  secondary: '#52402d',
  muted: '#735d44',
  accent: '#2c5530',
  heading: '#1e160e',
  danger: '#991b1b',
  success: '#1f5132',
  info: '#284b5c',
} as const;

export const BADGE_STYLES = {
  green: { bg: '#d6ebd9', color: '#1b4328', borderColor: '#6fa37b' },
  amber: { bg: '#f2d9a0', color: '#4a310f', borderColor: '#c49b52' },
  cyan: { bg: '#d6e6e3', color: '#1d4440', borderColor: '#6fa39a' },
  red: { bg: '#f5d2d2', color: '#7f1d1d', borderColor: '#c97a7a' },
  purple: { bg: '#e6dfd5', color: '#3f3428', borderColor: '#a69784' },
  neutral: { bg: '#ede0c4', color: '#3b2e1e', borderColor: '#bba580' },
  blue: { bg: '#d8e4ec', color: '#1e3a52', borderColor: '#7a9bb5' },
} as const;

export const PRIMARY_BUTTON_STYLES = {
  bg: '#2f5d3a',
  color: '#fffaf0',
  borderWidth: '1px',
  borderColor: '#22452a',
  fontWeight: '700',
  _hover: { bg: '#254b2e', borderColor: '#1b3822' },
  _disabled: { opacity: 0.48, cursor: 'not-allowed', _hover: { bg: '#2f5d3a' } },
} as const;

export const SECONDARY_BUTTON_STYLES = {
  bg: '#ead6b0',
  color: '#231a11',
  borderWidth: '1px',
  borderColor: '#b89c72',
  fontWeight: '600',
  _hover: { bg: '#dfc594', borderColor: '#8d724c' },
  _disabled: { opacity: 0.48, cursor: 'not-allowed' },
} as const;

export const SUCCESS_BUTTON_STYLES = {
  bg: '#276749',
  color: '#fffaf0',
  borderWidth: '1px',
  borderColor: '#1e523a',
  fontWeight: '700',
  _hover: { bg: '#22543d' },
  _disabled: { opacity: 0.48, cursor: 'not-allowed' },
} as const;

export const DANGER_BUTTON_STYLES = {
  bg: '#9b2c2c',
  color: '#fffaf0',
  borderWidth: '1px',
  borderColor: '#742a2a',
  fontWeight: '600',
  _hover: { bg: '#822727', color: '#ffffff' },
  _disabled: { opacity: 0.48, cursor: 'not-allowed' },
} as const;

export const INPUT_STYLES = {
  bg: UI_SURFACE.input,
  color: UI_TEXT.primary,
  borderColor: UI_BORDER.subtle,
  _placeholder: { color: UI_TEXT.muted },
  _focusVisible: { borderColor: '#2f5d3a', boxShadow: '0 0 0 1px #2f5d3a' },
} as const;
