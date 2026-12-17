import type { PointerEvent as ReactPointerEvent, WheelEvent as ReactWheelEvent } from 'react';
import { Tooltip, mergeClasses } from '@fluentui/react-components';
import {
  WORLD_GRID_STEP_PX,
  worldToStageRect,
} from './engine/monitorGridEngine';
import type {
  CardNode,
  MonitorGridScene,
  MonitorNode,
  ViewportTransform,
} from './engine/monitorGridTypes';
import { useMonitorLayoutStyles } from './MonitorLayoutView.styles';

export interface MonitorGridCanvasProps {
  scene: MonitorGridScene;
  transform: ViewportTransform;
  isPanning: boolean;
  onStagePointerDown: (ev: ReactPointerEvent<HTMLDivElement>) => void;
  onStageWheel: (ev: ReactWheelEvent<HTMLDivElement>) => void;
  onCardPointerDown: (ev: ReactPointerEvent<HTMLDivElement>, card: CardNode) => void;
  onCardHover: (pinId: string) => void;
  onCardToggleFocus: (card: CardNode) => void;
}

function formatMonitorLabel(mon: MonitorNode): string {
  const dims = `${mon.bounds.width}×${mon.bounds.height}`;
  return mon.isPrimary ? `${dims} · Primary` : dims;
}

export function MonitorGridCanvas({
  scene,
  transform,
  isPanning,
  onStagePointerDown,
  onStageWheel,
  onCardPointerDown,
  onCardHover,
  onCardToggleFocus,
}: MonitorGridCanvasProps) {
  const styles = useMonitorLayoutStyles();
  const gridStepStage = Math.max(8, WORLD_GRID_STEP_PX * transform.scale);
  const gridPatternOffsetX =
    transform.originOffsetX - transform.worldOriginX * transform.scale;
  const gridPatternOffsetY =
    transform.originOffsetY - transform.worldOriginY * transform.scale;

  return (
    <div
      className={mergeClasses(styles.stage, isPanning && styles.stagePanning)}
      data-testid="monitor-layout-stage"
      onPointerDown={onStagePointerDown}
      onWheel={onStageWheel}
    >
      <svg
        className={styles.svgLayer}
        width={transform.stageWidth}
        height={transform.stageHeight}
        aria-hidden="true"
      >
        <defs>
          <pattern
            id="pip-world-grid"
            width={gridStepStage}
            height={gridStepStage}
            x={gridPatternOffsetX}
            y={gridPatternOffsetY}
            patternUnits="userSpaceOnUse"
          >
            <path
              d={`M ${gridStepStage} 0 L 0 0 0 ${gridStepStage}`}
              fill="none"
              stroke="rgba(255, 255, 255, 0.055)"
              strokeWidth="1"
            />
          </pattern>
        </defs>

        <rect width="100%" height="100%" fill="url(#pip-world-grid)" />

        {scene.monitors.map((mon) => {
          const outer = worldToStageRect(mon.bounds, transform);
          const safe = worldToStageRect(mon.safeArea, transform);
          return (
            <g key={mon.id} data-testid="monitor-grid-item">
              <rect
                x={outer.left}
                y={outer.top}
                width={outer.width}
                height={outer.height}
                rx={8}
                fill="#20242e"
                stroke="rgba(255, 255, 255, 0.18)"
                strokeWidth={1}
              />

              {scene.snapMarginPx > 0 && (
                <rect
                  data-testid="monitor-padding-guide"
                  x={safe.left}
                  y={safe.top}
                  width={safe.width}
                  height={safe.height}
                  rx={4}
                  fill="none"
                  stroke="rgba(56, 189, 248, 0.72)"
                  strokeWidth={1.25}
                  strokeDasharray="5 3"
                />
              )}

              <text
                x={outer.left + outer.width / 2}
                y={outer.top + outer.height / 2}
                textAnchor="middle"
                dominantBaseline="central"
                fill="rgba(255, 255, 255, 0.16)"
                fontSize={Math.max(16, Math.min(34, outer.height * 0.28))}
                fontWeight={700}
              >
                {mon.index + 1}
              </text>

              <text
                x={outer.left + 8}
                y={outer.top + outer.height - 7}
                fill="rgba(255, 255, 255, 0.7)"
                fontSize="10"
                fontFamily="monospace"
              >
                {formatMonitorLabel(mon)}
              </text>
            </g>
          );
        })}
      </svg>

      {scene.cards.map((card) => {
        const box = worldToStageRect(card.rect, transform);
        const widthPx = Math.max(18, box.width);
        const heightPx = Math.max(14, box.height);
        const tooltipText = `${card.title} (${Math.round(card.rect.x)}, ${Math.round(card.rect.y)} · ${Math.round(card.rect.width)}×${Math.round(card.rect.height)})`;

        return (
          <Tooltip key={card.id} content={tooltipText} relationship="label">
            <div
              role="button"
              tabIndex={0}
              aria-label={`Monitor card ${card.title}`}
              data-testid={`monitor-card-${card.id}`}
              data-highlighted={card.isHighlighted ? 'true' : 'false'}
              className={mergeClasses(
                styles.cardBox,
                card.isHighlighted && styles.cardBoxHighlighted,
                card.isDragging && styles.cardBoxDragging,
                !card.visible && styles.cardBoxHidden,
              )}
              style={{
                left: `${box.left}px`,
                top: `${box.top}px`,
                width: `${widthPx}px`,
                height: `${heightPx}px`,
              }}
              onPointerDown={(ev) => onCardPointerDown(ev, card)}
              onPointerEnter={() => onCardHover(card.id)}
              onPointerLeave={() => onCardHover('')}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter' || ev.key === ' ') {
                  ev.preventDefault();
                  onCardToggleFocus(card);
                }
              }}
            >
              <span className={styles.cardBoxLabel}>{card.shortLabel}</span>
            </div>
          </Tooltip>
        );
      })}
    </div>
  );
}
