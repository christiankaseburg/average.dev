import type { WindowInfo } from '@average.dev/pip-client';
import {
  Badge,
  Body1Strong,
  Button,
  Caption1,
  Tooltip,
  mergeClasses,
} from '@fluentui/react-components';
import { PinRegular } from '@fluentui/react-icons';
import { useWindowRowStyles } from './WindowPicker.styles';
import { getWindowMonogram } from './windowMonogram';

export interface WindowRowProps {
  win: WindowInfo;
  pinCount: number;
  onCreatePin: (windowId: number) => void;
}

export function WindowRow({ win, pinCount, onCreatePin }: WindowRowProps) {
  const styles = useWindowRowStyles();
  const hasPins = pinCount > 0;

  return (
    <div className={mergeClasses(styles.row, hasPins && styles.rowActive)}>
      <div className={styles.iconBox}>
        {win.iconDataUrl ? (
          <img src={win.iconDataUrl} alt="" className={styles.appIcon} />
        ) : (
          <span className={styles.monogram}>{getWindowMonogram(win.processName)}</span>
        )}
      </div>

      <div className={styles.meta}>
        <Tooltip content={win.title} relationship="label">
          <Body1Strong className={styles.windowTitle}>{win.title}</Body1Strong>
        </Tooltip>
        <div className={styles.badges}>
          <Badge appearance="tint" color="subtle" size="small">
            {win.processName}
          </Badge>
          <Caption1 className={styles.dimText}>
            {win.width}×{win.height}
          </Caption1>
          {hasPins && (
            <Badge appearance="tint" color="brand" size="small">
              {`${pinCount} pinned`}
            </Badge>
          )}
          {win.isMinimized && (
            <Badge appearance="tint" color="warning" size="small">
              Minimized
            </Badge>
          )}
        </div>
      </div>

      <Button
        appearance="secondary"
        size="small"
        className={styles.pinBtn}
        icon={<PinRegular />}
        onClick={() => onCreatePin(win.windowId)}
      >
        Create Pin
      </Button>
    </div>
  );
}
