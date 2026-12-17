import type { PipState, SnapCorner } from '@average.dev/pip-client';
import { Card, Spinner } from '@fluentui/react-components';
import { useOverlayControlsStyles } from './OverlayControls.styles';
import { PinnedCardsList } from './PinnedCardsList';
import { SelectedAppInspector } from './SelectedAppInspector';

export interface OverlayControlsProps {
  pipState: PipState | null;
  highlightedPinId: string;
  onFocusPin: (pinId: string) => void;
  onHighlightPin: (pinId: string) => void;
  onSnapToCorner: (pinId: string, corner: SnapCorner) => void;
  onResizePin: (pinId: string, width: number, height: number) => Promise<void> | void;
  onSetCardVisible: (pinId: string, visible: boolean) => void;
  onEditCrop: (pinId: string) => void;
  onClearCrop: (pinId: string) => void;
  onDeletePin: (pinId: string) => void;
  onClearSelection: () => void;
}

export function OverlayControls({
  pipState,
  highlightedPinId,
  onFocusPin,
  onHighlightPin,
  onSnapToCorner,
  onResizePin,
  onSetCardVisible,
  onEditCrop,
  onClearCrop,
  onDeletePin,
  onClearSelection,
}: OverlayControlsProps) {
  const styles = useOverlayControlsStyles();

  if (!pipState) {
    return (
      <section className={styles.panel} aria-label="Pinned Applications Workspace">
        <Card className={styles.loadingCard}>
          <Spinner size="small" label="Loading pinned overlays..." />
        </Card>
      </section>
    );
  }

  const focusedCard = pipState.focusedPinId
    ? (pipState.pinnedCards.find((card) => card.id === pipState.focusedPinId) ?? null)
    : null;

  return (
    <section className={styles.panel} aria-label="Pinned Applications Workspace">
      <PinnedCardsList
        pinnedCards={pipState.pinnedCards}
        focusedPinId={focusedCard?.id ?? ''}
        highlightedPinId={highlightedPinId}
        onFocusPin={onFocusPin}
        onHighlightPin={onHighlightPin}
        onSetCardVisible={onSetCardVisible}
        onDeletePin={onDeletePin}
        onClearAll={onClearSelection}
      />

      {focusedCard && (
        <SelectedAppInspector
          card={focusedCard}
          lockAspectRatio={pipState.settings.lockAspectRatio}
          onClose={() => onFocusPin('')}
          onEditCrop={onEditCrop}
          onClearCrop={onClearCrop}
          onSetCardVisible={onSetCardVisible}
          onSnapToCorner={onSnapToCorner}
          onResizePin={onResizePin}
          onDeletePin={onDeletePin}
        />
      )}
    </section>
  );
}
