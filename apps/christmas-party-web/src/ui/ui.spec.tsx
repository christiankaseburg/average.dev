import { fireEvent, screen } from '@testing-library/react';
import { DEFAULT_SETTINGS } from '../settings/settingsStore';
import { renderWithChakra } from '../test/testUtils';
import { CharacterAvatar } from './CharacterAvatar';
import { ChoiceGroup } from './ChoiceGroup';
import { ConfirmDialog } from './ConfirmDialog';
import { ControlsCheatSheet } from './ControlsCheatSheet';
import { NameDialog } from './NameDialog';
import { SettingsPanel } from './SettingsPanel';
import { buildFlakes } from './SnowBackdrop';
import { buildConfetti } from './ConfettiBurst';

describe('CharacterAvatar', () => {
  it('falls back to the emoji when no thumbnail is available', () => {
    renderWithChakra(<CharacterAvatar characterId="santa" />);
    expect(screen.getByTestId('character-avatar')).toHaveTextContent('🎅');
  });

  it('shows a question mark for no character', () => {
    renderWithChakra(<CharacterAvatar characterId="" />);
    expect(screen.getByTestId('character-avatar')).toHaveTextContent('❓');
  });
});

describe('SettingsPanel', () => {
  it('reports changes from every control', () => {
    const onChange = vi.fn();
    renderWithChakra(<SettingsPanel settings={DEFAULT_SETTINGS} onChange={onChange} />);
    fireEvent.change(screen.getByPlaceholderText('Your name'), { target: { value: 'Zoe' } });
    expect(onChange).toHaveBeenLastCalledWith({ playerName: 'Zoe' });
    fireEvent.change(screen.getByLabelText('Sound effects'), { target: { value: '30' } });
    expect(onChange).toHaveBeenLastCalledWith({ sfxVolume: 0.3 });
    fireEvent.change(screen.getByLabelText('Music'), { target: { value: '0' } });
    expect(onChange).toHaveBeenLastCalledWith({ musicVolume: 0 });
    const radios = screen.getAllByRole('radio', { name: 'Low' });
    fireEvent.click(radios[0]);
    expect(onChange).toHaveBeenLastCalledWith({ quality: 'low' });
    fireEvent.click(screen.getAllByRole('radio', { name: 'On' })[0]);
    expect(onChange).toHaveBeenLastCalledWith({ touchControls: 'on' });
  });

  it('can hide the name field', () => {
    renderWithChakra(<SettingsPanel settings={DEFAULT_SETTINGS} onChange={() => undefined} showName={false} />);
    expect(screen.queryByPlaceholderText('Your name')).not.toBeInTheDocument();
  });
});

describe('ChoiceGroup', () => {
  it('marks the selected option', () => {
    renderWithChakra(
      <ChoiceGroup
        label="Pick"
        value="b"
        options={[
          { value: 'a', label: 'A' },
          { value: 'b', label: 'B' },
        ]}
        onChange={() => undefined}
      />,
    );
    expect(screen.getByRole('radio', { name: 'B' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: 'A' })).toHaveAttribute('aria-checked', 'false');
  });
});

describe('ConfirmDialog', () => {
  it('confirms and cancels', async () => {
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    renderWithChakra(
      <ConfirmDialog open title="Sure?" description="Really?" confirmLabel="Yes" onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Yes' }));
    expect(onConfirm).toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Never mind' }));
    expect(onCancel).toHaveBeenCalled();
  });

  it('renders nothing while closed', () => {
    renderWithChakra(
      <ConfirmDialog open={false} title="Sure?" description="Really?" confirmLabel="Yes" onConfirm={() => undefined} onCancel={() => undefined} />,
    );
    expect(screen.queryByText('Really?')).not.toBeInTheDocument();
  });
});

describe('NameDialog', () => {
  it('requires a non-empty trimmed name', async () => {
    const onSubmit = vi.fn();
    renderWithChakra(<NameDialog open onSubmit={onSubmit} onCancel={() => undefined} />);
    const button = await screen.findByRole('button', { name: /Let's go/ });
    expect(button).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Player name'), { target: { value: '  Kit  ' } });
    expect(button).toBeEnabled();
    fireEvent.click(button);
    expect(onSubmit).toHaveBeenCalledWith('Kit');
  });
});

describe('ControlsCheatSheet', () => {
  it('lists desktop and mobile controls', () => {
    renderWithChakra(<ControlsCheatSheet />);
    expect(screen.getByText('🖥️ Desktop')).toBeInTheDocument();
    expect(screen.getByText('📱 Mobile')).toBeInTheDocument();
    expect(screen.getAllByText('Push')).toHaveLength(2);
  });
});

describe('decorations', () => {
  it('builds deterministic snow and confetti', () => {
    expect(buildFlakes(5)).toEqual(buildFlakes(5));
    expect(buildFlakes(5)).toHaveLength(5);
    expect(buildConfetti(7)).toHaveLength(7);
  });
});
