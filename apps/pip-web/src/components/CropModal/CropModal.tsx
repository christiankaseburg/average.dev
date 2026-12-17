import type { CropBox, CropRegion, WindowPreview } from '@average.dev/pip-client';
import {
  Badge,
  Button,
  Caption1,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  Spinner,
} from '@fluentui/react-components';
import {
  ArrowClockwiseRegular,
  ArrowCounterclockwiseRegular,
  CheckmarkRegular,
  CropRegular,
  DismissRegular,
} from '@fluentui/react-icons';
import { computeCropReadout } from './cropMath';
import { useCropModalStyles } from './CropModal.styles';
import { CropStage } from './CropStage';
import { useCropDrag } from './useCropDrag';

export interface CropModalProps {
  isOpen: boolean;
  windowTitle: string;
  preview: WindowPreview | null;
  initialCrop: CropRegion | null;
  isCapturing: boolean;
  onRefreshPreview: () => void;
  onApplyCrop: (crop: CropBox) => void;
  onResetCrop: () => void;
  onClose: () => void;
}

export function CropModal({
  isOpen,
  windowTitle,
  preview,
  initialCrop,
  isCapturing,
  onRefreshPreview,
  onApplyCrop,
  onResetCrop,
  onClose,
}: CropModalProps) {
  const styles = useCropModalStyles();
  const { draft, stageRef, startDrag, resetDraft } = useCropDrag(isOpen, initialCrop);

  if (!isOpen) {
    return null;
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(_ev, data) => {
        if (!data.open) {
          onClose();
        }
      }}
    >
      <DialogSurface className={styles.surface} aria-label="Edit Picture-in-Picture Crop">
        <DialogBody className={styles.body}>
          <DialogTitle>
            <div className={styles.titleRow}>
              <div className={styles.titleLeft}>
                <CropRegular fontSize={20} className={styles.titleIcon} />
                <div className={styles.titleMeta}>
                  <span>Edit Screen Crop</span>
                  <Caption1 className={styles.subtitle} title={windowTitle}>
                    Stretch the grid over the region of {windowTitle} to keep on your
                    Picture-in-Picture overlay.
                  </Caption1>
                </div>
              </div>

              <div className={styles.headerActions}>
                <Badge appearance="tint" color="brand" className={styles.monoPill}>
                  {computeCropReadout(draft, preview)}
                </Badge>
                <Button
                  appearance="secondary"
                  size="small"
                  icon={isCapturing ? <Spinner size="extra-tiny" /> : <ArrowClockwiseRegular />}
                  onClick={onRefreshPreview}
                  disabled={isCapturing}
                  aria-label="Refresh frame"
                >
                  Refresh Frame
                </Button>
                <Button
                  appearance="subtle"
                  size="small"
                  icon={<DismissRegular />}
                  onClick={onClose}
                  aria-label="Close crop editor"
                />
              </div>
            </div>
          </DialogTitle>

          <DialogContent className={styles.content}>
            {isCapturing && !preview && (
              <div className={styles.loadingState}>
                <Spinner size="small" label="Capturing application frame..." />
              </div>
            )}

            {!isCapturing && !preview && (
              <Caption1 className={styles.loadingState}>
                Could not capture preview frame. Try refreshing the window.
              </Caption1>
            )}

            {preview && (
              <CropStage
                windowTitle={windowTitle}
                preview={preview}
                draft={draft}
                stageRef={stageRef}
                onStartDrag={startDrag}
              />
            )}
          </DialogContent>

          <DialogActions fluid className={styles.actions}>
            <Button
              appearance="secondary"
              icon={<ArrowCounterclockwiseRegular />}
              onClick={() => {
                resetDraft();
                onResetCrop();
              }}
            >
              Reset Crop
            </Button>

            <div className={styles.actionsRight}>
              <Button appearance="secondary" onClick={onClose}>
                Cancel
              </Button>
              <Button
                appearance="primary"
                icon={<CheckmarkRegular />}
                disabled={!preview}
                onClick={() => onApplyCrop(draft)}
              >
                Apply Crop
              </Button>
            </div>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
