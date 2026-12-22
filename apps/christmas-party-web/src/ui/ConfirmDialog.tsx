import { Button, Text } from '@chakra-ui/react';
import { AppDialog } from './AppDialog';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Never mind',
  tone = 'danger',
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  return (
    <AppDialog
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      role="alertdialog"
      footer={
        <>
          <Button variant="outline" colorPalette="pine" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button colorPalette={tone === 'danger' ? 'cranberry' : 'pine'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <Text fontSize="lg" color="pine.800">
        {description}
      </Text>
    </AppDialog>
  );
}
