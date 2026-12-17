import { useEffect, useState } from 'react';
import {
  closeAppWindow,
  getHostOS,
  isAppWindowMaximised,
  minimiseAppWindow,
  toggleMaximiseAppWindow,
  type HostOS,
} from '@average.dev/pip-client';
import { Badge, Body1Strong, Tooltip, mergeClasses } from '@fluentui/react-components';
import {
  DismissRegular,
  LockClosedRegular,
  MaximizeRegular,
  PictureInPictureRegular,
  ShieldCheckmarkRegular,
  SquareMultipleRegular,
  SubtractRegular,
} from '@fluentui/react-icons';
import { formatHotkeyLabel } from '../../components/OverlayControls/OverlayControls.constants';
import { useDashboardPageStyles } from './DashboardPage.styles';

export interface DashboardHeaderProps {
  pinnedCount: number;
  isClickThrough: boolean;
  clickThroughHotkey: string;
  hostOS?: HostOS;
}

export function DashboardHeader({
  pinnedCount,
  isClickThrough,
  clickThroughHotkey,
  hostOS,
}: DashboardHeaderProps) {
  const styles = useDashboardPageStyles();
  const [isMaximised, setIsMaximised] = useState(false);
  const isPipActive = pinnedCount > 0;
  const effectiveOS = hostOS ?? getHostOS();
  const isMac = effectiveOS === 'darwin';

  useEffect(() => {
    if (isMac) {
      return;
    }
    let active = true;
    const syncMaximised = () => {
      void isAppWindowMaximised().then((next) => {
        if (active) {
          setIsMaximised(next);
        }
      });
    };
    syncMaximised();
    window.addEventListener('resize', syncMaximised);
    return () => {
      active = false;
      window.removeEventListener('resize', syncMaximised);
    };
  }, [isMac]);

  const handleToggleMaximise = () => {
    void toggleMaximiseAppWindow().then((next) => {
      setIsMaximised(next);
    });
  };

  return (
    <header className={mergeClasses(styles.titleBar, isMac && styles.titleBarMac)}>
      <div className={mergeClasses(styles.brand, 'wails-nc-caption')}>
        <div className={styles.brandIcon}>
          <PictureInPictureRegular fontSize={16} />
        </div>
        <Body1Strong as="h1" className={styles.brandTitle}>
          PeekBox
        </Body1Strong>
      </div>

      <div className={mergeClasses(styles.dragSpacer, 'wails-nc-caption')} aria-hidden="true" />

      <div className={mergeClasses(styles.statusGroup, 'wails-nc-client')}>
        <Badge
          appearance="tint"
          color={isPipActive ? 'success' : 'subtle'}
          size="medium"
          icon={<ShieldCheckmarkRegular />}
        >
          {isPipActive ? `${pinnedCount} Pinned` : 'Standby'}
        </Badge>
        {isClickThrough && (
          <Badge appearance="tint" color="warning" size="medium" icon={<LockClosedRegular />}>
            {`Click-Through (${formatHotkeyLabel(clickThroughHotkey, effectiveOS)})`}
          </Badge>
        )}
      </div>

      {!isMac && (
        <div className={styles.windowControls}>
          <Tooltip content="Minimize" relationship="label">
            <button
              type="button"
              className={mergeClasses(styles.captionBtn, 'wails-nc-minimize')}
              onClick={() => {
                void minimiseAppWindow();
              }}
              aria-label="Minimize window"
            >
              <SubtractRegular fontSize={14} />
            </button>
          </Tooltip>

          <Tooltip content={isMaximised ? 'Restore' : 'Maximize'} relationship="label">
            <button
              type="button"
              className={mergeClasses(styles.captionBtn, 'wails-nc-maximize')}
              onClick={handleToggleMaximise}
              aria-label={isMaximised ? 'Restore window' : 'Maximize window'}
            >
              {isMaximised ? (
                <SquareMultipleRegular fontSize={14} />
              ) : (
                <MaximizeRegular fontSize={14} />
              )}
            </button>
          </Tooltip>

          <Tooltip content="Minimize to tray" relationship="label">
            <button
              type="button"
              className={mergeClasses(styles.captionBtn, styles.closeBtn, 'wails-nc-close')}
              onClick={() => {
                void closeAppWindow();
              }}
              aria-label="Hide to system tray"
            >
              <DismissRegular fontSize={14} />
            </button>
          </Tooltip>
        </div>
      )}
    </header>
  );
}
