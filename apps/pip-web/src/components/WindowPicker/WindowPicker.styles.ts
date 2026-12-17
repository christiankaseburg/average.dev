import { makeStyles, tokens } from '@fluentui/react-components';

export const useWindowPickerStyles = makeStyles({
  panel: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 0',
    minHeight: 0,
    padding: '16px',
    gap: '12px',
    backgroundColor: tokens.colorNeutralBackground2,
  },
  header: {
    display: 'flex',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: '12px',
    flexShrink: 0,
  },
  headerText: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 0',
    gap: '2px',
    minWidth: 0,
  },
  refreshBtn: {
    flexShrink: 0,
    whiteSpace: 'nowrap',
    paddingLeft: '10px',
    paddingRight: '10px',
  },
  subtitle: {
    color: tokens.colorNeutralForeground3,
  },
  searchBox: {
    width: '100%',
    flexShrink: 0,
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 0',
    minHeight: 0,
    overflowY: 'auto',
    gap: '8px',
    paddingRight: '4px',
  },
  emptyState: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '8px',
    flex: '1 1 0',
    padding: '32px 16px',
    color: tokens.colorNeutralForeground3,
  },
});

export const useWindowRowStyles = makeStyles({
  row: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    padding: '10px 12px',
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    flexShrink: 0,
    ':hover': {
      backgroundColor: tokens.colorNeutralBackground3Hover,
      border: `1px solid ${tokens.colorNeutralStroke1Hover}`,
    },
  },
  rowActive: {
    backgroundColor: tokens.colorBrandBackground2,
    border: `1px solid ${tokens.colorBrandStroke1}`,
    ':hover': {
      backgroundColor: tokens.colorBrandBackground2Hover,
      border: `1px solid ${tokens.colorBrandStroke1}`,
    },
  },
  iconBox: {
    width: '34px',
    height: '34px',
    flexShrink: 0,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground1,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  appIcon: {
    width: '22px',
    height: '22px',
    objectFit: 'contain',
  },
  monogram: {
    fontSize: '11px',
    fontWeight: 700,
    color: tokens.colorBrandForeground1,
    fontFamily: tokens.fontFamilyMonospace,
  },
  meta: {
    flex: '1 1 0',
    minWidth: 0,
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  windowTitle: {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  },
  badges: {
    display: 'flex',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: '6px',
  },
  dimText: {
    fontFamily: tokens.fontFamilyMonospace,
    color: tokens.colorNeutralForeground3,
  },
  pinBtn: {
    flexShrink: 0,
    whiteSpace: 'nowrap',
    paddingLeft: '10px',
    paddingRight: '10px',
  },
});
