import { describe, expect, it } from 'vitest';
import { advanceReadyPopScale, elasticPop } from './FeastItemsLayer';

describe('FeastItemsLayer pop-in scaling', () => {
  it('renders initially ready items at full scale 1 even when server stateTimer is 0', () => {
    const prevStates = new Map<string, string>();
    const popTimers = new Map<string, number>();

    expect(advanceReadyPopScale('t1_center_0', 'ready', 0.016, prevStates, popTimers)).toBe(1);
    expect(advanceReadyPopScale('t1_center_0', 'ready', 0.016, prevStates, popTimers)).toBe(1);
    expect(popTimers.size).toBe(0);
  });

  it('animates an elastic pop-in only after transitioning from eaten back to ready', () => {
    const prevStates = new Map<string, string>();
    const popTimers = new Map<string, number>();

    expect(advanceReadyPopScale('t1_0', 'ready', 0.016, prevStates, popTimers)).toBe(1);
    expect(advanceReadyPopScale('t1_0', 'eaten', 0.016, prevStates, popTimers)).toBe(1);

    const startPop = advanceReadyPopScale('t1_0', 'ready', 0.016, prevStates, popTimers);
    expect(startPop).toBeGreaterThan(0);
    expect(startPop).toBeLessThan(1);

    const midPop = advanceReadyPopScale('t1_0', 'ready', 0.12, prevStates, popTimers);
    expect(midPop).toBeGreaterThan(startPop);

    const donePop = advanceReadyPopScale('t1_0', 'ready', 0.3, prevStates, popTimers);
    expect(donePop).toBe(1);
    expect(popTimers.has('t1_0')).toBe(false);
    expect(elasticPop(1)).toBe(1);
  });
});
