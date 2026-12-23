import { describe, expect, it, vi } from 'vitest';
import type { PlayerInputPayload } from '@average.dev/christmas-party-shared';
import { InputController, type InputSink } from './InputController';

function setup() {
  const sent: PlayerInputPayload[] = [];
  let seq = 0;
  const sink: InputSink = {
    nextInputSeq: () => (seq += 1),
    sendInput: (input) => {
      sent.push(input);
    },
  };
  const controller = new InputController({ sink });
  return { controller, sent };
}

describe('InputController', () => {
  it('ignores input and sends nothing while disabled', () => {
    const { controller, sent } = setup();
    controller.keyDown('KeyW');
    controller.mouseDown();
    expect(sent).toHaveLength(0);
    expect(controller.current.moveZ).toBe(0);
  });

  it('sends immediately on change with increasing seq and skips unchanged idle frames', () => {
    const { controller, sent } = setup();
    controller.setEnabled(true);
    expect(sent).toHaveLength(0);
    controller.keyDown('KeyW');
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ seq: 1, moveX: 0, moveZ: -1, jump: false, push: false });
    controller.flush();
    expect(sent).toHaveLength(2);
    expect(sent[1].seq).toBe(2);
    controller.keyUp('KeyW');
    expect(sent[2]).toMatchObject({ seq: 3, moveZ: 0 });
    controller.flush();
    expect(sent).toHaveLength(3);
    expect(controller.current.seq).toBe(3);
  });

  it('latches a short jump tap and push click for exactly one frame', () => {
    const { controller, sent } = setup();
    controller.setEnabled(true);
    controller.keyDown('Space');
    controller.keyUp('Space');
    expect(sent.map((s) => s.jump)).toEqual([true, false]);
    controller.mouseDown();
    controller.mouseUp();
    expect(sent.slice(2).map((s) => s.push)).toEqual([true, false]);
  });

  it('maps shift and J to push and normalizes combined stick + keys', () => {
    const { controller, sent } = setup();
    controller.setEnabled(true);
    controller.keyDown('KeyJ');
    expect(sent[0].push).toBe(true);
    controller.setStick(1, 1);
    const last = sent[sent.length - 1];
    expect(Math.hypot(last.moveX, last.moveZ)).toBeLessThanOrEqual(1.01);
  });

  it('releases everything and sends a neutral frame when disabled or blurred', () => {
    const { controller, sent } = setup();
    controller.setEnabled(true);
    controller.keyDown('KeyD');
    controller.setEnabled(false);
    expect(sent[sent.length - 1]).toMatchObject({ moveX: 0, moveZ: 0, jump: false, push: false });
    controller.setEnabled(true);
    controller.keyDown('KeyA');
    controller.releaseAll();
    expect(controller.current.moveX).toBe(0);
  });

  it('start() wires blur to releaseAll and runs the fixed send loop', () => {
    vi.useFakeTimers();
    const { controller, sent } = setup();
    const surface = document.createElement('div');
    const stop = controller.start(surface, window);
    controller.setEnabled(true);
    window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyW' }));
    expect(controller.current.moveZ).toBe(-1);
    vi.advanceTimersByTime(100);
    expect(sent.length).toBeGreaterThanOrEqual(4);
    window.dispatchEvent(new Event('blur'));
    expect(controller.current.moveZ).toBe(0);
    stop();
    vi.useRealTimers();
  });
});

describe('InputController independent axes (vehicles)', () => {
  it('keeps full gas and full steer together instead of normalizing the diagonal', () => {
    const sent: PlayerInputPayload[] = [];
    let seq = 0;
    const controller = new InputController({
      sink: { nextInputSeq: () => (seq += 1), sendInput: (i) => void sent.push(i) },
    });
    controller.setIndependentAxes(true);
    controller.setEnabled(true);
    controller.keyDown('KeyW');
    controller.keyDown('KeyD');
    const last = sent[sent.length - 1];
    expect(last.moveX).toBe(1);
    expect(last.moveZ).toBe(-1);
  });

  it('still normalizes diagonals on foot', () => {
    const sent: PlayerInputPayload[] = [];
    let seq = 0;
    const controller = new InputController({
      sink: { nextInputSeq: () => (seq += 1), sendInput: (i) => void sent.push(i) },
    });
    controller.setEnabled(true);
    controller.keyDown('KeyW');
    controller.keyDown('KeyD');
    expect(Math.hypot(sent[sent.length - 1].moveX, sent[sent.length - 1].moveZ)).toBeCloseTo(1, 1);
  });
});
