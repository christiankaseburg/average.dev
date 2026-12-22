import { useEffect } from 'react';
import { ChakraProvider, defaultSystem } from '@chakra-ui/react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { NpcAction } from '@average.dev/barrowfolk-shared';
import type { DevStudioPreviewCanvasProps } from '../../components/dev-studio/DevStudioPreviewCanvas';
import { DevStudioPage } from './DevStudioPage';

const MOCK_NPC_CLIPS: Record<string, NpcAction[]> = {
  harpy_creep: [],
  minotaur_boss: ['idle', 'walking', 'attacking', 'hurt', 'dead'],
};

vi.mock('../../components/dev-studio/DevStudioPreviewCanvas', () => ({
  DevStudioPreviewCanvas: (props: DevStudioPreviewCanvasProps) => {
    const { onNpcAnimationsLoaded, npcDef } = props;
    useEffect(() => {
      onNpcAnimationsLoaded?.(npcDef.id, MOCK_NPC_CLIPS[npcDef.id] ?? []);
    }, [onNpcAnimationsLoaded, npcDef.id]);

    return (
      <div data-testid="mock-studio-preview">
        {props.category}|{props.item.key}|{props.profile.zoom}|{props.profile.rotation.join(',')}|{props.playerRigId}|{props.npcDef.id}|{props.npcAction}|{props.objectDef.id}|{props.objectRenderMode}|{props.mapAsset}
      </div>
    );
  },
}));

describe('DevStudioPage', () => {
  afterEach(() => {
    cleanup();
  });

  it('tunes item zoom/rotation, exports config, and resets inside Items filter', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <DevStudioPage />
      </ChakraProvider>
    );

    expect(screen.getByRole('heading', { name: 'Development Studio' })).toBeTruthy();
    expect(screen.getByTestId('studio-filter-items')).toBeTruthy();
    expect(screen.getByTestId('studio-filter-player')).toBeTruthy();
    expect(screen.getByTestId('studio-filter-npc')).toBeTruthy();
    expect(screen.getByTestId('studio-filter-object')).toBeTruthy();
    expect(screen.getByTestId('studio-filter-map')).toBeTruthy();

    fireEvent.click(screen.getByTestId('studio-item-bow'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('items|bow|');

    fireEvent.change(screen.getByLabelText('Zoom'), { target: { value: '1.5' } });
    fireEvent.change(screen.getByLabelText('Rotation X'), { target: { value: '0.5' } });
    fireEvent.change(screen.getByLabelText('Rotation Y'), { target: { value: '1.2' } });
    fireEvent.change(screen.getByLabelText('Rotation Z'), { target: { value: '-0.4' } });

    expect(screen.getByTestId('studio-export-output').textContent).toBe(
      'bow: { rotation: [0.5, 1.2, -0.4], zoom: 1.5 },'
    );

    fireEvent.click(screen.getByRole('button', { name: 'All Items' }));
    const allSnippet = screen.getByTestId('studio-export-output').textContent ?? '';
    expect(allSnippet).toContain('sword: {');
    expect(allSnippet).toContain('bow: { rotation: [0.5, 1.2, -0.4], zoom: 1.5 },');

    fireEvent.click(screen.getByRole('button', { name: 'Reset Item' }));
    expect(screen.getByTestId('studio-export-output').textContent).toContain(
      'bow: { rotation: [1.68, 0.36, 1.32], zoom: 1.2 },'
    );
  });

  it('switches across Player, NPC, Object, and Map quick filters and exports edited NPC/Object config snippets', () => {
    render(
      <ChakraProvider value={defaultSystem}>
        <DevStudioPage />
      </ChakraProvider>
    );

    // Player filter defaults to greek_heroic_base (active variant)
    fireEvent.click(screen.getByTestId('studio-filter-player'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('player|');
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('greek_heroic_base');
    expect(screen.getByText('Animation & Gear')).toBeTruthy();

    fireEvent.click(screen.getByTestId('studio-player-rig-character_bundle'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('character_bundle');
    expect(screen.getByText('Animation & Gear')).toBeTruthy();
    fireEvent.click(screen.getByTestId('studio-player-rig-greek_heroic_base'));

    // NPC filter
    fireEvent.click(screen.getByTestId('studio-filter-npc'));
    // Harpy Creep has no animations -> animation controls should be hidden
    expect(screen.queryByTestId('studio-npc-animations')).toBeNull();

    // Minotaur Boss has animations -> animation controls appear and drive preview
    fireEvent.click(screen.getByTestId('studio-npc-minotaur_boss'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('minotaur_boss|idle');
    expect(screen.getByTestId('studio-npc-animations')).toBeTruthy();
    expect(screen.getByTestId('studio-npc-action-idle')).toBeTruthy();
    expect(screen.getByTestId('studio-npc-action-walking')).toBeTruthy();
    expect(screen.getByTestId('studio-npc-action-attacking')).toBeTruthy();
    expect(screen.getByTestId('studio-npc-action-hurt')).toBeTruthy();
    expect(screen.getByTestId('studio-npc-action-dead')).toBeTruthy();

    fireEvent.click(screen.getByTestId('studio-npc-action-attacking'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain(
      'minotaur_boss|attacking'
    );

    fireEvent.change(screen.getByLabelText('Base HP'), { target: { value: '240' } });
    expect(screen.getByTestId('studio-export-output').textContent).toContain('baseHealth: 240');

    // Object filter
    fireEvent.click(screen.getByTestId('studio-filter-object'));
    fireEvent.click(screen.getByTestId('studio-object-ballista_tower'));
    fireEvent.click(screen.getByTestId('studio-object-mode-wireframe-ghost'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain(
      'ballista_tower|wireframe-ghost'
    );
    fireEvent.change(screen.getByLabelText('Stone Cost'), { target: { value: '6' } });
    expect(screen.getByTestId('studio-export-output').textContent).toContain('stone: 6');

    // Map filter
    fireEvent.click(screen.getByTestId('studio-filter-map'));
    const mapsSection = screen.getByTestId('studio-map-section-maps');
    const resourcesSection = screen.getByTestId('studio-map-section-resources');
    expect(within(mapsSection).getByText('Maps')).toBeTruthy();
    expect(within(mapsSection).getByTestId('studio-map-survival_map')).toBeTruthy();
    expect(within(mapsSection).getByTestId('studio-map-arena_ground')).toBeTruthy();
    expect(within(mapsSection).queryByTestId('studio-map-tile_limestone_plaza')).toBeNull();
    expect(within(mapsSection).queryByTestId('studio-map-wood_node')).toBeNull();

    expect(within(resourcesSection).getByText('Resources')).toBeTruthy();
    expect(within(resourcesSection).queryByTestId('studio-map-survival_map')).toBeNull();
    expect(within(resourcesSection).getByTestId('studio-map-wood_node')).toBeTruthy();
    expect(within(resourcesSection).getByTestId('studio-map-stone_node')).toBeTruthy();
    expect(within(resourcesSection).getByTestId('studio-map-tile_limestone_plaza')).toBeTruthy();
    expect(within(resourcesSection).getByTestId('studio-map-border_cliff')).toBeTruthy();
    expect(within(resourcesSection).getByTestId('studio-map-ruin_pillar')).toBeTruthy();
    expect(within(resourcesSection).getByTestId('studio-map-wall_junction_pillar')).toBeTruthy();

    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('survival_map');
    fireEvent.click(screen.getByTestId('studio-map-wood_node'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain('wood_node');
    fireEvent.click(screen.getByTestId('studio-map-play-transform-fx'));
    const rulerBtn = screen.getByTestId('studio-map-scale-ruler-toggle');
    expect(rulerBtn.textContent).toContain('On');
    fireEvent.click(rulerBtn);
    expect(rulerBtn.textContent).toContain('Off');
    fireEvent.click(screen.getByTestId('studio-map-tile_limestone_plaza'));
    expect(screen.getByTestId('mock-studio-preview').textContent).toContain(
      'tile_limestone_plaza'
    );
  });
});
