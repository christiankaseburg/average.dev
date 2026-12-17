import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import { PIP_CORNERS, type PinnedCard, type SnapCorner } from '@average.dev/pip-client';
import {
  Badge,
  Body1Strong,
  Button,
  Caption1,
  Card,
  Input,
  ToggleButton,
  Tooltip,
} from '@fluentui/react-components';
import {
  ArrowCounterclockwiseRegular,
  CropRegular,
  DeleteRegular,
  DismissRegular,
  EyeOffRegular,
  EyeRegular,
} from '@fluentui/react-icons';
import { CORNER_LABELS } from './OverlayControls.constants';
import { useOverlayControlsStyles } from './OverlayControls.styles';

const MIN_PIN_WIDTH = 160;
const MAX_PIN_WIDTH = 3840;
const MIN_PIN_HEIGHT = 60;
const MAX_PIN_HEIGHT = 2160;

export interface SelectedAppInspectorProps {
  card: PinnedCard;
  lockAspectRatio: boolean;
  onClose: () => void;
  onEditCrop: (pinId: string) => void;
  onClearCrop: (pinId: string) => void;
  onSetCardVisible: (pinId: string, visible: boolean) => void;
  onSnapToCorner: (pinId: string, corner: SnapCorner) => void;
  onResizePin: (pinId: string, width: number, height: number) => Promise<void> | void;
  onDeletePin: (pinId: string) => void;
}

function clampDim(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

function parseDimOrFallback(raw: string, min: number, max: number, fallback: number): number {
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? clampDim(parsed, min, max) : fallback;
}

function resolveAspect(card: PinnedCard): number {
  if (card.sourceAspect > 0) {
    return card.sourceAspect;
  }
  if (card.cardRect.width > 0 && card.cardRect.height > 0) {
    return card.cardRect.width / card.cardRect.height;
  }
  return 16 / 9;
}

export function SelectedAppInspector({
  card,
  lockAspectRatio,
  onClose,
  onEditCrop,
  onClearCrop,
  onSetCardVisible,
  onSnapToCorner,
  onResizePin,
  onDeletePin,
}: SelectedAppInspectorProps) {
  const styles = useOverlayControlsStyles();
  const title = card.targetWindow.title;
  const aspect = resolveAspect(card);

  const [widthDraft, setWidthDraft] = useState(String(card.cardRect.width));
  const [heightDraft, setHeightDraft] = useState(String(card.cardRect.height));
  const editingAxisRef = useRef<'w' | 'h' | null>(null);
  const prevCardIdRef = useRef(card.id);
  const resizeInFlightRef = useRef(false);
  const pendingResizeRef = useRef<{ pinId: string; width: number; height: number } | null>(null);

  useEffect(() => {
    const switchedCard = prevCardIdRef.current !== card.id;
    prevCardIdRef.current = card.id;
    if (switchedCard) {
      editingAxisRef.current = null;
      pendingResizeRef.current = null;
      setWidthDraft(String(card.cardRect.width));
      setHeightDraft(String(card.cardRect.height));
      return;
    }
    if (editingAxisRef.current !== 'w') {
      setWidthDraft(String(card.cardRect.width));
    }
    if (editingAxisRef.current !== 'h') {
      setHeightDraft(String(card.cardRect.height));
    }
  }, [card.id, card.cardRect.height, card.cardRect.width]);

  const sendResizeLive = useCallback(
    (pinId: string, width: number, height: number) => {
      if (resizeInFlightRef.current) {
        pendingResizeRef.current = { pinId, width, height };
        return;
      }
      resizeInFlightRef.current = true;
      void Promise.resolve(onResizePin(pinId, width, height)).finally(() => {
        resizeInFlightRef.current = false;
        const queued = pendingResizeRef.current;
        pendingResizeRef.current = null;
        if (queued && queued.pinId === prevCardIdRef.current) {
          sendResizeLive(queued.pinId, queued.width, queued.height);
        }
      });
    },
    [onResizePin],
  );

  const handleWidthChange = (raw: string) => {
    editingAxisRef.current = 'w';
    setWidthDraft(raw);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < MIN_PIN_WIDTH || parsed > MAX_PIN_WIDTH) {
      return;
    }
    const nextH = lockAspectRatio
      ? clampDim(Math.round(parsed / aspect), MIN_PIN_HEIGHT, MAX_PIN_HEIGHT)
      : parseDimOrFallback(heightDraft, MIN_PIN_HEIGHT, MAX_PIN_HEIGHT, card.cardRect.height);
    if (lockAspectRatio) {
      setHeightDraft(String(nextH));
    }
    sendResizeLive(card.id, parsed, nextH);
  };

  const handleHeightChange = (raw: string) => {
    editingAxisRef.current = 'h';
    setHeightDraft(raw);
    const parsed = Number.parseInt(raw, 10);
    if (!Number.isFinite(parsed) || parsed < MIN_PIN_HEIGHT || parsed > MAX_PIN_HEIGHT) {
      return;
    }
    const nextW = lockAspectRatio
      ? clampDim(Math.round(parsed * aspect), MIN_PIN_WIDTH, MAX_PIN_WIDTH)
      : parseDimOrFallback(widthDraft, MIN_PIN_WIDTH, MAX_PIN_WIDTH, card.cardRect.width);
    if (lockAspectRatio) {
      setWidthDraft(String(nextW));
    }
    sendResizeLive(card.id, nextW, parsed);
  };

  const commitSize = (axis: 'w' | 'h' | null = editingAxisRef.current) => {
    const rawW = parseDimOrFallback(widthDraft, MIN_PIN_WIDTH, MAX_PIN_WIDTH, card.cardRect.width);
    const rawH = parseDimOrFallback(heightDraft, MIN_PIN_HEIGHT, MAX_PIN_HEIGHT, card.cardRect.height);
    const lockedH = clampDim(Math.round(rawW / aspect), MIN_PIN_HEIGHT, MAX_PIN_HEIGHT);
    const lockedW = clampDim(Math.round(rawH * aspect), MIN_PIN_WIDTH, MAX_PIN_WIDTH);
    const nextW = lockAspectRatio && axis === 'h' ? lockedW : rawW;
    const nextH = lockAspectRatio && axis !== 'h' ? lockedH : rawH;
    setWidthDraft(String(nextW));
    setHeightDraft(String(nextH));
    if (nextW !== card.cardRect.width || nextH !== card.cardRect.height) {
      sendResizeLive(card.id, nextW, nextH);
    }
  };

  const handleSizeBlur = () => {
    const activeAxis = editingAxisRef.current;
    editingAxisRef.current = null;
    commitSize(activeAxis);
  };

  const handleSizeKeyDown = (ev: ReactKeyboardEvent<HTMLInputElement>) => {
    if (ev.key === 'Enter') {
      commitSize();
    }
  };

  return (
    <Card className={styles.inspectorCard} aria-label="Selected Application Controls">
      <div className={styles.inspectorHeader}>
        <div className={styles.activeMeta}>
          <div className={styles.kickerRow}>
            <Caption1 className={styles.kicker}>Selected Pin</Caption1>
            <Badge appearance="tint" color="subtle" size="small">
              {card.targetWindow.processName}
            </Badge>
            {card.cropRegion && (
              <Badge appearance="tint" color="success" size="small">
                Cropped
              </Badge>
            )}
          </div>
          <Tooltip content={title} relationship="label">
            <Body1Strong className={styles.activeTitle}>{title}</Body1Strong>
          </Tooltip>
          <Caption1 className={styles.activeSub}>
            {card.cardRect.width}×{card.cardRect.height}px ·{' '}
            {card.monitorName || 'Primary Display'}
          </Caption1>
        </div>

        <Tooltip content="Close selected pin" relationship="label">
          <Button
            appearance="subtle"
            size="small"
            icon={<DismissRegular />}
            onClick={onClose}
            aria-label="Close selected pin"
          />
        </Tooltip>
      </div>

      <div className={styles.inspectorActions}>
        <Button
          appearance="secondary"
          size="small"
          icon={<CropRegular />}
          onClick={() => onEditCrop(card.id)}
          aria-label={`Edit crop for ${title}`}
        >
          Edit Crop
        </Button>
        {card.cropRegion && (
          <Button
            appearance="secondary"
            size="small"
            icon={<ArrowCounterclockwiseRegular />}
            onClick={() => onClearCrop(card.id)}
            aria-label={`Reset crop for ${title}`}
          >
            Reset Crop
          </Button>
        )}
        <Button
          appearance="secondary"
          size="small"
          icon={card.cardVisible ? <EyeOffRegular /> : <EyeRegular />}
          onClick={() => onSetCardVisible(card.id, !card.cardVisible)}
          aria-label={`${card.cardVisible ? 'Hide' : 'Show'} ${title}`}
        >
          {card.cardVisible ? 'Hide Card' : 'Show Card'}
        </Button>
        <Button
          appearance="subtle"
          size="small"
          icon={<DeleteRegular />}
          onClick={() => onDeletePin(card.id)}
          aria-label={`Delete ${title}`}
        >
          Delete
        </Button>
      </div>

      <div className={styles.inspectorDivider}>
        <div className={styles.cardHeader}>
          <Body1Strong>Box Size (px)</Body1Strong>
          {lockAspectRatio && (
            <Badge appearance="tint" color="subtle" size="small">
              Aspect locked
            </Badge>
          )}
        </div>
        <div className={styles.sizeInputsRow}>
          <label className={styles.sizeField}>
            <Caption1>W</Caption1>
            <Input
              type="number"
              size="small"
              min={MIN_PIN_WIDTH}
              max={MAX_PIN_WIDTH}
              value={widthDraft}
              onFocus={() => {
                editingAxisRef.current = 'w';
              }}
              onChange={(_ev, data) => handleWidthChange(data.value)}
              onBlur={handleSizeBlur}
              onKeyDown={handleSizeKeyDown}
              className={styles.sizeInput}
              aria-label="Pin width in pixels"
            />
          </label>
          <label className={styles.sizeField}>
            <Caption1>H</Caption1>
            <Input
              type="number"
              size="small"
              min={MIN_PIN_HEIGHT}
              max={MAX_PIN_HEIGHT}
              value={heightDraft}
              onFocus={() => {
                editingAxisRef.current = 'h';
              }}
              onChange={(_ev, data) => handleHeightChange(data.value)}
              onBlur={handleSizeBlur}
              onKeyDown={handleSizeKeyDown}
              className={styles.sizeInput}
              aria-label="Pin height in pixels"
            />
          </label>
        </div>
      </div>

      <div className={styles.inspectorDivider}>
        <div className={styles.cardHeader}>
          <Body1Strong>Corner Snap</Body1Strong>
          <Caption1 className={styles.helperText}>Moves only this card</Caption1>
        </div>
        <div className={styles.cornerWrap}>
          {PIP_CORNERS.map((corner) => (
            <ToggleButton
              key={corner}
              size="small"
              checked={card.activeCorner === corner}
              className={styles.cornerBtn}
              onClick={() => onSnapToCorner(card.id, corner)}
            >
              {CORNER_LABELS[corner]}
            </ToggleButton>
          ))}
        </div>
      </div>
    </Card>
  );
}
