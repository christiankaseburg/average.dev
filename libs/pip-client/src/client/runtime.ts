interface WailsHostWindow {
  chrome?: {
    webview?: {
      postMessage?: unknown;
    };
  };
  _wails?: {
    environment?: {
      OS?: string;
    };
  };
}

/**
 * Error thrown when Wails Picture-in-Picture IPC bindings are invoked outside the desktop WebView2 host.
 */
export class PipRuntimeError extends Error {
  constructor(
    message = 'Picture-in-Picture desktop runtime is unavailable. Launch this UI inside the PeekBox desktop app.',
  ) {
    super(message);
    this.name = 'PipRuntimeError';
  }
}

/**
 * Returns true when running inside the Wails v3 desktop WebView2 host.
 */
export function isWailsRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const host = window as unknown as WailsHostWindow;
  return Boolean(host.chrome?.webview?.postMessage || host._wails?.environment?.OS);
}

/**
 * Asserts that Wails desktop bindings are available before issuing an IPC call.
 */
export function assertWailsRuntime(): void {
  if (!isWailsRuntime()) {
    throw new PipRuntimeError();
  }
}
