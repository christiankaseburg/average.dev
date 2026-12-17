interface WailsHostWindow {
  chrome?: {
    webview?: {
      postMessage?: unknown;
    };
  };
  webkit?: {
    messageHandlers?: {
      external?: {
        postMessage?: unknown;
      };
    };
  };
  _wails?: {
    environment?: {
      OS?: string;
    };
  };
}

export type HostOS = 'windows' | 'darwin' | 'linux' | 'unknown';

/**
 * Error thrown when Wails Picture-in-Picture IPC bindings are invoked outside the desktop host.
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
 * Returns true when running inside the Wails v3 desktop host (WebView2 on Windows or WKWebView on macOS).
 */
export function isWailsRuntime(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  const host = window as unknown as WailsHostWindow;
  return Boolean(
    host.chrome?.webview?.postMessage ||
      host.webkit?.messageHandlers?.external?.postMessage ||
      host._wails?.environment?.OS,
  );
}

/**
 * Returns the host operating system reported by the Wails runtime environment.
 */
export function getHostOS(): HostOS {
  if (typeof window === 'undefined') {
    return 'unknown';
  }
  const raw = (window as unknown as WailsHostWindow)._wails?.environment?.OS?.toLowerCase();
  if (raw === 'windows' || raw === 'darwin' || raw === 'linux') {
    return raw;
  }
  return 'unknown';
}

/**
 * Asserts that Wails desktop bindings are available before issuing an IPC call.
 */
export function assertWailsRuntime(): void {
  if (!isWailsRuntime()) {
    throw new PipRuntimeError();
  }
}
