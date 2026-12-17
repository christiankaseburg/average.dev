import { FluentProvider, webDarkTheme } from '@fluentui/react-components';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { createTestPipClient } from '../../testing/createTestPipClient';
import { DashboardPage } from './DashboardPage';

describe('DashboardPage', () => {
  it('supports left navigation rail, unified Layout panel with overlay controls, and Startup setting', async () => {
    const client = createTestPipClient();
    render(
      <FluentProvider theme={webDarkTheme}>
        <DashboardPage client={client} />
      </FluentProvider>,
    );

    await waitFor(() => {
      expect(screen.getByText('RuneLite - Zezima')).toBeTruthy();
    });

    const nav = screen.getByRole('tablist', { name: 'Primary navigation' });
    expect(nav.getAttribute('aria-orientation')).toBe('vertical');

    // Starts collapsed (icon-only rail); hamburger toggles expanded labels on and off.
    const expandBtn = screen.getByRole('button', { name: 'Expand navigation' });
    expect(expandBtn.getAttribute('aria-expanded')).toBe('false');
    expect(within(nav).queryByText('Dashboard')).toBeNull();
    expect(within(nav).queryByText('Settings')).toBeNull();

    fireEvent.click(expandBtn);
    const collapseBtn = screen.getByRole('button', { name: 'Collapse navigation' });
    expect(collapseBtn.getAttribute('aria-expanded')).toBe('true');
    expect(within(nav).getByText('Dashboard')).toBeTruthy();
    expect(within(nav).getByText('Settings')).toBeTruthy();

    fireEvent.click(collapseBtn);
    expect(screen.getByRole('button', { name: 'Expand navigation' }).getAttribute('aria-expanded')).toBe(
      'false',
    );
    expect(within(nav).queryByText('Dashboard')).toBeNull();

    expect(screen.getByText('Standby')).toBeTruthy();
    expect(screen.getByLabelText('Layout')).toBeTruthy();
    expect(screen.getByLabelText('Overlay Layout Controls')).toBeTruthy();
    expect(screen.getAllByTestId('monitor-grid-item')).toHaveLength(2);
    expect(screen.getAllByTestId('monitor-padding-guide')).toHaveLength(2);

    // Create two independent pins for the same RuneLite window.
    const createButtons = screen.getAllByRole('button', { name: 'Create Pin' });
    fireEvent.click(createButtons[0]);
    await waitFor(() => {
      expect(screen.getByText('1 Pinned')).toBeTruthy();
    });

    fireEvent.click(createButtons[0]);
    await waitFor(() => {
      expect(screen.getByText('2 Pinned')).toBeTruthy();
      expect(screen.getByText('Pinned Cards (2)')).toBeTruthy();
      expect(screen.getByTestId('monitor-card-pin-2').getAttribute('data-highlighted')).toBe('true');
      expect(screen.getByTestId('monitor-card-pin-1').getAttribute('data-highlighted')).toBe('false');
    });

    // Close Selected Pin inspector via its close button and verify it hides.
    fireEvent.click(screen.getByLabelText('Close selected pin'));
    await waitFor(() => {
      expect(screen.queryByLabelText('Selected Application Controls')).toBeNull();
      expect(screen.getByTestId('monitor-card-pin-2').getAttribute('data-highlighted')).toBe(
        'false',
      );
    });

    // Click pin-1 in the Pinned Cards list to re-open inspector & highlight red in monitor view.
    fireEvent.click(screen.getByText('#1'));
    await waitFor(() => {
      expect(screen.getByLabelText('Selected Application Controls')).toBeTruthy();
      expect(screen.getByTestId('monitor-card-pin-1').getAttribute('data-highlighted')).toBe('true');
    });

    // Resize box size in real time and open crop editor for pin-1.
    const inspector = screen.getByLabelText('Selected Application Controls');
    fireEvent.change(within(inspector).getByLabelText('Pin width in pixels'), {
      target: { value: '500' },
    });
    await waitFor(() => {
      expect(within(inspector).getByText(/500×/)).toBeTruthy();
    });

    fireEvent.click(within(inspector).getByLabelText('Edit crop for RuneLite - Zezima'));
    await waitFor(() => {
      expect(screen.getByText('Edit Screen Crop')).toBeTruthy();
      expect(screen.getByTestId('crop-selection-box')).toBeTruthy();
    });

    fireEvent.click(screen.getByText('Apply Crop'));
    await waitFor(() => {
      expect(screen.queryByText('Edit Screen Crop')).toBeNull();
    });

    // Delete focused pin-1; 1 pin remains.
    fireEvent.click(within(inspector).getByLabelText('Delete RuneLite - Zezima'));
    await waitFor(() => {
      expect(screen.getByText('1 Pinned')).toBeTruthy();
      expect(screen.getByText('Pinned Cards (1)')).toBeTruthy();
    });

    // Switch to Settings tab on the left nav rail and toggle Start application at startup.
    fireEvent.click(within(nav).getByRole('tab', { name: 'Settings' }));
    expect(screen.queryByLabelText('Layout')).toBeNull();
    expect(screen.getByLabelText('Application Settings')).toBeTruthy();

    const startupSwitch = screen.getByLabelText('Start application at startup') as HTMLInputElement;
    expect(startupSwitch.checked).toBe(false);
    fireEvent.click(startupSwitch);
    await waitFor(() => {
      expect(
        (screen.getByLabelText('Start application at startup') as HTMLInputElement).checked,
      ).toBe(true);
    });
  });
});
