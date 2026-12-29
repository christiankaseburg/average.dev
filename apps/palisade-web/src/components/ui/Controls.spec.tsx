import { ChakraProvider } from '@chakra-ui/react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { system } from '../../theme/system';
import { Select } from './Select';
import { Slider } from './Slider';
import { Switch } from './Switch';
import { Tabs } from './Tabs';

describe('Palisade form & navigation controls', () => {
  it('handles Switch, Slider, Select, and Tabs interactions', () => {
    const onCheckedChange = vi.fn();
    const onValueChange = vi.fn();
    const onSelectChange = vi.fn();
    const onTabSelect = vi.fn();

    render(
      <ChakraProvider value={system}>
        <Switch
          label="Shadows"
          checked={true}
          onCheckedChange={onCheckedChange}
        />
        <Slider
          label="Master Volume"
          value={80}
          onValueChange={onValueChange}
        />
        <Select
          label="Resolution"
          value="100"
          options={[
            { value: '100', label: 'Native (100%)' },
            { value: '70', label: 'Performance (70%)' },
          ]}
          onValueChange={onSelectChange}
        />
        <Tabs
          ariaLabel="Settings sections"
          activeId="graphics"
          items={[
            { id: 'audio', label: 'Audio' },
            { id: 'graphics', label: 'Graphics' },
          ]}
          onSelect={onTabSelect}
        />
      </ChakraProvider>
    );

    fireEvent.click(screen.getByRole('switch', { name: 'Shadows' }));
    expect(onCheckedChange).toHaveBeenCalledWith(false);

    fireEvent.change(screen.getByRole('slider', { name: 'Master Volume' }), {
      target: { value: '55' },
    });
    expect(onValueChange).toHaveBeenCalledWith(55);

    fireEvent.change(screen.getByRole('combobox', { name: 'Resolution' }), {
      target: { value: '70' },
    });
    expect(onSelectChange).toHaveBeenCalledWith('70');

    expect(screen.getByRole('tab', { name: 'Graphics' })).toHaveAttribute(
      'aria-selected',
      'true'
    );
    fireEvent.click(screen.getByRole('tab', { name: 'Audio' }));
    expect(onTabSelect).toHaveBeenCalledWith('audio');
  });
});
