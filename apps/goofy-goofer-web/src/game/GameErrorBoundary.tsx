import { Component, type ErrorInfo, type ReactNode } from 'react';
import { GameIcon } from '../ui/GameIcon';

interface Props {
  children: ReactNode;
}

interface State {
  failed: boolean;
}

/**
 * If WebGL cannot start (old device, context creation failure) show a friendly message instead of
 * a blank page. The loading handshake lives outside the canvas, so the party is never blocked.
 */
export class GameErrorBoundary extends Component<Props, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[goofy-goofer] 3D view crashed', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    return (
      <div
        role="alert"
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          padding: 24,
          color: '#fff',
          fontFamily: 'Fredoka, system-ui, sans-serif',
          fontSize: 20,
          background: 'linear-gradient(180deg,#27408b,#5f86c9)',
        }}
      >
        <div>
          <div style={{ marginBottom: 12 }}>
            <GameIcon name="season_emblem" size={52} />
          </div>
          Oh no! This device could not start the 3D game view.
          <br />
          Try lowering Quality in Settings or reloading the page.
        </div>
      </div>
    );
  }
}
