import type { PinnedCard } from '@average.dev/pip-client';
import {
  Badge,
  Body1Strong,
  Button,
  Caption1,
  Card,
  Tooltip,
  mergeClasses,
} from '@fluentui/react-components';
import { DeleteRegular, EyeOffRegular, EyeRegular } from '@fluentui/react-icons';
import { useOverlayControlsStyles } from './OverlayControls.styles';

export interface PinnedCardsListProps {
  pinnedCards: PinnedCard[];
  focusedPinId: string;
  highlightedPinId: string;
  onFocusPin: (pinId: string) => void;
  onHighlightPin: (pinId: string) => void;
  onSetCardVisible: (pinId: string, visible: boolean) => void;
  onDeletePin: (pinId: string) => void;
  onClearAll: () => void;
}

function buildPinLabels(cards: PinnedCard[]): Map<string, string> {
  const counts = new Map<number, number>();
  for (const card of cards) {
    const windowId = card.targetWindow.windowId;
    counts.set(windowId, (counts.get(windowId) ?? 0) + 1);
  }
  const seen = new Map<number, number>();
  const labels = new Map<string, string>();
  for (const card of cards) {
    const windowId = card.targetWindow.windowId;
    if ((counts.get(windowId) ?? 0) > 1) {
      const nextIdx = (seen.get(windowId) ?? 0) + 1;
      seen.set(windowId, nextIdx);
      labels.set(card.id, `#${nextIdx}`);
    }
  }
  return labels;
}

export function PinnedCardsList({
  pinnedCards,
  focusedPinId,
  highlightedPinId,
  onFocusPin,
  onHighlightPin,
  onSetCardVisible,
  onDeletePin,
  onClearAll,
}: PinnedCardsListProps) {
  const styles = useOverlayControlsStyles();
  const duplicateLabels = buildPinLabels(pinnedCards);

  if (pinnedCards.length === 0) {
    return (
      <Card className={styles.activeCard}>
        <div className={styles.activeMeta}>
          <Caption1 className={styles.kicker}>Picture-in-Picture Standby</Caption1>
          <Caption1 className={styles.standbyText}>
            Click Create Pin on an application on the left to add a live card you can inspect,
            drag, or delete here.
          </Caption1>
        </div>
      </Card>
    );
  }

  return (
    <Card className={styles.activeCard} aria-label="Pinned Applications">
      <div className={styles.pinnedHeader}>
        <Caption1 className={styles.kicker}>{`Pinned Cards (${pinnedCards.length})`}</Caption1>
        <Button
          appearance="subtle"
          size="small"
          icon={<DeleteRegular />}
          onClick={onClearAll}
          aria-label="Delete all pins"
        >
          Clear All
        </Button>
      </div>

      <div className={styles.pinnedList}>
        {pinnedCards.map((card) => {
          const isFocused = card.id === focusedPinId;
          const isHighlighted = isFocused || card.id === highlightedPinId;
          const title = card.targetWindow.title;
          const dupTag = duplicateLabels.get(card.id);

          return (
            <div
              key={card.id}
              data-highlighted={isHighlighted ? 'true' : 'false'}
              className={mergeClasses(
                styles.pinnedRow,
                isHighlighted && styles.pinnedRowHighlighted,
              )}
              onPointerEnter={() => onHighlightPin(card.id)}
              onPointerLeave={() => onHighlightPin('')}
            >
              <Tooltip
                content={
                  isFocused
                    ? `${title} (Click to unselect)`
                    : `${title} (Click to inspect & highlight)`
                }
                relationship="label"
              >
                <button
                  type="button"
                  className={styles.pinnedSelectBtn}
                  onPointerDown={() => onHighlightPin(card.id)}
                  onPointerUp={() => onHighlightPin('')}
                  onPointerCancel={() => onHighlightPin('')}
                  onClick={() => onFocusPin(isFocused ? '' : card.id)}
                  aria-pressed={isFocused}
                >
                  <div className={styles.kickerRow}>
                    <Body1Strong className={styles.activeTitle}>{title}</Body1Strong>
                    {dupTag && (
                      <Badge appearance="tint" color="brand" size="small">
                        {dupTag}
                      </Badge>
                    )}
                    {card.cropRegion && (
                      <Badge appearance="tint" color="success" size="small">
                        Cropped
                      </Badge>
                    )}
                    {!card.cardVisible && (
                      <Badge appearance="tint" color="subtle" size="small">
                        Hidden
                      </Badge>
                    )}
                  </div>
                  <Caption1 className={styles.activeSub}>
                    {card.cardRect.width}×{card.cardRect.height}px ·{' '}
                    {card.monitorName || 'Primary Display'}
                  </Caption1>
                </button>
              </Tooltip>

              <div className={styles.bannerActions}>
                <Tooltip content={card.cardVisible ? 'Hide card' : 'Show card'} relationship="label">
                  <Button
                    appearance="subtle"
                    size="small"
                    icon={card.cardVisible ? <EyeOffRegular /> : <EyeRegular />}
                    onClick={() => onSetCardVisible(card.id, !card.cardVisible)}
                    aria-label={`${card.cardVisible ? 'Hide' : 'Show'} ${title} quick toggle`}
                  />
                </Tooltip>
                <Tooltip content="Delete pin" relationship="label">
                  <Button
                    appearance="subtle"
                    size="small"
                    icon={<DeleteRegular />}
                    onClick={() => onDeletePin(card.id)}
                    aria-label={`Delete ${title} quick action`}
                  />
                </Tooltip>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
