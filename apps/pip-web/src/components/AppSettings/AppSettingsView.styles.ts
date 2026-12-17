import { makeStyles, tokens } from '@fluentui/react-components';

export const useAppSettingsStyles = makeStyles({
  page: {
    display: 'flex',
    flexDirection: 'column',
    flex: '1 1 0',
    minHeight: 0,
    gap: '16px',
    overflowY: 'auto',
    paddingRight: '2px',
    maxWidth: '720px',
  },
  header: {
    display: 'flex',
    flexDirection: 'column',
    gap: '4px',
  },
  subtitle: {
    color: tokens.colorNeutralForeground3,
  },
  loadingCard: {
    padding: '24px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: tokens.colorNeutralBackground2,
  },
  settingCard: {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '16px',
    padding: '14px 16px',
    backgroundColor: tokens.colorNeutralBackground2,
  },
  settingLeft: {
    display: 'flex',
    alignItems: 'center',
    gap: '12px',
    flex: '1 1 0',
    minWidth: 0,
  },
  settingIcon: {
    width: '34px',
    height: '34px',
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground3,
    border: `1px solid ${tokens.colorNeutralStroke2}`,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    color: tokens.colorBrandForeground1,
    flexShrink: 0,
  },
  settingMeta: {
    display: 'flex',
    flexDirection: 'column',
    gap: '2px',
    minWidth: 0,
  },
  settingControl: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    flexShrink: 0,
  },
  stateText: {
    color: tokens.colorNeutralForeground2,
    minWidth: '24px',
    textAlign: 'right',
  },
});
