import { createContext, useContext } from 'react';
import type { PartyStore } from '../../state/partyStore';
import type { EffectEmitter } from './effects/effectTypes';
import type { InputController } from './input/InputController';
import type { PoseRegistry } from './poses';
import type { QualityProfile } from './quality';

/**
 * Everything long-lived that the three.js side shares. Created by `GameView` (outside the canvas)
 * and provided INSIDE the canvas, because React context from outside an R3F `<Canvas>` is not
 * forwarded.
 */
export interface GameRuntime {
  store: PartyStore;
  quality: QualityProfile;
  poses: PoseRegistry;
  emitter: EffectEmitter;
  input: InputController;
}

export const GameRuntimeContext = createContext<GameRuntime | null>(null);

export function useGameRuntime(): GameRuntime {
  const runtime = useContext(GameRuntimeContext);
  if (!runtime) throw new Error('useGameRuntime must be used inside <GameView>');
  return runtime;
}
