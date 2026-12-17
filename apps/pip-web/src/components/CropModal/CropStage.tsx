import type { PointerEvent as ReactPointerEvent, RefObject } from 'react';
import type { CropBox, WindowPreview } from '@average.dev/pip-client';
import { mergeClasses } from '@fluentui/react-components';
import { RESIZE_HANDLES, type DragHandle, type ResizeHandle } from './cropMath';
import { useCropStageStyles } from './CropModal.styles';

export interface CropStageProps {
  windowTitle: string;
  preview: WindowPreview;
  draft: CropBox;
  stageRef: RefObject<HTMLDivElement | null>;
  onStartDrag: (handle: DragHandle, event: ReactPointerEvent<HTMLElement>) => void;
}

export function CropStage({ windowTitle, preview, draft, stageRef, onStartDrag }: CropStageProps) {
  const styles = useCropStageStyles();

  const handleClassMap: Record<ResizeHandle, string> = {
    nw: styles.handle_nw,
    n: styles.handle_n,
    ne: styles.handle_ne,
    e: styles.handle_e,
    se: styles.handle_se,
    s: styles.handle_s,
    sw: styles.handle_sw,
    w: styles.handle_w,
  };

  return (
    <div ref={stageRef} className={styles.stage}>
      <img
        src={preview.imageUrl}
        alt={`Preview of ${windowTitle}`}
        className={styles.previewImg}
        draggable={false}
      />

      <div
        className={styles.shade}
        style={{ left: 0, top: 0, right: 0, height: `${draft.y * 100}%` }}
      />
      <div
        className={styles.shade}
        style={{
          left: 0,
          top: `${(draft.y + draft.height) * 100}%`,
          right: 0,
          bottom: 0,
        }}
      />
      <div
        className={styles.shade}
        style={{
          left: 0,
          top: `${draft.y * 100}%`,
          width: `${draft.x * 100}%`,
          height: `${draft.height * 100}%`,
        }}
      />
      <div
        className={styles.shade}
        style={{
          left: `${(draft.x + draft.width) * 100}%`,
          top: `${draft.y * 100}%`,
          right: 0,
          height: `${draft.height * 100}%`,
        }}
      />

      <div
        className={styles.cropBox}
        data-testid="crop-selection-box"
        onPointerDown={(event) => onStartDrag('move', event)}
        style={{
          left: `${draft.x * 100}%`,
          top: `${draft.y * 100}%`,
          width: `${draft.width * 100}%`,
          height: `${draft.height * 100}%`,
        }}
      >
        <div className={styles.gridLineV} style={{ left: '33.333%' }} />
        <div className={styles.gridLineV} style={{ left: '66.666%' }} />
        <div className={styles.gridLineH} style={{ top: '33.333%' }} />
        <div className={styles.gridLineH} style={{ top: '66.666%' }} />

        {RESIZE_HANDLES.map((handle) => (
          <button
            key={handle}
            type="button"
            aria-label={`Resize ${handle}`}
            className={mergeClasses(styles.handle, handleClassMap[handle])}
            onPointerDown={(event) => onStartDrag(handle, event)}
          />
        ))}
      </div>
    </div>
  );
}
