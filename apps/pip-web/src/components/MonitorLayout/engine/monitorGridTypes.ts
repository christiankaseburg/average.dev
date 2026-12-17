export interface Point2D {
  x: number;
  y: number;
}

export interface Size2D {
  width: number;
  height: number;
}

export interface Rect2D {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface MonitorNode {
  id: string;
  index: number;
  deviceName: string;
  bounds: Rect2D;
  workArea: Rect2D;
  safeArea: Rect2D;
  isPrimary: boolean;
}

export interface CardNode {
  id: string;
  windowId: number;
  title: string;
  shortLabel: string;
  rect: Rect2D;
  visible: boolean;
  cropped: boolean;
  isFocused: boolean;
  isHighlighted: boolean;
  isDragging: boolean;
}

export interface MonitorGridScene {
  worldBounds: Rect2D;
  monitors: MonitorNode[];
  cards: CardNode[];
  snapMarginPx: number;
  snapEnabled: boolean;
}

export interface ViewportTransform {
  worldOriginX: number;
  worldOriginY: number;
  scale: number;
  zoom: number;
  panX: number;
  panY: number;
  stageWidth: number;
  stageHeight: number;
  originOffsetX: number;
  originOffsetY: number;
}

export interface StageRect {
  left: number;
  top: number;
  width: number;
  height: number;
}
