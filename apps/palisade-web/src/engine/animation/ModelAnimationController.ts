import * as THREE from 'three';

export interface AnimationPlayOptions {
  loop?: boolean;
  fadeSeconds?: number;
  forceRestart?: boolean;
}

export interface AnimationPlaybackState {
  activeClip: string | null;
  isPlaying: boolean;
  loop: boolean;
}

export interface AnimationClipSummary {
  name: string;
  duration: number;
}

const DEFAULT_FADE_SECONDS = 0.14;

/**
 * Category-agnostic AnimationMixer controller shared across characters, NPCs,
 * animated structures/objects, and Developer Studio model viewers.
 */
export class ModelAnimationController {
  private readonly target: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clipsByExactName = new Map<string, THREE.AnimationClip>();
  private readonly clipsByLowerName = new Map<string, THREE.AnimationClip>();
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly clipSummaries: AnimationClipSummary[];
  private readonly finishListeners = new Set<(clipName: string) => void>();
  private readonly handleFinishedEvent: () => void;

  private activeAction: THREE.AnimationAction | null = null;
  private activeClip: string | null = null;
  private isPlaying = false;
  private loop = true;
  private disposed = false;

  constructor(target: THREE.Object3D, clips: readonly THREE.AnimationClip[]) {
    this.target = target;
    this.mixer = new THREE.AnimationMixer(target);
    this.clipSummaries = [];

    for (const clip of clips) {
      if (!clip.name) {
        continue;
      }
      this.clipsByExactName.set(clip.name, clip);
      this.clipsByLowerName.set(clip.name.toLowerCase(), clip);
      this.clipSummaries.push({ name: clip.name, duration: clip.duration });
    }

    this.handleFinishedEvent = () => {
      if (this.disposed || !this.activeClip) {
        return;
      }
      this.isPlaying = false;
      const finishedName = this.activeClip;
      for (const listener of this.finishListeners) {
        listener(finishedName);
      }
    };
    this.mixer.addEventListener('finished', this.handleFinishedEvent);
  }

  getClipNames(): string[] {
    return this.clipSummaries.map((clip) => clip.name);
  }

  getClipSummaries(): AnimationClipSummary[] {
    return this.clipSummaries.map((clip) => ({ ...clip }));
  }

  getClipDuration(name: string): number | null {
    return this.resolveClip(name)?.duration ?? null;
  }

  hasClip(name: string): boolean {
    return this.resolveClip(name) !== null;
  }

  getState(): AnimationPlaybackState {
    return {
      activeClip: this.activeClip,
      isPlaying: this.isPlaying,
      loop: this.loop,
    };
  }

  onFinished(listener: (clipName: string) => void): () => void {
    this.finishListeners.add(listener);
    return () => {
      this.finishListeners.delete(listener);
    };
  }

  play(name: string, options: AnimationPlayOptions = {}): boolean {
    if (this.disposed) {
      return false;
    }
    const clip = this.resolveClip(name);
    if (!clip) {
      return false;
    }

    const nextLoop = options.loop ?? this.loop;
    const fadeSeconds = options.fadeSeconds ?? DEFAULT_FADE_SECONDS;
    const forceRestart = options.forceRestart ?? false;

    if (
      !forceRestart &&
      this.activeClip === clip.name &&
      this.isPlaying &&
      this.loop === nextLoop
    ) {
      return true;
    }

    const nextAction = this.getOrCreateAction(clip);
    this.applyLoopMode(nextAction, nextLoop);

    const prevAction = this.activeAction;
    if (prevAction && prevAction !== nextAction && fadeSeconds > 0) {
      nextAction.reset();
      nextAction.play();
      prevAction.crossFadeTo(nextAction, fadeSeconds, false);
    } else {
      if (prevAction && prevAction !== nextAction) {
        prevAction.stop();
      }
      nextAction.reset();
      nextAction.play();
    }

    this.activeAction = nextAction;
    this.activeClip = clip.name;
    this.loop = nextLoop;
    this.isPlaying = true;
    return true;
  }

  stop(): void {
    if (this.disposed) {
      return;
    }
    this.mixer.stopAllAction();
    this.activeAction = null;
    this.isPlaying = false;
    // Reset mixer time so stopped models return cleanly to frame 0 / rest pose.
    this.mixer.setTime(0);
  }

  setLoop(loop: boolean): void {
    this.loop = loop;
    if (this.activeAction) {
      this.applyLoopMode(this.activeAction, loop);
    }
  }

  update(dtSeconds: number): void {
    if (this.disposed || dtSeconds <= 0) {
      return;
    }
    this.mixer.update(dtSeconds);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.mixer.removeEventListener('finished', this.handleFinishedEvent);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.target);
    this.actions.clear();
    this.finishListeners.clear();
    this.activeAction = null;
    this.activeClip = null;
    this.isPlaying = false;
  }

  private resolveClip(name: string): THREE.AnimationClip | null {
    return (
      this.clipsByExactName.get(name) ??
      this.clipsByLowerName.get(name.toLowerCase()) ??
      null
    );
  }

  private getOrCreateAction(clip: THREE.AnimationClip): THREE.AnimationAction {
    const existing = this.actions.get(clip.name);
    if (existing) {
      return existing;
    }
    const created = this.mixer.clipAction(clip);
    this.actions.set(clip.name, created);
    return created;
  }

  private applyLoopMode(action: THREE.AnimationAction, loop: boolean): void {
    if (loop) {
      action.setLoop(THREE.LoopRepeat, Infinity);
      action.clampWhenFinished = false;
      return;
    }
    action.setLoop(THREE.LoopOnce, 1);
    action.clampWhenFinished = true;
  }
}
