import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type WheelEvent as ReactWheelEvent,
} from 'react';
import type { HostOS, MonitorInfo, PinnedCard, PipSettings, SettingsPatch } from '@average.dev/pip-client';
import { Button, Caption1, Card, Tooltip } from '@fluentui/react-components';
import { DesktopRegular, ZoomInRegular, ZoomOutRegular } from '@fluentui/react-icons';
import { LayoutOverlayControls } from './LayoutOverlayControls';
import { MonitorGridCanvas } from './MonitorGridCanvas';
import {
  GRID_ZOOM_STEP,
  MAX_GRID_ZOOM,
  MIN_GRID_ZOOM,
  buildMonitorGridScene,
  clampCardToMonitors,
  clampGridZoom,
  computeViewportTransform,
  stageDeltaToWorld,
  zoomAtStagePoint,
} from './engine/monitorGridEngine';
import type { CardNode, Point2D, Rect2D } from './engine/monitorGridTypes';
import { useMonitorLayoutStyles } from './MonitorLayoutView.styles';

export interface MonitorLayoutViewProps {
  monitors: MonitorInfo[];
  pinnedCards: PinnedCard[];
  settings: PipSettings | null;
  hostOS?: HostOS;
  supportsTitlebarExclusion?: boolean;
  snapMarginPx: number;
  snapEnabled: boolean;
  focusedPinId: string;
  highlightedPinId: string;
  onFocusPin: (pinId: string) => void;
  onHighlightPin: (pinId: string) => void;
  onMovePin: (pinId: string, x: number, y: number, snap?: boolean) => Promise<void> | void;
  onSetOpacity: (opacity: number) => void;
  onToggleClickThrough: () => void;
  onUpdateSettings: (patch: Partial<SettingsPatch>) => void;
  onPaddingGuideVisibleChange?: (visible: boolean) => void;
}

interface CardDragState {
  pinId: string;
  startClientX: number;
  startClientY: number;
  originRect: Rect2D;
  draftRect: Rect2D;
  moved: boolean;
}

interface PanDragState {
  startClientX: number;
  startClientY: number;
  originPan: Point2D;
}

export function MonitorLayoutView({
  monitors,
  pinnedCards,
  settings,
  hostOS,
  supportsTitlebarExclusion,
  snapMarginPx,
  snapEnabled,
  focusedPinId,
  highlightedPinId,
  onFocusPin,
  onHighlightPin,
  onMovePin,
  onSetOpacity,
  onToggleClickThrough,
  onUpdateSettings,
  onPaddingGuideVisibleChange,
}: MonitorLayoutViewProps) {
  const styles = useMonitorLayoutStyles();
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const [stageSize, setStageSize] = useState({ width: 680, height: 176 });
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState<Point2D>({ x: 0, y: 0 });
  const [cardDrag, setCardDrag] = useState<CardDragState | null>(null);
  const [panDrag, setPanDrag] = useState<PanDragState | null>(null);

  const cardDragRef = useRef<CardDragState | null>(null);
  cardDragRef.current = cardDrag;

  const panDragRef = useRef<PanDragState | null>(null);
  panDragRef.current = panDrag;

  const liveInFlightRef = useRef(false);
  const pendingLiveRef = useRef<{ pinId: string; x: number; y: number } | null>(null);
  const dragEpochRef = useRef(0);

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) {
      return;
    }
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageSize({ width: rect.width, height: rect.height });
      }
    };
    updateSize();

    if (typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(updateSize);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const scene = useMemo(
    () =>
      buildMonitorGridScene(
        monitors,
        pinnedCards,
        snapMarginPx,
        snapEnabled,
        focusedPinId,
        highlightedPinId,
        cardDrag ? { pinId: cardDrag.pinId, rect: cardDrag.draftRect } : null,
      ),
    [
      monitors,
      pinnedCards,
      snapMarginPx,
      snapEnabled,
      focusedPinId,
      highlightedPinId,
      cardDrag,
    ],
  );

  const transform = useMemo(
    () => computeViewportTransform(scene.worldBounds, stageSize, zoom, pan, 14),
    [pan, scene.worldBounds, stageSize, zoom],
  );

  const flushLiveMove = useCallback(
    (pinId: string, x: number, y: number) => {
      if (liveInFlightRef.current) {
        pendingLiveRef.current = { pinId, x, y };
        return;
      }
      const epoch = dragEpochRef.current;
      liveInFlightRef.current = true;
      Promise.resolve(onMovePin(pinId, x, y, false)).finally(() => {
        liveInFlightRef.current = false;
        const pending = pendingLiveRef.current;
        pendingLiveRef.current = null;
        if (pending && epoch === dragEpochRef.current && cardDragRef.current) {
          flushLiveMove(pending.pinId, pending.x, pending.y);
        }
      });
    },
    [onMovePin],
  );

  const isCardDragging = cardDrag !== null;

  useEffect(() => {
    if (!isCardDragging) {
      return;
    }

    const handleMove = (ev: PointerEvent) => {
      const current = cardDragRef.current;
      if (!current) {
        return;
      }
      const rawDx = ev.clientX - current.startClientX;
      const rawDy = ev.clientY - current.startClientY;
      const moved = current.moved || Math.hypot(rawDx, rawDy) > 3;
      const worldDelta = stageDeltaToWorld(rawDx, rawDy, transform);
      const proposed: Rect2D = {
        ...current.originRect,
        x: current.originRect.x + worldDelta.x,
        y: current.originRect.y + worldDelta.y,
      };
      const clamped = clampCardToMonitors(proposed, scene);
      const next: CardDragState = {
        ...current,
        draftRect: clamped,
        moved,
      };
      cardDragRef.current = next;
      setCardDrag(next);

      if (moved) {
        flushLiveMove(current.pinId, Math.round(clamped.x), Math.round(clamped.y));
      }
    };

    const finishDrag = () => {
      const current = cardDragRef.current;
      dragEpochRef.current += 1;
      pendingLiveRef.current = null;
      cardDragRef.current = null;
      setCardDrag(null);
      onHighlightPin('');
      if (!current) {
        return;
      }
      if (current.moved) {
        void onMovePin(
          current.pinId,
          Math.round(current.draftRect.x),
          Math.round(current.draftRect.y),
          true,
        );
        return;
      }
      onFocusPin(focusedPinId === current.pinId ? '' : current.pinId);
    };

    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);
    };
  }, [
    isCardDragging,
    flushLiveMove,
    focusedPinId,
    onFocusPin,
    onHighlightPin,
    onMovePin,
    scene,
    transform,
  ]);

  const isPanDragging = panDrag !== null;

  useEffect(() => {
    if (!isPanDragging) {
      return;
    }

    const handlePanMove = (ev: PointerEvent) => {
      const current = panDragRef.current;
      if (!current) {
        return;
      }
      setPan({
        x: current.originPan.x + (ev.clientX - current.startClientX),
        y: current.originPan.y + (ev.clientY - current.startClientY),
      });
    };

    const finishPan = () => {
      panDragRef.current = null;
      setPanDrag(null);
    };

    window.addEventListener('pointermove', handlePanMove);
    window.addEventListener('pointerup', finishPan);
    window.addEventListener('pointercancel', finishPan);
    return () => {
      window.removeEventListener('pointermove', handlePanMove);
      window.removeEventListener('pointerup', finishPan);
      window.removeEventListener('pointercancel', finishPan);
    };
  }, [isPanDragging]);

  const handleCardPointerDown = (ev: ReactPointerEvent<HTMLDivElement>, card: CardNode) => {
    if (ev.button !== 0) {
      return;
    }
    ev.stopPropagation();
    ev.preventDefault();
    dragEpochRef.current += 1;
    onHighlightPin(card.id);
    const next: CardDragState = {
      pinId: card.id,
      startClientX: ev.clientX,
      startClientY: ev.clientY,
      originRect: card.rect,
      draftRect: card.rect,
      moved: false,
    };
    cardDragRef.current = next;
    setCardDrag(next);
  };

  const handleStagePointerDown = (ev: ReactPointerEvent<HTMLDivElement>) => {
    if (ev.button !== 0 && ev.button !== 1) {
      return;
    }
    if (ev.button === 1) {
      ev.preventDefault();
    }
    const nextPan: PanDragState = {
      startClientX: ev.clientX,
      startClientY: ev.clientY,
      originPan: { x: transform.panX, y: transform.panY },
    };
    panDragRef.current = nextPan;
    setPanDrag(nextPan);
  };

  const handleStageWheel = (ev: ReactWheelEvent<HTMLDivElement>) => {
    if (ev.deltaY === 0) {
      return;
    }
    ev.preventDefault();
    const rect = stageContainerRef.current?.getBoundingClientRect();
    const stagePoint: Point2D = rect
      ? { x: ev.clientX - rect.left, y: ev.clientY - rect.top }
      : { x: transform.stageWidth / 2, y: transform.stageHeight / 2 };

    const delta = ev.deltaY < 0 ? GRID_ZOOM_STEP : -GRID_ZOOM_STEP;
    const next = zoomAtStagePoint(transform, zoom + delta, stagePoint, scene.worldBounds, 14);
    setZoom(next.zoom);
    setPan(next.pan);
  };

  const handleZoomButton = (delta: number) => {
    const centerPoint: Point2D = { x: transform.stageWidth / 2, y: transform.stageHeight / 2 };
    const next = zoomAtStagePoint(transform, zoom + delta, centerPoint, scene.worldBounds, 14);
    setZoom(next.zoom);
    setPan(next.pan);
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const zoomPct = Math.round(clampGridZoom(zoom) * 100);

  return (
    <Card className={styles.panel} aria-label="Layout">
      <div className={styles.header}>
        <div className={styles.titleGroup}>
          <DesktopRegular fontSize={15} />
          <Caption1 className={styles.kicker}>Layout</Caption1>
          <Caption1 className={styles.helperText}>
            Scroll to zoom · Drag canvas to pan · Drag boxes to move overlays live
          </Caption1>
        </div>

        <div className={styles.headerControls}>
          <Tooltip content="Zoom out" relationship="label">
            <Button
              appearance="subtle"
              size="small"
              icon={<ZoomOutRegular />}
              onClick={() => handleZoomButton(-GRID_ZOOM_STEP)}
              disabled={zoom <= MIN_GRID_ZOOM}
              aria-label="Zoom out layout"
            />
          </Tooltip>
          <Tooltip content="Reset zoom & pan to 100%" relationship="label">
            <Button
              appearance="subtle"
              size="small"
              className={styles.zoomLabel}
              onClick={handleResetView}
              aria-label="Reset layout zoom"
            >
              {`${zoomPct}%`}
            </Button>
          </Tooltip>
          <Tooltip content="Zoom in" relationship="label">
            <Button
              appearance="subtle"
              size="small"
              icon={<ZoomInRegular />}
              onClick={() => handleZoomButton(GRID_ZOOM_STEP)}
              disabled={zoom >= MAX_GRID_ZOOM}
              aria-label="Zoom in layout"
            />
          </Tooltip>
        </div>
      </div>

      <div ref={stageContainerRef} className={styles.stageWrapper}>
        <MonitorGridCanvas
          scene={scene}
          transform={transform}
          isPanning={isPanDragging}
          onStagePointerDown={handleStagePointerDown}
          onStageWheel={handleStageWheel}
          onCardPointerDown={handleCardPointerDown}
          onCardHover={(pinId) => {
            if (!cardDragRef.current) {
              onHighlightPin(pinId);
            }
          }}
          onCardToggleFocus={(card) => onFocusPin(card.isFocused ? '' : card.id)}
        />
      </div>

      <LayoutOverlayControls
        settings={settings}
        hostOS={hostOS}
        supportsTitlebarExclusion={supportsTitlebarExclusion}
        onSetOpacity={onSetOpacity}
        onToggleClickThrough={onToggleClickThrough}
        onUpdateSettings={onUpdateSettings}
        onPaddingGuideVisibleChange={onPaddingGuideVisibleChange}
      />
    </Card>
  );
}
