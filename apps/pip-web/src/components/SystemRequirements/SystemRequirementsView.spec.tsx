import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlatformInfo, RequirementStatus } from '@average.dev/pip-client';
import { SystemRequirementsView } from './SystemRequirementsView';

describe('SystemRequirementsView', () => {
  it('displays unsatisfied OS version requirement details for macOS', () => {
    const info = new PlatformInfo({
      os: 'darwin',
      osVersion: 'macOS 13.6.0',
      isSupported: false,
      requirements: [
        new RequirementStatus({
          id: 'os-version',
          title: 'macOS 14.0 (Sonoma) or later required',
          description: 'Please upgrade macOS in System Settings > General > Software Update.',
          required: 'macOS 14.0+',
          current: 'macOS 13.6.0',
          satisfied: false,
          blocking: true,
        }),
      ],
    });

    render(
      <FluentProvider theme={webDarkTheme}>
        <SystemRequirementsView platformInfo={info} />
      </FluentProvider>,
    );

    expect(screen.getByText('System Requirements Not Met')).toBeTruthy();
    expect(screen.getByText('macOS 14.0 (Sonoma) or later required')).toBeTruthy();
    expect(screen.getByText('Required: macOS 14.0+')).toBeTruthy();
    expect(screen.getByText('Current: macOS 13.6.0')).toBeTruthy();
  });
});
