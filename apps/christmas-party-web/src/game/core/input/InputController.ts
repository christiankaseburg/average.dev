import type { PlayerInputPayload } from '@average.dev/christmas-party-shared';
import { isGameKey, KEY_BINDINGS, mapKeysToMove, quantize } from './inputMapping';

export interface InputSink {
  sendInput(input: PlayerInputPayload, force?: boolean): void;
  nextInputSeq(): number;
}

export interface InputControllerOptions {
  sink: InputSink;
  /** Fixed send rate in Hz (default 30). */
  sendHz?: number;
  /** Camera yaw used to rotate keyboard input into world space (0: cameras look along -Z). */
  getCameraYaw?: () => number;
}

const ZERO_INPUT: PlayerInputPayload = { seq: 0, moveX: 0, moveZ: 0, jump: false, push: false };

function isEditable(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== 'string') return false;
  return el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
}

/**
 * Unified keyboard + mouse + touch input → `PlayerInputPayload`.
 *
 * - A fixed-interval loop sends at `sendHz`; changes are also flushed immediately.
 * - Jump/push are LATCHED: a tap shorter than one send interval is still delivered once.
 * - Identical idle frames are not re-sent (and do not consume a sequence number), so
 *   `current.seq` is always the seq of the last frame the server may have seen: the local
 *   predictor tags its steps with it.
 * - When disabled (paused / countdown / loading) all keys are ignored and zero input is sent.
 */
export class InputController {
  private readonly sink: InputSink;
  private readonly sendIntervalMs: number;
  private readonly getCameraYaw: () => number;

  private readonly keys = new Set<string>();
  private enabled = false;
  private independentAxes = false;
  private stickX = 0;
  private stickZ = 0;
  private touchJump = false;
  private touchPush = false;
  private touchThrottle = false;
  private touchDriftGas = false;
  private mouseHeld = false;
  private jumpLatch = false;
  private pushLatch = false;
  private last: PlayerInputPayload = ZERO_INPUT;
  private timer: ReturnType<typeof setInterval> | null = null;
  private cleanup: (() => void) | null = null;

  constructor(options: InputControllerOptions) {
    this.sink = options.sink;
    this.sendIntervalMs = 1000 / (options.sendHz ?? 30);
    this.getCameraYaw = options.getCameraYaw ?? (() => 0);
  }

  /** The last frame that was actually sent (the predictor steps with exactly these values). */
  get current(): Readonly<PlayerInputPayload> {
    return this.last;
  }

  get isEnabled(): boolean {
    return this.enabled;
  }

  /** Vehicles: steering and throttle are separate axes (W + D = full gas AND full steer). */
  setIndependentAxes(value: boolean): void {
    this.independentAxes = value;
  }

  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    if (!enabled) this.releaseAll();
    else this.flush();
  }

  // ---- touch API (used by TouchControls) ----
  setStick(moveX: number, moveZ: number): void {
    if (!this.enabled) return;
    this.stickX = moveX;
    this.stickZ = moveZ;
    this.flush();
  }

  setTouchJump(down: boolean): void {
    if (!this.enabled) return;
    if (down && !this.touchJump) this.jumpLatch = true;
    this.touchJump = down;
    this.flush();
  }

  setTouchPush(down: boolean): void {
    if (!this.enabled) return;
    if (down && !this.touchPush) this.pushLatch = true;
    this.touchPush = down;
    this.flush();
  }

  /** Sleigh "Gas" button: behaves like holding Up. */
  setTouchThrottle(down: boolean): void {
    if (!this.enabled) return;
    this.touchThrottle = down;
    this.flush();
  }

  /** Sleigh Drift button: drifting still needs gas, so it also holds Go. */
  setTouchDriftGas(down: boolean): void {
    if (!this.enabled) return;
    this.touchDriftGas = down;
    this.flush();
  }

  // ---- keyboard / mouse (public for tests) ----
  keyDown(code: string, repeat = false): void {
    if (!this.enabled || !isGameKey(code)) return;
    const wasDown = this.keys.has(code);
    this.keys.add(code);
    if (wasDown || repeat) return;
    if ((KEY_BINDINGS.jump as readonly string[]).includes(code)) this.jumpLatch = true;
    if ((KEY_BINDINGS.push as readonly string[]).includes(code)) this.pushLatch = true;
    this.flush();
  }

  keyUp(code: string): void {
    if (!this.keys.delete(code)) return;
    this.flush();
  }

  mouseDown(): void {
    if (!this.enabled) return;
    this.mouseHeld = true;
    this.pushLatch = true;
    this.flush();
  }

  mouseUp(): void {
    if (!this.mouseHeld) return;
    this.mouseHeld = false;
    this.flush();
  }

  /** Releases every key/button/stick (blur, tab hidden, pause) and sends the neutral frame. */
  releaseAll(): void {
    this.keys.clear();
    this.stickX = 0;
    this.stickZ = 0;
    this.touchJump = false;
    this.touchPush = false;
    this.touchThrottle = false;
    this.touchDriftGas = false;
    this.mouseHeld = false;
    this.jumpLatch = false;
    this.pushLatch = false;
    this.flush();
  }

  /** Computes the input frame and sends it unless it is an unchanged idle frame. */
  flush(): void {
    let moveX = 0;
    let moveZ = 0;
    let jump = false;
    let push = false;
    if (this.enabled) {
      const keyMove = mapKeysToMove(this.keys, this.getCameraYaw(), !this.independentAxes);
      moveX = keyMove.moveX + this.stickX;
      moveZ = keyMove.moveZ + this.stickZ - (this.touchThrottle || this.touchDriftGas ? 1 : 0);
      if (this.independentAxes) {
        moveX = Math.max(-1, Math.min(1, moveX));
        moveZ = Math.max(-1, Math.min(1, moveZ));
      } else {
        const len = Math.hypot(moveX, moveZ);
        if (len > 1) {
          moveX /= len;
          moveZ /= len;
        }
      }
      jump = this.jumpLatch || this.touchJump || this.anyKeyDown(KEY_BINDINGS.jump);
      push = this.pushLatch || this.touchPush || this.mouseHeld || this.anyKeyDown(KEY_BINDINGS.push);
    }
    moveX = quantize(moveX);
    moveZ = quantize(moveZ);
    this.jumpLatch = false;
    this.pushLatch = false;

    const prev = this.last;
    const unchanged =
      prev.moveX === moveX && prev.moveZ === moveZ && prev.jump === jump && prev.push === push;
    const idle = moveX === 0 && moveZ === 0 && !jump && !push;
    if (unchanged && idle) return;

    const payload: PlayerInputPayload = { seq: this.sink.nextInputSeq(), moveX, moveZ, jump, push };
    this.last = payload;
    this.sink.sendInput(payload, true);
  }

  private anyKeyDown(codes: readonly string[]): boolean {
    return codes.some((code) => this.keys.has(code));
  }

  /**
   * Attaches window/element listeners and starts the fixed send loop. Returns a stop function.
   * `surface` receives mouse clicks (push); keyboard is listened to on `window`.
   */
  start(surface: HTMLElement, win: Window = window): () => void {
    this.stop();

    const onKeyDown = (e: KeyboardEvent): void => {
      if (isEditable(e.target)) return;
      if (this.enabled && isGameKey(e.code)) e.preventDefault();
      this.keyDown(e.code, e.repeat);
    };
    const onKeyUp = (e: KeyboardEvent): void => this.keyUp(e.code);
    const onPointerDown = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && e.button === 0) this.mouseDown();
    };
    const onPointerUp = (e: PointerEvent): void => {
      if (e.pointerType === 'mouse' && e.button === 0) this.mouseUp();
    };
    const onBlur = (): void => this.releaseAll();
    const onVisibility = (): void => {
      if (win.document.hidden) this.releaseAll();
    };
    const onContextMenu = (e: Event): void => e.preventDefault();

    win.addEventListener('keydown', onKeyDown);
    win.addEventListener('keyup', onKeyUp);
    win.addEventListener('blur', onBlur);
    win.addEventListener('pointerup', onPointerUp);
    win.addEventListener('pointercancel', onPointerUp);
    win.document.addEventListener('visibilitychange', onVisibility);
    surface.addEventListener('pointerdown', onPointerDown);
    surface.addEventListener('contextmenu', onContextMenu);
    this.timer = setInterval(() => this.flush(), this.sendIntervalMs);

    this.cleanup = () => {
      win.removeEventListener('keydown', onKeyDown);
      win.removeEventListener('keyup', onKeyUp);
      win.removeEventListener('blur', onBlur);
      win.removeEventListener('pointerup', onPointerUp);
      win.removeEventListener('pointercancel', onPointerUp);
      win.document.removeEventListener('visibilitychange', onVisibility);
      surface.removeEventListener('pointerdown', onPointerDown);
      surface.removeEventListener('contextmenu', onContextMenu);
    };
    return () => this.stop();
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.cleanup?.();
    this.cleanup = null;
    this.keys.clear();
    this.mouseHeld = false;
  }
}
