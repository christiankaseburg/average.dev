import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import type { ControlScheme } from '@average.dev/christmas-party-shared';
import type { TouchSetting } from '../../../settings/settingsStore';
import { joystickVector } from './inputMapping';
import type { InputController } from './InputController';

const STICK_RADIUS = 56;
const DEAD_ZONE = 0.14;

/** Touch controls show when forced on, or on `auto` for coarse-pointer (touch) devices. */
export function shouldShowTouchControls(setting: TouchSetting, coarsePointer: boolean): boolean {
  if (setting === 'on') return true;
  if (setting === 'off') return false;
  return coarsePointer;
}

export function useTouchControlsVisible(setting: TouchSetting): boolean {
  const [coarse, setCoarse] = useState<boolean>(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false,
  );
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia('(pointer: coarse)');
    const onChange = (): void => setCoarse(query.matches);
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);
  return shouldShowTouchControls(setting, coarse);
}

const rootStyle: CSSProperties = {
  position: 'absolute',
  inset: 0,
  pointerEvents: 'none',
  touchAction: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
  WebkitTouchCallout: 'none',
  WebkitTapHighlightColor: 'transparent',
  zIndex: 5,
};

function capturePointer(el: HTMLElement, pointerId: number): void {
  try {
    el.setPointerCapture(pointerId);
  } catch {
    /* capture can fail for synthetic / already-released pointers */
  }
}

const bottomInset = 'calc(22px + env(safe-area-inset-bottom, 0px))';

const stickZoneStyle: CSSProperties = {
  position: 'absolute',
  left: 0,
  bottom: 0,
  width: '50%',
  height: '62%',
  pointerEvents: 'auto',
  touchAction: 'none',
};

const stickBaseStyle: CSSProperties = {
  position: 'absolute',
  width: STICK_RADIUS * 2,
  height: STICK_RADIUS * 2,
  borderRadius: '50%',
  background: 'rgba(255,255,255,0.16)',
  border: '3px solid rgba(255,255,255,0.55)',
  boxShadow: '0 4px 18px rgba(20,40,90,0.25)',
  opacity: 0.55,
  transition: 'opacity 120ms',
};

const stickThumbStyle: CSSProperties = {
  position: 'absolute',
  left: STICK_RADIUS - 28,
  top: STICK_RADIUS - 28,
  width: 56,
  height: 56,
  borderRadius: '50%',
  background: 'radial-gradient(circle at 35% 30%, #ffffff, #cfe6ff)',
  boxShadow: '0 3px 10px rgba(20,40,90,0.35)',
};

function actionButtonStyle(color: string, size: number, right: number, bottom: string): CSSProperties {
  return {
    position: 'absolute',
    right,
    bottom,
    width: size,
    height: size,
    borderRadius: '50%',
    border: '4px solid rgba(255,255,255,0.9)',
    background: color,
    color: '#fff',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    fontFamily: 'Fredoka, system-ui, sans-serif',
    fontWeight: 700,
    fontSize: 13,
    textShadow: '0 1px 2px rgba(0,0,0,0.35)',
    boxShadow: '0 6px 16px rgba(10,20,60,0.35)',
    pointerEvents: 'auto',
    touchAction: 'none',
    cursor: 'pointer',
  };
}

const pauseStyle: CSSProperties = {
  position: 'absolute',
  top: 'calc(14px + env(safe-area-inset-top, 0px))',
  right: 'calc(14px + env(safe-area-inset-right, 0px))',
  width: 48,
  height: 48,
  borderRadius: 16,
  border: '3px solid rgba(255,255,255,0.85)',
  background: 'rgba(20,40,90,0.45)',
  color: '#fff',
  fontSize: 22,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  pointerEvents: 'auto',
  touchAction: 'none',
  cursor: 'pointer',
};

export interface TouchControlsProps {
  controller: InputController;
  onPause: () => void;
  /** `sleigh` = horizontal steer stick + Gas / Drift / Item buttons. */
  scheme?: ControlScheme;
}

interface StickOrigin {
  pointerId: number;
  x: number;
  y: number;
}

/** DOM overlay: floating left joystick, right Jump / Push buttons, top-right pause. */
export function TouchControls({ controller, onPause, scheme = 'on_foot' }: TouchControlsProps) {
  const sleigh = scheme === 'sleigh';
  const downhill = scheme === 'downhill_sleigh';
  const feast = scheme === 'feast_square';
  const vehicle = sleigh || downhill;
  const zoneRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const originRef = useRef<StickOrigin | null>(null);

  const placeBase = (x: number, y: number): void => {
    const base = baseRef.current;
    if (!base) return;
    base.style.left = `${x - STICK_RADIUS}px`;
    base.style.top = `${y - STICK_RADIUS}px`;
  };

  const resetStick = (): void => {
    originRef.current = null;
    controller.setStick(0, 0);
    if (thumbRef.current) thumbRef.current.style.transform = 'translate(0px, 0px)';
    const base = baseRef.current;
    if (base) {
      base.style.opacity = '0.55';
      base.style.left = '34px';
      base.style.top = '';
    }
  };

  useEffect(() => () => controller.setStick(0, 0), [controller]);

  const onStickDown = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (originRef.current || !zoneRef.current) return;
    e.preventDefault();
    capturePointer(e.currentTarget, e.pointerId);
    const rect = zoneRef.current.getBoundingClientRect();
    const x = Math.min(Math.max(e.clientX - rect.left, STICK_RADIUS), rect.width - STICK_RADIUS);
    const y = Math.min(Math.max(e.clientY - rect.top, STICK_RADIUS), rect.height - STICK_RADIUS);
    originRef.current = { pointerId: e.pointerId, x: rect.left + x, y: rect.top + y };
    placeBase(x, y);
    if (baseRef.current) baseRef.current.style.opacity = '1';
  };

  const onStickMove = (e: ReactPointerEvent<HTMLDivElement>): void => {
    const origin = originRef.current;
    if (!origin || origin.pointerId !== e.pointerId) return;
    const dx = e.clientX - origin.x;
    const dy = e.clientY - origin.y;
    const dist = Math.hypot(dx, dy);
    const clamp = dist > STICK_RADIUS ? STICK_RADIUS / dist : 1;
    if (thumbRef.current) {
      thumbRef.current.style.transform = `translate(${dx * clamp}px, ${dy * clamp}px)`;
    }
    const v = joystickVector(dx, dy, STICK_RADIUS, DEAD_ZONE);
    controller.setStick(v.moveX, vehicle ? 0 : v.moveZ);
  };

  const onStickUp = (e: ReactPointerEvent<HTMLDivElement>): void => {
    if (originRef.current?.pointerId === e.pointerId) resetStick();
  };

  const hold = (apply: (down: boolean) => void) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      capturePointer(e.currentTarget, e.pointerId);
      apply(true);
    },
    onPointerUp: () => apply(false),
    onPointerCancel: () => apply(false),
    onLostPointerCapture: () => apply(false),
  });

  return (
    <div style={rootStyle} onContextMenu={(e) => e.preventDefault()} data-testid="touch-controls">
      <div
        ref={zoneRef}
        style={stickZoneStyle}
        onPointerDown={onStickDown}
        onPointerMove={onStickMove}
        onPointerUp={onStickUp}
        onPointerCancel={onStickUp}
        onLostPointerCapture={onStickUp}
      >
        <div ref={baseRef} style={{ ...stickBaseStyle, left: 34, bottom: 28 }}>
          <div ref={thumbRef} style={stickThumbStyle} />
        </div>
      </div>

      {downhill ? (
        <>
          <div
            style={actionButtonStyle('linear-gradient(160deg,#4fd68a,#1f8a4c)', 100, 22, bottomInset)}
            aria-label="Jump"
            role="button"
            {...hold((down) => controller.setTouchJump(down))}
          >
            <span style={{ fontSize: 32 }}>🦘</span>Jump
          </div>
          <div
            style={actionButtonStyle(
              'linear-gradient(160deg,#ffc933,#e09f1f)',
              78,
              136,
              'calc(30px + env(safe-area-inset-bottom, 0px))',
            )}
            aria-label="Tuck"
            role="button"
            {...hold((down) => controller.setTouchThrottle(down))}
          >
            <span style={{ fontSize: 26 }}>⚡</span>Tuck
          </div>
          <div
            style={actionButtonStyle(
              'linear-gradient(160deg,#ff5a6e,#c3162f)',
              84,
              34,
              'calc(136px + env(safe-area-inset-bottom, 0px))',
            )}
            aria-label="Item"
            role="button"
            {...hold((down) => controller.setTouchPush(down))}
          >
            <span style={{ fontSize: 28 }}>🎁</span>Item
          </div>
        </>
      ) : sleigh ? (
        <>
          <div
            style={actionButtonStyle('linear-gradient(160deg,#4fd68a,#1f8a4c)', 104, 22, bottomInset)}
            aria-label="Gas"
            role="button"
            {...hold((down) => controller.setTouchThrottle(down))}
          >
            <span style={{ fontSize: 34 }}>🛷</span>Go!
          </div>
          <div
            style={actionButtonStyle(
              'linear-gradient(160deg,#4fb6ec,#1f6fb8)',
              78,
              140,
              'calc(30px + env(safe-area-inset-bottom, 0px))',
            )}
            aria-label="Drift"
            role="button"
            {...hold((down) => {
              controller.setTouchJump(down);
              controller.setTouchDriftGas(down);
            })}
          >
            <span style={{ fontSize: 26 }}>💨</span>Drift
          </div>
          <div
            style={actionButtonStyle(
              'linear-gradient(160deg,#ff5a6e,#c3162f)',
              84,
              34,
              'calc(140px + env(safe-area-inset-bottom, 0px))',
            )}
            aria-label="Item"
            role="button"
            {...hold((down) => controller.setTouchPush(down))}
          >
            <span style={{ fontSize: 28 }}>🎁</span>Item
          </div>
        </>
      ) : (
        <>
          <div
            style={actionButtonStyle(
              feast ? 'linear-gradient(160deg,#ffc933,#e07a1f)' : 'linear-gradient(160deg,#ff5a6e,#c3162f)',
              92,
              22,
              bottomInset,
            )}
            aria-label={feast ? 'Dash' : 'Push'}
            role="button"
            {...hold((down) => controller.setTouchPush(down))}
          >
            <span style={{ fontSize: 30 }}>{feast ? '⚡' : '✋'}</span>
            {feast ? 'Dash' : 'Push'}
          </div>
          <div
            style={actionButtonStyle(
              'linear-gradient(160deg,#4fd68a,#1f8a4c)',
              84,
              122,
              'calc(112px + env(safe-area-inset-bottom, 0px))',
            )}
            aria-label="Jump"
            role="button"
            {...hold((down) => controller.setTouchJump(down))}
          >
            <span style={{ fontSize: 28 }}>🦘</span>Jump
          </div>
        </>
      )}

      <div
        style={pauseStyle}
        aria-label="Pause"
        role="button"
        onPointerDown={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
        onPointerUp={(e) => {
          e.preventDefault();
          onPause();
        }}
      >
        ⏸
      </div>
    </div>
  );
}
