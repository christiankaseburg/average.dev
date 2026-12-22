import { describe, expect, it } from 'vitest';
import {
  computeHarvestYield,
  findResourceNodeInRange,
  generateResourceNodes,
  harvestResourceNode,
  replenishResourceNodes,
} from './resourceSystem';

describe('resourceSystem', () => {
  it('generates balanced wood and stone nodes inside arena bounds', () => {
    const nodes = generateResourceNodes(60, 14);
    expect(nodes).toHaveLength(14);

    const wood = nodes.filter((n) => n.resourceType === 'wood');
    const stone = nodes.filter((n) => n.resourceType === 'stone');
    expect(wood).toHaveLength(7);
    expect(stone).toHaveLength(7);

    for (const node of nodes) {
      expect(Math.abs(node.x)).toBeLessThanOrEqual(26);
      expect(Math.abs(node.z)).toBeLessThanOrEqual(26);
      expect(node.remaining).toBe(node.maxAmount);
    }
  });

  it('applies tool harvest bonuses and respects node remaining counts', () => {
    const node = generateResourceNodes(60, 2)[0]; // wood node
    expect(node.resourceType).toBe('wood');
    expect(computeHarvestYield('hatchet', 'wood')).toBe(2);
    expect(computeHarvestYield('pickaxe', 'wood')).toBe(1);
    expect(computeHarvestYield('pickaxe', 'stone')).toBe(2);
    expect(computeHarvestYield('sword', 'wood')).toBe(1);

    const first = harvestResourceNode(node, 'hatchet');
    expect(first).toBe(2);
    expect(node.remaining).toBe(node.maxAmount - 2);

    node.remaining = 1;
    expect(harvestResourceNode(node, 'hatchet')).toBe(1);
    expect(node.remaining).toBe(0);
    expect(harvestResourceNode(node, 'hatchet')).toBe(0);

    replenishResourceNodes([node]);
    expect(node.remaining).toBe(node.maxAmount);
  });

  it('finds closest non-depleted resource node within range', () => {
    const [wood, stone] = generateResourceNodes(60, 2);
    wood.x = 1;
    wood.z = 0;
    stone.x = 2;
    stone.z = 0;

    expect(findResourceNodeInRange({ x: 0, z: 0, isAlive: true }, [wood, stone], 3)?.id).toBe(
      wood.id
    );

    wood.remaining = 0;
    expect(findResourceNodeInRange({ x: 0, z: 0, isAlive: true }, [wood, stone], 3)?.id).toBe(
      stone.id
    );
    expect(findResourceNodeInRange({ x: 0, z: 0, isAlive: false }, [stone], 3)).toBeNull();
  });

  it('uses the curated 24-node layout for the 80m survival map', () => {
    const nodes = generateResourceNodes(80, 24);
    expect(nodes).toHaveLength(24);
    expect(nodes.filter((n) => n.resourceType === 'wood')).toHaveLength(12);
    expect(nodes.filter((n) => n.resourceType === 'stone')).toHaveLength(12);
    for (const node of nodes) {
      expect(Math.hypot(node.x, node.z)).toBeGreaterThan(10);
      expect(Math.hypot(node.x, node.z)).toBeLessThanOrEqual(35);
    }
  });
});
