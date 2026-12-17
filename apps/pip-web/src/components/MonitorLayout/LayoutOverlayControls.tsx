import { useCallback, useEffect, useRef } from 'react';
import type { HostOS, PipSettings, SettingsPatch } from '@average.dev/pip-client';
import {
  Badge,
  Caption1,
  Checkbox,
  Select,
  Slider,
  Switch,
  ToggleButton,
} from '@fluentui/react-components';
import { CursorRegular, LockClosedRegular, LockOpenRegular } from '@fluentui/react-icons';
import {
  HOTKEY_OPTIONS,
  OPACITY_PRESETS,
  formatHotkeyLabel,
} from '../OverlayControls/OverlayControls.constants';
import { useMonitorLayoutStyles } from './MonitorLayoutView.styles';

export interface LayoutOverlayControlsProps {
  settings: PipSettings | null;
  hostOS?: HostOS;
  supportsTitlebarExclusion?: boolean;
  onSetOpacity: (opacity: number) => void;
  onToggleClickThrough: () => void;
  onUpdateSettings: (patch: Partial<SettingsPatch>) => void;
  onPaddingGuideVisibleChange?: (visible: boolean) => void;
}

export function LayoutOverlayControls({
  settings,
  hostOS = 'windows',
  supportsTitlebarExclusion = true,
  onSetOpacity,
  onToggleClickThrough,
  onUpdateSettings,
  onPaddingGuideVisibleChange,
}: LayoutOverlayControlsProps) {
  const styles = useMonitorLayoutStyles();
  const hoveredRef = useRef(false);
  const draggingRef = useRef(false);
  const guideVisibleRef = useRef(false);
  const guideCbRef = useRef(onPaddingGuideVisibleChange);
  guideCbRef.current = onPaddingGuideVisibleChange;

  const syncGuideVisibility = useCallback(() => {
    const next = hoveredRef.current || draggingRef.current;
    if (next === guideVisibleRef.current) {
      return;
    }
    guideVisibleRef.current = next;
    guideCbRef.current?.(next);
  }, []);

  useEffect(() => {
    const handlePointerEnd = () => {
      if (!draggingRef.current) {
        return;
      }
      draggingRef.current = false;
      syncGuideVisibility();
    };
    window.addEventListener('pointerup', handlePointerEnd);
    window.addEventListener('pointercancel', handlePointerEnd);
    return () => {
      window.removeEventListener('pointerup', handlePointerEnd);
      window.removeEventListener('pointercancel', handlePointerEnd);
      hoveredRef.current = false;
      draggingRef.current = false;
      if (guideVisibleRef.current) {
        guideVisibleRef.current = false;
        guideCbRef.current?.(false);
      }
    };
  }, [syncGuideVisibility]);

  if (!settings) {
    return null;
  }

  const opacityPct = Math.round(settings.opacity * 100);

  return (
    <div className={styles.overlayControlsFooter} aria-label="Overlay Layout Controls">
      <div className={styles.controlGroup}>
        <div className={styles.controlGroupHeader}>
          <Caption1 className={styles.controlGroupLabel}>Card Opacity</Caption1>
          <Badge appearance="tint" color="brand" size="small" className={styles.monoBadge}>
            {opacityPct}%
          </Badge>
        </div>
        <Slider
          size="small"
          min={15}
          max={100}
          step={1}
          value={opacityPct}
          onChange={(_ev, data) => onSetOpacity(data.value / 100)}
          aria-label="Card Opacity"
        />
        <div className={styles.presetsRow}>
          {OPACITY_PRESETS.map((preset) => {
            const pct = Math.round(preset * 100);
            const active = Math.abs(settings.opacity - preset) < 0.03;
            return (
              <ToggleButton
                key={pct}
                size="small"
                checked={active}
                className={styles.presetBtn}
                onClick={() => onSetOpacity(preset)}
              >
                {pct}%
              </ToggleButton>
            );
          })}
        </div>
      </div>

      <div className={styles.controlGroup}>
        <div className={styles.controlGroupHeader}>
          <Caption1 className={styles.controlGroupLabel}>Snap & Edge Padding</Caption1>
          <Switch
            label="Magnetic drag snap"
            labelPosition="before"
            checked={settings.snapEnabled}
            onChange={(_ev, data) => onUpdateSettings({ snapEnabled: data.checked })}
          />
        </div>
        <div
          className={styles.paddingSliderRow}
          onPointerEnter={() => {
            hoveredRef.current = true;
            syncGuideVisibility();
          }}
          onPointerLeave={() => {
            hoveredRef.current = false;
            syncGuideVisibility();
          }}
          onPointerDown={() => {
            draggingRef.current = true;
            syncGuideVisibility();
          }}
        >
          <Caption1 className={styles.paddingValueLabel}>
            Padding ({settings.snapMarginPx}px)
          </Caption1>
          <Slider
            size="small"
            min={0}
            max={64}
            step={2}
            value={settings.snapMarginPx}
            onChange={(_ev, data) => onUpdateSettings({ snapMarginPx: data.value })}
            aria-label="Corner edge padding"
          />
        </div>
      </div>

      <div className={styles.controlGroup}>
        <div className={styles.controlGroupHeader}>
          <div className={styles.inlineLabel}>
            {settings.clickThrough ? (
              <LockClosedRegular fontSize={14} />
            ) : (
              <LockOpenRegular fontSize={14} />
            )}
            <Caption1 className={styles.controlGroupLabel}>Click-Through</Caption1>
          </div>
          <Switch
            checked={settings.clickThrough}
            onChange={onToggleClickThrough}
            aria-label="Toggle click-through mode"
          />
        </div>
        <div className={styles.hotkeyRow}>
          <label htmlFor="hotkey-select" className={styles.inlineLabel}>
            <CursorRegular fontSize={14} />
            <Caption1>Hotkey</Caption1>
          </label>
          <Select
            id="hotkey-select"
            size="small"
            value={settings.clickThroughHotkey}
            onChange={(_ev, data) => onUpdateSettings({ clickThroughHotkey: data.value })}
          >
            {HOTKEY_OPTIONS.map((chord) => (
              <option key={chord} value={chord}>
                {formatHotkeyLabel(chord, hostOS)}
              </option>
            ))}
          </Select>
        </div>
        <div className={styles.checkRow}>
          <Checkbox
            label="Lock Aspect Ratio"
            checked={settings.lockAspectRatio}
            onChange={(_ev, data) =>
              onUpdateSettings({ lockAspectRatio: Boolean(data.checked) })
            }
          />
          {supportsTitlebarExclusion && (
            <Checkbox
              label="Trim Window Titlebar"
              checked={settings.excludeTitlebar}
              onChange={(_ev, data) =>
                onUpdateSettings({ excludeTitlebar: Boolean(data.checked) })
              }
            />
          )}
        </div>
      </div>
    </div>
  );
}
