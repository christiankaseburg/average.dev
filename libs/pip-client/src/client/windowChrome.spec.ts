import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  closeAppWindow,
  isAppWindowMaximised,
  minimiseAppWindow,
  toggleMaximiseAppWindow,
} from './windowChrome';

const mockWindow = vi.hoisted(() => ({
  Minimise: vi.fn(),
  ToggleMaximise: vi.fn(),
  IsMaximised: vi.fn(),
  Close: vi.fn(),
}));

vi.mock('@wailsio/runtime', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@wailsio/runtime')>();
  return {
    ...actual,
    Window: mockWindow,
  };
});

interface MutableWailsWindow {
  _wails?: { environment?: { OS?: string } };
}

function setWailsPresent(present: boolean): void {
  const win = window as unknown as MutableWailsWindow;
  if (present) {
    win._wails = { environment: { OS: 'windows' } };
  } else {
    delete win._wails;
  }
}

describe('windowChrome', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    setWailsPresent(false);
  });

  afterEach(() => {
    setWailsPresent(false);
  });

  it('safely no-ops outside the Wails desktop runtime', async () => {
    await minimiseAppWindow();
    expect(await toggleMaximiseAppWindow()).toBe(false);
    expect(await isAppWindowMaximised()).toBe(false);
    await closeAppWindow();

    expect(mockWindow.Minimise).not.toHaveBeenCalled();
    expect(mockWindow.ToggleMaximise).not.toHaveBeenCalled();
    expect(mockWindow.IsMaximised).not.toHaveBeenCalled();
    expect(mockWindow.Close).not.toHaveBeenCalled();
  });

  it('delegates window chrome actions to Wails Window runtime inside desktop host', async () => {
    setWailsPresent(true);
    mockWindow.IsMaximised.mockResolvedValueOnce(true).mockResolvedValueOnce(false);

    await minimiseAppWindow();
    expect(mockWindow.Minimise).toHaveBeenCalledTimes(1);

    expect(await toggleMaximiseAppWindow()).toBe(true);
    expect(mockWindow.ToggleMaximise).toHaveBeenCalledTimes(1);
    expect(await isAppWindowMaximised()).toBe(false);

    await closeAppWindow();
    expect(mockWindow.Close).toHaveBeenCalledTimes(1);
  });
});
