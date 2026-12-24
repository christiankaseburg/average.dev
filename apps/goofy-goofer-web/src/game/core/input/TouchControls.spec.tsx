import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { PlayerInputPayload } from '@average.dev/goofy-goofer-shared';
import { InputController } from './InputController';
import { TouchControls } from './TouchControls';

function setup() {
  const sent: PlayerInputPayload[] = [];
  let seq = 0;
  const controller = new InputController({
    sink: { nextInputSeq: () => (seq += 1), sendInput: (i) => void sent.push(i) },
  });
  controller.setEnabled(true);
  const onPause = vi.fn();
  render(<TouchControls controller={controller} onPause={onPause} />);
  return { controller, sent, onPause };
}

describe('TouchControls sleigh scheme', () => {
  it('omits the Gas button and drives Drift (green) and Item (red) independently', () => {
    const sent: PlayerInputPayload[] = [];
    let seq = 0;
    const controller = new InputController({
      sink: { nextInputSeq: () => (seq += 1), sendInput: (i) => void sent.push(i) },
    });
    controller.setEnabled(true);
    render(<TouchControls controller={controller} onPause={vi.fn()} scheme="sleigh" />);
    expect(screen.queryByLabelText('Gas')).toBeNull();
    const drift = screen.getByLabelText('Drift');
    const item = screen.getByLabelText('Item');
    expect(drift.getAttribute('data-button-color')).toBe('green');
    expect(item.getAttribute('data-button-color')).toBe('red');

    fireEvent.pointerDown(drift, { pointerId: 3 });
    const down = sent[sent.length - 1];
    expect(down.jump).toBe(true);
    expect(down.moveZ).toBe(0);
    fireEvent.pointerUp(drift, { pointerId: 3 });
    expect(sent[sent.length - 1].jump).toBe(false);

    fireEvent.pointerDown(item, { pointerId: 4 });
    expect(sent[sent.length - 1].push).toBe(true);
    fireEvent.pointerUp(item, { pointerId: 4 });
    expect(sent[sent.length - 1].push).toBe(false);
  });
});

describe('TouchControls downhill_sleigh scheme', () => {
  it('drives Tuck throttle (moveZ = -1) with visual pressed feedback', () => {
    const sent: PlayerInputPayload[] = [];
    let seq = 0;
    const controller = new InputController({
      sink: { nextInputSeq: () => (seq += 1), sendInput: (i) => void sent.push(i) },
    });
    controller.setEnabled(true);
    render(<TouchControls controller={controller} onPause={vi.fn()} scheme="downhill_sleigh" />);
    const tuck = screen.getByLabelText('Tuck');
    expect(tuck.getAttribute('data-pressed')).toBe('false');
    fireEvent.pointerDown(tuck, { pointerId: 5 });
    expect(tuck.getAttribute('data-pressed')).toBe('true');
    expect(sent[sent.length - 1].moveZ).toBe(-1);
    fireEvent.pointerUp(tuck, { pointerId: 5 });
    expect(tuck.getAttribute('data-pressed')).toBe('false');
    expect(sent[sent.length - 1].moveZ).toBe(0);
  });
});

describe('TouchControls', () => {
  it('Jump and Push buttons drive the input controller', () => {
    const { sent } = setup();
    fireEvent.pointerDown(screen.getByLabelText('Jump'), { pointerId: 1 });
    expect(sent[sent.length - 1].jump).toBe(true);
    fireEvent.pointerUp(screen.getByLabelText('Jump'), { pointerId: 1 });
    expect(sent[sent.length - 1].jump).toBe(false);

    fireEvent.pointerDown(screen.getByLabelText('Push'), { pointerId: 2 });
    expect(sent[sent.length - 1].push).toBe(true);
    fireEvent.pointerCancel(screen.getByLabelText('Push'), { pointerId: 2 });
    expect(sent[sent.length - 1].push).toBe(false);
  });

  it('pause button calls onPause and does not trigger movement', () => {
    const { onPause, sent } = setup();
    const before = sent.length;
    const pause = screen.getByLabelText('Pause');
    fireEvent.pointerDown(pause, { pointerId: 3 });
    fireEvent.pointerUp(pause, { pointerId: 3 });
    expect(onPause).toHaveBeenCalledTimes(1);
    expect(sent.length).toBe(before);
  });

  it('uses simple green and red text buttons without emojis', () => {
    setup();
    const jump = screen.getByLabelText('Jump');
    const push = screen.getByLabelText('Push');
    expect(jump.getAttribute('data-button-color')).toBe('green');
    expect(jump.textContent).toBe('Jump');
    expect(push.getAttribute('data-button-color')).toBe('red');
    expect(push.textContent).toBe('Push');
  });

  it('blocks the long-press context menu', () => {
    setup();
    const root = screen.getByTestId('touch-controls');
    const notPrevented = fireEvent.contextMenu(root);
    expect(notPrevented).toBe(false);
  });
});
