import { Canvas } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { CHARACTER_REGISTRY, isCharacterId } from '@average.dev/christmas-party-shared';
import { preloadAssets } from '../assets/useModel';
import { useSettings } from '../settings/settingsStore';
import { usePartySelector, usePartyStoreInstance } from '../state/usePartyStore';
import { GameErrorBoundary } from './GameErrorBoundary';
import { GameWorld } from './GameWorld';
import { soundManager } from './core/audio/SoundManager';
import { EffectEmitter } from './core/effects/effectTypes';
import { InputController } from './core/input/InputController';
import { TouchControls, useTouchControlsVisible } from './core/input/TouchControls';
import { PoseRegistry } from './core/poses';
import { getQualityProfile } from './core/quality';
import { GameRuntimeContext, type GameRuntime } from './core/runtime';
import { getClientMinigame } from './minigames/registry';

export interface GameViewProps {
  /** Called by the touch ⏸ button (Esc is handled by the pause overlay). */
  onPause: () => void;
  /** False while paused / countdown / loading: zero input is sent and keys are ignored. */
  inputEnabled: boolean;
}

const containerStyle = {
  position: 'fixed',
  inset: 0,
  overflow: 'hidden',
  touchAction: 'none',
  userSelect: 'none',
  WebkitUserSelect: 'none',
  WebkitTouchCallout: 'none',
  background: '#cfe6ff',
} as const;

/**
 * The full-screen 3D view. Mount it only for the loading / countdown / playing phases.
 *
 * Owns: the single WebGL canvas, input (keyboard / mouse / touch), the asset preload handshake
 * (`reportAssetsLoaded` exactly once per round, even when no assets exist), sound unlock.
 */
export function GameView({ onPause, inputEnabled }: GameViewProps) {
  const store = usePartyStoreInstance();
  const settings = useSettings();
  const phase = usePartySelector((s) => s.phase);
  const minigameId = usePartySelector((s) => s.currentMinigameId);
  const roundIndex = usePartySelector((s) => s.roundIndex);
  const minigame = getClientMinigame(minigameId);
  const touchVisible = useTouchControlsVisible(settings.touchControls);

  const quality = useMemo(() => getQualityProfile(settings.quality), [settings.quality]);
  const input = useMemo(() => new InputController({ sink: store }), [store]);
  const runtime = useMemo<GameRuntime>(
    () => ({ store, quality, poses: new PoseRegistry(), emitter: new EffectEmitter(), input }),
    [store, quality, input],
  );
  const containerRef = useRef<HTMLDivElement>(null);
  const reportedRound = useRef('');

  useEffect(() => {
    const surface = containerRef.current;
    if (!surface) return undefined;
    const stop = input.start(surface);
    return () => {
      input.setEnabled(false);
      stop();
    };
  }, [input]);

  useEffect(() => {
    input.setIndependentAxes(minigame?.controls === 'sleigh' || minigame?.controls === 'downhill_sleigh');
  }, [input, minigame]);

  useEffect(() => {
    input.setEnabled(inputEnabled && phase === 'playing');
  }, [input, inputEnabled, phase]);

  useEffect(() => {
    soundManager.unlock();
    void soundManager.preload();
  }, []);

  // Loading handshake: preload this round's assets, then tell the server (once per round).
  useEffect(() => {
    if (phase !== 'loading') return undefined;
    const round = `${roundIndex}:${minigameId}`;
    if (reportedRound.current === round) return undefined;
    let cancelled = false;
    const characterKeys = store
      .getSnapshot()
      .players.filter((p) => isCharacterId(p.characterId))
      .map((p) => (p.characterId ? CHARACTER_REGISTRY[p.characterId].modelKey : ''))
      .filter(Boolean);
    const keys = [...(minigame?.preloadAssets ?? []), ...characterKeys];
    void preloadAssets(keys).then(() => {
      if (cancelled || reportedRound.current === round) return;
      reportedRound.current = round;
      store.reportAssetsLoaded();
    });
    return () => {
      cancelled = true;
    };
  }, [phase, roundIndex, minigameId, minigame, store]);

  return (
    <div ref={containerRef} style={containerStyle} data-testid="game-view">
      <GameErrorBoundary>
        <Canvas
          key={quality.tier}
          frameloop="always"
          flat
          dpr={[1, quality.dprMax]}
          shadows={quality.shadows}
          gl={{ antialias: quality.antialias, alpha: false, powerPreference: 'high-performance', stencil: false }}
          camera={{ fov: 50, near: 0.1, far: 500, position: [0, 14, 14] }}
        >
          <GameRuntimeContext.Provider value={runtime}>
            {minigame ? <GameWorld key={`${roundIndex}:${minigame.id}`} minigame={minigame} /> : null}
          </GameRuntimeContext.Provider>
        </Canvas>
      </GameErrorBoundary>
      {touchVisible ? <TouchControls controller={input} onPause={onPause} scheme={minigame?.controls ?? 'on_foot'} /> : null}
    </div>
  );
}
