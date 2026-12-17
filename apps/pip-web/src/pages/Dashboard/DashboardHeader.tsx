import { useEffect, useState } from 'react';
import {
  closeAppWindow,
  isAppWindowMaximised,
  minimiseAppWindow,
  toggleMaximiseAppWindow,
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
import { useDashboardPageStyles } from './DashboardPage.styles';

export interface DashboardHeaderProps {
  pinnedCount: number;
  isClickThrough: boolean;
  clickThroughHotkey: string;
}

export function DashboardHeader({
  pinnedCount,
  isClickThrough,
  clickThroughHotkey,
}: DashboardHeaderProps) {
  const styles = useDashboardPageStyles();
  const [isMaximised, setIsMaximised] = useState(false);
  const isPipActive = pinnedCount > 0;

  useEffect(() => {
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
  }, []);

  const handleToggleMaximise = () => {
    void toggleMaximiseAppWindow().then((next) => {
      setIsMaximised(next);
    });
  };

  return (
    <header className={styles.titleBar}>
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
            {`Click-Through (${clickThroughHotkey})`}
          </Badge>
        )}
      </div>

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
    </header>
  );
}
