import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { CropRegion, WindowPreview } from '@average.dev/pip-client';
import { CropModal } from './CropModal';

const SAMPLE_PREVIEW = new WindowPreview({
  windowId: 300,
  imageUrl: 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg"></svg>',
  width: 1440,
  height: 900,
});

describe('CropModal', () => {
  it('renders preview grid and triggers refresh, reset, apply, and close callbacks', () => {
    const onRefreshPreview = vi.fn();
    const onApplyCrop = vi.fn();
    const onResetCrop = vi.fn();
    const onClose = vi.fn();

    render(
      <FluentProvider theme={webDarkTheme}>
        <CropModal
          isOpen={true}
          windowTitle="YouTube - Mozilla Firefox"
          preview={SAMPLE_PREVIEW}
          initialCrop={new CropRegion({ x: 0.1, y: 0.1, width: 0.6, height: 0.5 })}
          isCapturing={false}
          onRefreshPreview={onRefreshPreview}
          onApplyCrop={onApplyCrop}
          onResetCrop={onResetCrop}
          onClose={onClose}
        />
      </FluentProvider>,
    );

    expect(screen.getByText('Edit Screen Crop')).toBeTruthy();
    expect(screen.getByTestId('crop-selection-box')).toBeTruthy();

    fireEvent.click(screen.getByLabelText('Refresh frame'));
    expect(onRefreshPreview).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Apply Crop'));
    expect(onApplyCrop).toHaveBeenCalledWith({ x: 0.1, y: 0.1, width: 0.6, height: 0.5 });

    fireEvent.click(screen.getByText('Reset Crop'));
    expect(onResetCrop).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByText('Cancel'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
