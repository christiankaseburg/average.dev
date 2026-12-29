import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../../theme/system';
import { StudioSideNav } from './StudioSideNav';
import { STUDIO_TOOLS } from './useDevStudio';

describe('StudioSideNav', () => {
  it('renders Playground first and active in the tools navigation', () => {
    const onSelectTool = vi.fn();
    const onBack = vi.fn();

    render(
      <ChakraProvider value={system}>
        <StudioSideNav
          tools={STUDIO_TOOLS}
          activeTool="playground"
          onSelectTool={onSelectTool}
          onBack={onBack}
        />
      </ChakraProvider>
    );

    const nav = screen.getByRole('navigation', { name: 'Developer Studio tools' });
    const toolButtons = within(nav).getAllByRole('button');
    expect(toolButtons[0]).toHaveTextContent('Playground');
    expect(toolButtons[0]).toHaveAttribute('aria-current', 'page');
    expect(toolButtons[1]).toHaveTextContent('Character Viewer');
    expect(toolButtons[2]).toHaveTextContent('Structure Viewer');
    expect(toolButtons[3]).toHaveTextContent('NPC Viewer');
    expect(screen.queryByText('Client-side')).not.toBeInTheDocument();
    expect(screen.queryByText(STUDIO_TOOLS[0].description)).not.toBeInTheDocument();

    fireEvent.click(toolButtons[0]);
    expect(onSelectTool).toHaveBeenCalledWith('playground');

    fireEvent.click(toolButtons[1]);
    expect(onSelectTool).toHaveBeenCalledWith('character-viewer');

    fireEvent.click(toolButtons[2]);
    expect(onSelectTool).toHaveBeenCalledWith('structure-viewer');

    fireEvent.click(toolButtons[3]);
    expect(onSelectTool).toHaveBeenCalledWith('npc-viewer');

    fireEvent.click(screen.getByRole('button', { name: 'Back to Menu' }));
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Theme')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Close tools navigation' })).not.toBeInTheDocument();
  });

  it('renders close menu button when onClose is provided', () => {
    const onClose = vi.fn();

    render(
      <ChakraProvider value={system}>
        <StudioSideNav
          tools={STUDIO_TOOLS}
          activeTool="playground"
          onSelectTool={vi.fn()}
          onBack={vi.fn()}
          onClose={onClose}
        />
      </ChakraProvider>
    );

    const closeBtn = screen.getByRole('button', { name: 'Close tools navigation' });
    expect(closeBtn).toHaveAttribute('aria-expanded', 'true');
    fireEvent.click(closeBtn);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
