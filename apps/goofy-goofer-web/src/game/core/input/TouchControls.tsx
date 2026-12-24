import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent } from 'react';
import type { ControlScheme } from '@average.dev/goofy-goofer-shared';
import type { TouchSetting } from '../../../settings/settingsStore';
import { GameIcon } from '../../../ui/GameIcon';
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

const GREEN_BUTTON = 'linear-gradient(160deg, #35a864, #1f6f43)';
const RED_BUTTON = 'linear-gradient(160deg, #f2556d, #b81b31)';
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
  background: 'rgba(255,255,255,0.18)',
  border: '3px solid rgba(255,255,255,0.65)',
  boxShadow: '0 4px 18px rgba(20,40,90,0.22)',
  opacity: 0.6,
  transition: 'opacity 120ms',
};

const stickThumbStyle: CSSProperties = {
  position: 'absolute',
  left: STICK_RADIUS - 28,
  top: STICK_RADIUS - 28,
  width: 56,
  height: 56,
  borderRadius: '50%',
  background: 'radial-gradient(circle at 35% 30%, #ffffff, #dceef8)',
  boxShadow: '0 3px 10px rgba(20,40,90,0.3)',
};

function actionButtonStyle(
  color: string,
  size: number,
  right: number,
  bottom: string,
  pressed = false,
): CSSProperties {
  return {
    position: 'absolute',
    right,
    bottom,
    width: size,
    height: size,
    borderRadius: '50%',
    border: '4px solid rgba(255,255,255,0.92)',
    background: color,
    color: '#fff',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontFamily: 'Fredoka, system-ui, sans-serif',
    fontWeight: 700,
    fontSize: size >= 92 ? 20 : 16,
    letterSpacing: '0.02em',
    textShadow: '0 2px 3px rgba(0,0,0,0.28)',
    boxShadow: pressed
      ? '0 0 0 4px rgba(255,255,255,0.65), 0 3px 10px rgba(10,20,60,0.38)'
      : '0 6px 16px rgba(10,20,60,0.32)',
    transform: pressed ? 'scale(0.92)' : 'scale(1)',
    transition: 'transform 80ms ease, box-shadow 80ms ease',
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
  border: '3px solid rgba(255,255,255,0.88)',
  background: 'rgba(20,40,90,0.48)',
  color: '#fff',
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

/** DOM overlay: floating left joystick, clean red/green text action buttons, top-right pause. */
export function TouchControls({ controller, onPause, scheme = 'on_foot' }: TouchControlsProps) {
  const sleigh = scheme === 'sleigh';
  const downhill = scheme === 'downhill_sleigh';
  const feast = scheme === 'feast_square';
  const vehicle = sleigh || downhill;
  const zoneRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);
  const originRef = useRef<StickOrigin | null>(null);
  const [pressed, setPressed] = useState<Readonly<Record<string, boolean>>>({});

  const setBtnPressed = (id: string, down: boolean): void => {
    setPressed((prev) => (prev[id] === down ? prev : { ...prev, [id]: down }));
  };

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
      base.style.opacity = '0.6';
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

  const hold = (id: string, apply: (down: boolean) => void) => ({
    'data-pressed': pressed[id] ? 'true' : 'false',
    onPointerDown: (e: ReactPointerEvent<HTMLDivElement>) => {
      e.preventDefault();
      e.stopPropagation();
      capturePointer(e.currentTarget, e.pointerId);
      setBtnPressed(id, true);
      apply(true);
    },
    onPointerUp: () => {
      setBtnPressed(id, false);
      apply(false);
    },
    onPointerCancel: () => {
      setBtnPressed(id, false);
      apply(false);
    },
    onLostPointerCapture: () => {
      setBtnPressed(id, false);
      apply(false);
    },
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
            style={actionButtonStyle(GREEN_BUTTON, 96, 22, bottomInset, pressed.jump)}
            aria-label="Jump"
            data-button-color="green"
            role="button"
            {...hold('jump', (down) => controller.setTouchJump(down))}
          >
            Jump
          </div>
          <div
            style={actionButtonStyle(
              GREEN_BUTTON,
              82,
              126,
              'calc(26px + env(safe-area-inset-bottom, 0px))',
              pressed.tuck,
            )}
            aria-label="Tuck"
            data-button-color="green"
            role="button"
            {...hold('tuck', (down) => controller.setTouchThrottle(down))}
          >
            Tuck
          </div>
          <div
            style={actionButtonStyle(
              RED_BUTTON,
              82,
              32,
              'calc(134px + env(safe-area-inset-bottom, 0px))',
              pressed.item,
            )}
            aria-label="Item"
            data-button-color="red"
            role="button"
            {...hold('item', (down) => controller.setTouchPush(down))}
          >
            Item
          </div>
        </>
      ) : sleigh ? (
        <>
          <div
            style={actionButtonStyle(GREEN_BUTTON, 96, 22, bottomInset, pressed.drift)}
            aria-label="Drift"
            data-button-color="green"
            role="button"
            {...hold('drift', (down) => controller.setTouchJump(down))}
          >
            Drift
          </div>
          <div
            style={actionButtonStyle(
              RED_BUTTON,
              86,
              124,
              'calc(112px + env(safe-area-inset-bottom, 0px))',
              pressed.item,
            )}
            aria-label="Item"
            data-button-color="red"
            role="button"
            {...hold('item', (down) => controller.setTouchPush(down))}
          >
            Item
          </div>
        </>
      ) : (
        <>
          <div
            style={actionButtonStyle(RED_BUTTON, 92, 22, bottomInset, pressed.action)}
            aria-label={feast ? 'Dash' : 'Push'}
            data-button-color="red"
            role="button"
            {...hold('action', (down) => controller.setTouchPush(down))}
          >
            {feast ? 'Dash' : 'Push'}
          </div>
          <div
            style={actionButtonStyle(
              GREEN_BUTTON,
              86,
              124,
              'calc(112px + env(safe-area-inset-bottom, 0px))',
              pressed.jump,
            )}
            aria-label="Jump"
            data-button-color="green"
            role="button"
            {...hold('jump', (down) => controller.setTouchJump(down))}
          >
            Jump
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
        <GameIcon name="pause" size={22} color="#ffffff" />
      </div>
    </div>
  );
}
