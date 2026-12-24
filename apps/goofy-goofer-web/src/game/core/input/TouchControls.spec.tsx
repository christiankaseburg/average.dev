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
  it('Drift also holds gas, because drifting still needs it', () => {
    const sent: PlayerInputPayload[] = [];
    let seq = 0;
    const controller = new InputController({
      sink: { nextInputSeq: () => (seq += 1), sendInput: (i) => void sent.push(i) },
    });
    controller.setEnabled(true);
    render(<TouchControls controller={controller} onPause={vi.fn()} scheme="sleigh" />);
    fireEvent.pointerDown(screen.getByLabelText('Drift'), { pointerId: 3 });
    const down = sent[sent.length - 1];
    expect(down.jump).toBe(true);
    expect(down.moveZ).toBe(-1);
    fireEvent.pointerUp(screen.getByLabelText('Drift'), { pointerId: 3 });
    const up = sent[sent.length - 1];
    expect(up.jump).toBe(false);
    expect(up.moveZ).toBe(0);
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
