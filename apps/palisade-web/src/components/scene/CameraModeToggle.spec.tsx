import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { CameraModeToggle } from './CameraModeToggle';

describe('CameraModeToggle', () => {
  it('renders camera orientation options and calls onChangeMode when clicked', () => {
    const onChangeMode = vi.fn();

    render(
      <ChakraProvider value={system}>
        <CameraModeToggle activeMode="three-quarter" onChangeMode={onChangeMode} />
      </ChakraProvider>
    );

    const threeQuarterBtn = screen.getByRole('button', { name: '3/4 View' });
    const thirdPersonBtn = screen.getByRole('button', { name: '3rd Person' });
    const freeCamBtn = screen.getByRole('button', { name: 'Free Cam' });

    expect(threeQuarterBtn).toHaveAttribute('aria-pressed', 'true');
    expect(thirdPersonBtn).toHaveAttribute('aria-pressed', 'false');
    expect(freeCamBtn).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(thirdPersonBtn);
    expect(onChangeMode).toHaveBeenCalledWith('third-person');

    fireEvent.click(freeCamBtn);
    expect(onChangeMode).toHaveBeenCalledWith('free-orbit');
  });
});
