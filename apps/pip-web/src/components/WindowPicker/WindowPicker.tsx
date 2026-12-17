import type { WindowInfo } from '@average.dev/pip-client';
import {
  Body1Strong,
  Button,
  Caption1,
  Card,
  SearchBox,
  Spinner,
  Text,
} from '@fluentui/react-components';
import { ArrowClockwiseRegular, DesktopRegular } from '@fluentui/react-icons';
import { useWindowPickerStyles } from './WindowPicker.styles';
import { WindowRow } from './WindowRow';

export interface WindowPickerProps {
  windows: WindowInfo[];
  pinCountByWindowId: ReadonlyMap<number, number>;
  searchQuery: string;
  isLoading: boolean;
  isRefreshing: boolean;
  onSearchChange: (query: string) => void;
  onRefresh: () => void;
  onCreatePin: (windowId: number) => void;
}

export function WindowPicker({
  windows,
  pinCountByWindowId,
  searchQuery,
  isLoading,
  isRefreshing,
  onSearchChange,
  onRefresh,
  onCreatePin,
}: WindowPickerProps) {
  const styles = useWindowPickerStyles();

  return (
    <Card className={styles.panel} aria-label="Running Applications">
      <header className={styles.header}>
        <div className={styles.headerText}>
          <Body1Strong as="h2">Open Applications</Body1Strong>
          <Caption1 className={styles.subtitle}>
            Create one or more Picture-in-Picture pins for any running application, then manage or
            delete them on the right.
          </Caption1>
        </div>
        <Button
          appearance="secondary"
          size="small"
          className={styles.refreshBtn}
          icon={isRefreshing ? <Spinner size="extra-tiny" /> : <ArrowClockwiseRegular />}
          onClick={onRefresh}
          disabled={isRefreshing || isLoading}
          aria-label="Refresh windows"
        >
          Refresh
        </Button>
      </header>

      <SearchBox
        className={styles.searchBox}
        value={searchQuery}
        onChange={(_ev, data) => onSearchChange(data.value)}
        placeholder="Filter by app name or process (e.g. RuneLite)..."
        aria-label="Filter applications"
      />

      <div className={styles.list}>
        {isLoading && (
          <div className={styles.emptyState}>
            <Spinner size="small" label="Scanning desktop windows..." />
          </div>
        )}

        {!isLoading && windows.length === 0 && (
          <div className={styles.emptyState}>
            <DesktopRegular fontSize={28} />
            <Text size={200}>No matching desktop windows found.</Text>
          </div>
        )}

        {!isLoading &&
          windows.map((win) => (
            <WindowRow
              key={win.windowId}
              win={win}
              pinCount={pinCountByWindowId.get(win.windowId) ?? 0}
              onCreatePin={onCreatePin}
            />
          ))}
      </div>
    </Card>
  );
}
