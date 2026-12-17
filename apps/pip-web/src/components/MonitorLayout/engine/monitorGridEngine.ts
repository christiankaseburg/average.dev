import type { MonitorInfo, PinnedCard } from '@average.dev/pip-client';
import type {
  CardNode,
  MonitorGridScene,
  MonitorNode,
  Point2D,
  Rect2D,
  Size2D,
  StageRect,
  ViewportTransform,
} from './monitorGridTypes';

export const MIN_GRID_ZOOM = 0.5;
export const MAX_GRID_ZOOM = 3.0;
export const GRID_ZOOM_STEP = 0.25;
export const WORLD_GRID_STEP_PX = 160;

/**
 * Clamps zoom factor within [MIN_GRID_ZOOM, MAX_GRID_ZOOM].
 */
export function clampGridZoom(zoom: number): number {
  return Math.min(MAX_GRID_ZOOM, Math.max(MIN_GRID_ZOOM, zoom));
}

/**
 * Insets rect uniformly on all four sides without allowing negative width or height.
 */
export function insetRect(rect: Rect2D, marginPx: number): Rect2D {
  const margin = Math.max(0, marginPx);
  const maxHorizontal = Math.floor(rect.width / 2);
  const maxVertical = Math.floor(rect.height / 2);
  const insetX = Math.min(margin, maxHorizontal);
  const insetY = Math.min(margin, maxVertical);

  return {
    x: rect.x + insetX,
    y: rect.y + insetY,
    width: Math.max(1, rect.width - insetX * 2),
    height: Math.max(1, rect.height - insetY * 2),
  };
}

function buildDuplicateTags(cards: readonly PinnedCard[]): Map<string, string> {
  const counts = new Map<number, number>();
  for (const card of cards) {
    counts.set(card.targetWindow.windowId, (counts.get(card.targetWindow.windowId) ?? 0) + 1);
  }
  const seen = new Map<number, number>();
  const tags = new Map<string, string>();
  for (const card of cards) {
    const windowId = card.targetWindow.windowId;
    if ((counts.get(windowId) ?? 0) > 1) {
      const next = (seen.get(windowId) ?? 0) + 1;
      seen.set(windowId, next);
      tags.set(card.id, `#${next}`);
    }
  }
  return tags;
}

function normalizeMonitors(monitors: readonly MonitorInfo[]): MonitorInfo[] {
  if (monitors.length > 0) {
    return [...monitors];
  }
  return [
    {
      deviceName: 'Primary Display',
      bounds: { x: 0, y: 0, width: 1920, height: 1080 },
      workArea: { x: 0, y: 0, width: 1920, height: 1040 },
      isPrimary: true,
    } as MonitorInfo,
  ];
}

/**
 * Translates raw MonitorInfo[] and PinnedCard[] into a normalized 2D spatial scene.
 */
export function buildMonitorGridScene(
  monitors: readonly MonitorInfo[],
  cards: readonly PinnedCard[],
  snapMarginPx: number,
  snapEnabled: boolean,
  focusedPinId: string,
  highlightedPinId: string,
  dragOverride: { pinId: string; rect: Rect2D } | null = null,
): MonitorGridScene {
  const rawMonitors = normalizeMonitors(monitors);
  const effectiveMargin = snapEnabled ? Math.max(0, snapMarginPx) : 0;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  const monitorNodes: MonitorNode[] = rawMonitors.map((mon, idx) => {
    const bounds: Rect2D = {
      x: mon.bounds.x,
      y: mon.bounds.y,
      width: Math.max(1, mon.bounds.width),
      height: Math.max(1, mon.bounds.height),
    };
    const rawWork = mon.workArea && mon.workArea.width > 0 ? mon.workArea : bounds;
    const workArea: Rect2D = {
      x: rawWork.x,
      y: rawWork.y,
      width: Math.max(1, rawWork.width),
      height: Math.max(1, rawWork.height),
    };
    const safeArea = insetRect(workArea, effectiveMargin);

    minX = Math.min(minX, bounds.x);
    minY = Math.min(minY, bounds.y);
    maxX = Math.max(maxX, bounds.x + bounds.width);
    maxY = Math.max(maxY, bounds.y + bounds.height);

    return {
      id: `${mon.deviceName}-${idx}`,
      index: idx,
      deviceName: mon.deviceName,
      bounds,
      workArea,
      safeArea,
      isPrimary: mon.isPrimary,
    };
  });

  const dupTags = buildDuplicateTags(cards);
  const cardNodes: CardNode[] = cards.map((card) => {
    const isDragging = dragOverride?.pinId === card.id;
    const rect: Rect2D = isDragging
      ? dragOverride.rect
      : {
          x: card.cardRect.x,
          y: card.cardRect.y,
          width: Math.max(40, card.cardRect.width),
          height: Math.max(30, card.cardRect.height),
        };
    const dupTag = dupTags.get(card.id);
    const procName = card.targetWindow.processName.replace(/\.(exe|app)$/i, '');
    const baseName = procName || card.targetWindow.title;
    const shortLabel = dupTag ? `${baseName} ${dupTag}` : baseName;
    const isFocused = card.id === focusedPinId;
    const isHighlighted = isFocused || card.id === highlightedPinId || isDragging;

    return {
      id: card.id,
      windowId: card.targetWindow.windowId,
      title: card.targetWindow.title,
      shortLabel,
      rect,
      visible: card.cardVisible,
      cropped: card.cropRegion !== null,
      isFocused,
      isHighlighted,
      isDragging,
    };
  });

  return {
    worldBounds: {
      x: minX,
      y: minY,
      width: Math.max(1, maxX - minX),
      height: Math.max(1, maxY - minY),
    },
    monitors: monitorNodes,
    cards: cardNodes,
    snapMarginPx: effectiveMargin,
    snapEnabled,
  };
}

function pointInsideRect(x: number, y: number, rect: Rect2D): boolean {
  return x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height;
}

function distanceSquaredToRect(x: number, y: number, rect: Rect2D): number {
  const clampedX = Math.min(Math.max(x, rect.x), rect.x + rect.width);
  const clampedY = Math.min(Math.max(y, rect.y), rect.y + rect.height);
  const dx = x - clampedX;
  const dy = y - clampedY;
  return dx * dx + dy * dy;
}

function findTargetMonitor(cx: number, cy: number, monitors: readonly MonitorNode[]): MonitorNode {
  const direct = monitors.find((mon) => pointInsideRect(cx, cy, mon.bounds));
  if (direct) {
    return direct;
  }
  let best = monitors[0];
  let bestDist = Infinity;
  for (const mon of monitors) {
    const dist = distanceSquaredToRect(cx, cy, mon.bounds);
    if (dist < bestDist) {
      bestDist = dist;
      best = mon;
    }
  }
  return best;
}

/**
 * Clamps a proposed card rectangle strictly inside the nearest monitor's safe area (or work area).
 */
export function clampCardToMonitors(proposedRect: Rect2D, scene: MonitorGridScene): Rect2D {
  if (scene.monitors.length === 0) {
    return proposedRect;
  }

  const cx = proposedRect.x + proposedRect.width / 2;
  const cy = proposedRect.y + proposedRect.height / 2;
  const targetMonitor = findTargetMonitor(cx, cy, scene.monitors);
  const limit = scene.snapEnabled ? targetMonitor.safeArea : targetMonitor.workArea;

  const maxX = Math.max(limit.x, limit.x + limit.width - proposedRect.width);
  const maxY = Math.max(limit.y, limit.y + limit.height - proposedRect.height);

  return {
    x: Math.min(Math.max(proposedRect.x, limit.x), maxX),
    y: Math.min(Math.max(proposedRect.y, limit.y), maxY),
    width: proposedRect.width,
    height: proposedRect.height,
  };
}

function clampPanOffset(
  pan: Point2D,
  renderedW: number,
  renderedH: number,
  stageW: number,
  stageH: number,
  paddingPx: number,
): Point2D {
  const maxPanX = Math.max(stageW * 0.4, (renderedW + stageW) * 0.45, paddingPx);
  const maxPanY = Math.max(stageH * 0.4, (renderedH + stageH) * 0.45, paddingPx);
  return {
    x: Math.min(Math.max(pan.x, -maxPanX), maxPanX),
    y: Math.min(Math.max(pan.y, -maxPanY), maxPanY),
  };
}

/**
 * Computes a 2D camera transform fitting worldBounds into stageSize with zoom and bounded pan.
 */
export function computeViewportTransform(
  worldBounds: Rect2D,
  stageSize: Size2D,
  zoom: number,
  pan: Point2D,
  paddingPx = 16,
): ViewportTransform {
  const safeW = Math.max(120, stageSize.width);
  const safeH = Math.max(80, stageSize.height);
  const availW = Math.max(40, safeW - paddingPx * 2);
  const availH = Math.max(40, safeH - paddingPx * 2);
  const baseScale = Math.min(availW / worldBounds.width, availH / worldBounds.height);
  const clampedZoom = clampGridZoom(zoom);
  const scale = baseScale * clampedZoom;

  const renderedW = worldBounds.width * scale;
  const renderedH = worldBounds.height * scale;
  const clampedPan = clampPanOffset(pan, renderedW, renderedH, safeW, safeH, paddingPx);

  const originOffsetX = (safeW - renderedW) / 2 + clampedPan.x;
  const originOffsetY = (safeH - renderedH) / 2 + clampedPan.y;

  return {
    worldOriginX: worldBounds.x,
    worldOriginY: worldBounds.y,
    scale,
    zoom: clampedZoom,
    panX: clampedPan.x,
    panY: clampedPan.y,
    stageWidth: safeW,
    stageHeight: safeH,
    originOffsetX,
    originOffsetY,
  };
}

/**
 * Computes a new pan offset so zooming toward stagePoint keeps that world coordinate anchored.
 */
export function zoomAtStagePoint(
  current: ViewportTransform,
  nextZoom: number,
  stagePoint: Point2D,
  worldBounds: Rect2D,
  paddingPx = 16,
): { zoom: number; pan: Point2D } {
  const clampedNext = clampGridZoom(nextZoom);
  const worldX = current.worldOriginX + (stagePoint.x - current.originOffsetX) / current.scale;
  const worldY = current.worldOriginY + (stagePoint.y - current.originOffsetY) / current.scale;

  const nextTransform = computeViewportTransform(
    worldBounds,
    { width: current.stageWidth, height: current.stageHeight },
    clampedNext,
    { x: 0, y: 0 },
    paddingPx,
  );

  const desiredOffsetX = stagePoint.x - (worldX - nextTransform.worldOriginX) * nextTransform.scale;
  const desiredOffsetY = stagePoint.y - (worldY - nextTransform.worldOriginY) * nextTransform.scale;

  const renderedW = worldBounds.width * nextTransform.scale;
  const renderedH = worldBounds.height * nextTransform.scale;
  const baseCenterX = (current.stageWidth - renderedW) / 2;
  const baseCenterY = (current.stageHeight - renderedH) / 2;

  const clampedPan = clampPanOffset(
    { x: desiredOffsetX - baseCenterX, y: desiredOffsetY - baseCenterY },
    renderedW,
    renderedH,
    current.stageWidth,
    current.stageHeight,
    paddingPx,
  );

  return { zoom: clampedNext, pan: clampedPan };
}

/**
 * Projects a world-space rectangle into stage CSS pixels.
 */
export function worldToStageRect(rect: Rect2D, transform: ViewportTransform): StageRect {
  return {
    left: transform.originOffsetX + (rect.x - transform.worldOriginX) * transform.scale,
    top: transform.originOffsetY + (rect.y - transform.worldOriginY) * transform.scale,
    width: rect.width * transform.scale,
    height: rect.height * transform.scale,
  };
}

/**
 * Converts a stage pixel pointer delta into world-space pixel delta.
 */
export function stageDeltaToWorld(dx: number, dy: number, transform: ViewportTransform): Point2D {
  const safeScale = transform.scale > 0 ? transform.scale : 1;
  return {
    x: dx / safeScale,
    y: dy / safeScale,
  };
}
