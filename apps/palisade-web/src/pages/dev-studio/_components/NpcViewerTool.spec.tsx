import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../theme/system';
import { NpcViewerTool } from './NpcViewerTool';

vi.mock('../../../engine/preview/ModelPreviewEngine', () => {
  return {
    ModelPreviewEngine: class MockModelPreviewEngine {
      private listeners = new Set<() => void>();
      start = vi.fn();
      dispose = vi.fn();
      setPreviewPlugin = vi.fn();
      setPreviewPlugins = vi.fn();
      setAsset = vi.fn();
      playClip = vi.fn();
      playSequence = vi.fn();
      stop = vi.fn();
      setLoop = vi.fn();
      resetCamera = vi.fn();
      subscribe(cb: () => void) {
        this.listeners.add(cb);
        return () => this.listeners.delete(cb);
      }
      getSnapshot() {
        return {
          activeClip: 'Idle',
          isPlaying: true,
          loop: true,
          availableClips: [{ name: 'Idle', duration: 1.0 }],
          metadata: null,
        };
      }
    },
  };
});

vi.mock('../../../assets/AssetManager', () => ({
  assetManager: {
    loadAsset: vi.fn().mockResolvedValue({}),
    instantiateAsset: vi.fn().mockReturnValue({
      key: 'npc_tower_archer',
      root: { traverse: vi.fn(), updateMatrixWorld: vi.fn() },
      clips: [],
      dispose: vi.fn(),
    }),
  },
}));

describe('NpcViewerTool', () => {
  it('renders all NPC models and exposes boss shader preview when Minotaur Boss is selected', async () => {
    render(
      <ChakraProvider value={system}>
        <NpcViewerTool />
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'NPC Viewer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Tower Archer/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Goblin Raider/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Siege Brute/i })).toBeInTheDocument();

    const bossBtn = screen.getByRole('button', { name: /Minotaur/i });
    fireEvent.click(bossBtn);

    expect(
      await screen.findByRole('button', { name: /Trigger Special Attack Shader VFX/i })
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Molten Seismic Slam/i).length).toBeGreaterThanOrEqual(1);

    // Plague Alchemist exposes regular attack, special attack, buff aura, and hazard pool VFX + Effects toggle
    fireEvent.click(screen.getByRole('button', { name: /Plague Alchemist/i }));
    expect(
      await screen.findByRole('button', { name: /Trigger Regular Attack VFX/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Trigger Special Attack Shader VFX/i })
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Buff Aura/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Hazard Pool/i })).toBeInTheDocument();

    const fxOffBtn = screen.getByRole('button', { name: 'Effects Off' });
    fireEvent.click(fxOffBtn);
    expect(fxOffBtn).toHaveAttribute('aria-pressed', 'true');
    expect(
      screen.getByRole('button', { name: /Trigger Regular Attack VFX/i })
    ).toBeDisabled();
  });
});
