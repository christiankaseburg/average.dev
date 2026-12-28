import * as THREE from 'three';

export interface AnimationPlayOptions {
  loop?: boolean;
  fadeSeconds?: number;
  forceRestart?: boolean;
  timeScale?: number;
}

export interface LayeredAnimationOptions {
  fadeSeconds?: number;
  lowerTimeScale?: number;
  upperTimeScale?: number;
  forceRestartUpper?: boolean;
  upperStartTime?: number;
}

export interface AnimationSequenceStep {
  clipName: string;
  /** Normalized progress (0..1) where the next step cross-fades in. */
  triggerNextAtProgress?: number;
  fadeSeconds?: number;
  timeScale?: number;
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

interface ActiveSequence {
  steps: AnimationSequenceStep[];
  stepIndex: number;
  returnToClip: string | null;
  returnFadeSeconds: number;
}

interface SplitClips {
  upper: THREE.AnimationClip;
  lower: THREE.AnimationClip;
}

const DEFAULT_FADE_SECONDS = 0.14;
const DEFAULT_SEQUENCE_TRIGGER_PROGRESS = 0.75;
const UPPER_BODY_BONE_RE =
  /(?:^|[.:/])(?:mixamorig:?)?(?:Spine\d*|Neck|Head|LeftShoulder|LeftArm|LeftForeArm|LeftHand\w*|RightShoulder|RightArm|RightForeArm|RightHand\w*)\./i;

function isUpperBodyTrack(trackName: string): boolean {
  return UPPER_BODY_BONE_RE.test(trackName);
}

/**
 * Category-agnostic AnimationMixer controller shared across characters, NPCs,
 * animated structures/objects, and Developer Studio model viewers.
 * Supports full-body clips, combo sequences, and disjoint upper/lower bone-masked
 * layering (so combat animations play on Spine+ while Walk/Idle runs on Hips+legs).
 */
export class ModelAnimationController {
  private readonly target: THREE.Object3D;
  private readonly mixer: THREE.AnimationMixer;
  private readonly clipsByExactName = new Map<string, THREE.AnimationClip>();
  private readonly clipsByLowerName = new Map<string, THREE.AnimationClip>();
  private readonly splitClipsCache = new Map<string, SplitClips>();
  private readonly actions = new Map<string, THREE.AnimationAction>();
  private readonly clipSummaries: AnimationClipSummary[];
  private readonly finishListeners = new Set<(clipName: string) => void>();
  private readonly clipChangeListeners = new Set<(clipName: string | null) => void>();
  private readonly handleFinishedEvent: (event: { action: THREE.AnimationAction }) => void;

  private activeAction: THREE.AnimationAction | null = null;
  private activeClip: string | null = null;
  private overlayAction: THREE.AnimationAction | null = null;
  private overlayClip: string | null = null;
  private lowerAction: THREE.AnimationAction | null = null;
  private lowerClip: string | null = null;
  private activeSequence: ActiveSequence | null = null;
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

    this.handleFinishedEvent = (event) => {
      const expectedAction = this.overlayAction ?? this.activeAction;
      if (this.disposed || !this.activeClip || event.action !== expectedAction) {
        return;
      }
      if (this.activeSequence) {
        this.advanceOrFinishSequence();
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

  isLayered(): boolean {
    return this.overlayAction !== null && this.lowerAction !== null;
  }

  getState(): AnimationPlaybackState {
    return {
      activeClip: this.activeClip,
      isPlaying: this.isPlaying,
      loop: this.loop,
    };
  }

  getActiveProgress(): number {
    const action = this.overlayAction ?? this.activeAction;
    if (!action) {
      return 0;
    }
    const duration = action.getClip().duration;
    if (duration <= 0) {
      return 1;
    }
    return Math.max(0, Math.min(1, action.time / duration));
  }

  onFinished(listener: (clipName: string) => void): () => void {
    this.finishListeners.add(listener);
    return () => {
      this.finishListeners.delete(listener);
    };
  }

  onClipChange(listener: (clipName: string | null) => void): () => void {
    this.clipChangeListeners.add(listener);
    return () => {
      this.clipChangeListeners.delete(listener);
    };
  }

  play(name: string, options: AnimationPlayOptions = {}): boolean {
    this.activeSequence = null;
    return this.playInternal(name, options);
  }

  /**
   * Plays a disjoint lower-body looping clip (Hips + legs) simultaneously with an
   * upper-body one-shot combat clip (Spine and above) so attacks never ice-skate.
   * Cleanly falls back to full-body playback if the rig lacks upper/lower bone tracks.
   */
  playLayered(
    lowerClipName: string,
    upperClipName: string,
    options: LayeredAnimationOptions = {}
  ): boolean {
    if (this.disposed) {
      return false;
    }
    this.activeSequence = null;

    const lowerBase = this.resolveClip(lowerClipName);
    const upperBase = this.resolveClip(upperClipName);
    if (!lowerBase || !upperBase) {
      return false;
    }

    const lowerSplit = this.getSplitClips(lowerBase);
    const upperSplit = this.getSplitClips(upperBase);
    if (lowerSplit.lower.tracks.length === 0 || upperSplit.upper.tracks.length === 0) {
      return this.playInternal(upperBase.name, {
        loop: false,
        fadeSeconds: options.fadeSeconds ?? DEFAULT_FADE_SECONDS,
        forceRestart: options.forceRestartUpper ?? true,
        timeScale: options.upperTimeScale ?? 1,
      });
    }

    const fadeSeconds = options.fadeSeconds ?? DEFAULT_FADE_SECONDS;
    const lowerTimeScale = options.lowerTimeScale ?? 1;
    const upperTimeScale = options.upperTimeScale ?? 1;
    const forceRestartUpper = options.forceRestartUpper ?? true;

    const nextLower = this.getOrCreateAction(lowerSplit.lower);
    this.applyLoopMode(nextLower, true);
    nextLower.stopFading();
    nextLower.enabled = true;
    nextLower.setEffectiveWeight(1);
    nextLower.setEffectiveTimeScale(lowerTimeScale);

    const nextUpper = this.getOrCreateAction(upperSplit.upper);
    this.applyLoopMode(nextUpper, false);
    nextUpper.stopFading();
    nextUpper.enabled = true;
    nextUpper.setEffectiveWeight(1);
    nextUpper.setEffectiveTimeScale(upperTimeScale);

    // Fade out full-body action when entering layered mode
    const wasFullBody = Boolean(this.activeAction && !this.isLayered());
    if (this.activeAction && !this.isLayered()) {
      if (fadeSeconds > 0) {
        this.activeAction.fadeOut(fadeSeconds);
      } else {
        this.activeAction.stop();
      }
      this.activeAction = null;
    }

    // Cross-fade lower layer if changing clip
    if (this.lowerAction !== nextLower) {
      if (this.lowerAction && fadeSeconds > 0) {
        this.lowerAction.fadeOut(fadeSeconds);
      } else if (this.lowerAction) {
        this.lowerAction.stop();
      }
      nextLower.reset();
      if (fadeSeconds > 0) {
        nextLower.fadeIn(fadeSeconds);
      }
      nextLower.play();
    }

    // Cross-fade upper layer if changing clip or restarting
    if (this.overlayAction !== nextUpper || forceRestartUpper) {
      const prevOverlay = this.overlayAction;
      if (prevOverlay && prevOverlay !== nextUpper) {
        if (fadeSeconds > 0) {
          prevOverlay.fadeOut(fadeSeconds);
        } else {
          prevOverlay.stop();
        }
      }
      nextUpper.reset();
      if (typeof options.upperStartTime === 'number' && options.upperStartTime > 0) {
        nextUpper.time = Math.min(options.upperStartTime, upperSplit.upper.duration);
      }
      const hadOtherUpper = prevOverlay !== null && prevOverlay !== nextUpper;
      if (fadeSeconds > 0 && (hadOtherUpper || wasFullBody)) {
        nextUpper.fadeIn(fadeSeconds);
      }
      nextUpper.play();
    }

    const clipChanged = this.activeClip !== upperBase.name;
    this.lowerAction = nextLower;
    this.lowerClip = lowerBase.name;
    this.overlayAction = nextUpper;
    this.overlayClip = upperBase.name;
    this.activeClip = upperBase.name;
    this.loop = false;
    this.isPlaying = true;
    if (clipChanged) {
      this.emitClipChange(upperBase.name);
    }
    return true;
  }

  /**
   * Transitions an active full-body one-shot attack into layered mode at its exact
   * current elapsed time and speed so starting to walk mid-swing never restarts it.
   */
  promoteToLayered(
    lowerClipName: string,
    options: { fadeSeconds?: number; lowerTimeScale?: number } = {}
  ): boolean {
    if (this.disposed || this.loop || !this.activeClip) {
      return false;
    }
    if (this.isLayered()) {
      return this.updateLowerBody(lowerClipName, {
        fadeSeconds: options.fadeSeconds,
        timeScale: options.lowerTimeScale,
      });
    }
    if (!this.activeAction) {
      return false;
    }
    const savedTime = this.activeAction.time;
    const savedTimeScale = this.activeAction.getEffectiveTimeScale();
    return this.playLayered(lowerClipName, this.activeClip, {
      fadeSeconds: options.fadeSeconds ?? 0.08,
      lowerTimeScale: options.lowerTimeScale ?? 1,
      upperTimeScale: savedTimeScale,
      upperStartTime: savedTime,
      forceRestartUpper: true,
    });
  }

  /**
   * Updates only the lower-body looping clip (or its timeScale) while leaving the
   * active upper-body attack uninterrupted.
   */
  updateLowerBody(
    lowerClipName: string,
    options: { fadeSeconds?: number; timeScale?: number } = {}
  ): boolean {
    if (this.disposed || !this.isLayered()) {
      return false;
    }
    const lowerBase = this.resolveClip(lowerClipName);
    if (!lowerBase) {
      return false;
    }
    const lowerSplit = this.getSplitClips(lowerBase);
    if (lowerSplit.lower.tracks.length === 0) {
      return false;
    }
    const timeScale = options.timeScale ?? 1;
    if (this.lowerClip === lowerBase.name && this.lowerAction) {
      this.lowerAction.setEffectiveTimeScale(timeScale);
      return true;
    }

    const fadeSeconds = options.fadeSeconds ?? 0.1;
    const nextLower = this.getOrCreateAction(lowerSplit.lower);
    this.applyLoopMode(nextLower, true);
    nextLower.stopFading();
    nextLower.enabled = true;
    nextLower.setEffectiveWeight(1);
    nextLower.setEffectiveTimeScale(timeScale);

    if (this.lowerAction && this.lowerAction !== nextLower) {
      if (fadeSeconds > 0) {
        this.lowerAction.fadeOut(fadeSeconds);
      } else {
        this.lowerAction.stop();
      }
    }
    nextLower.reset();
    if (fadeSeconds > 0) {
      nextLower.fadeIn(fadeSeconds);
    }
    nextLower.play();
    this.lowerAction = nextLower;
    this.lowerClip = lowerBase.name;
    return true;
  }

  /**
   * Plays a chain of one-shot clips in order (e.g. a 2-hit punch or sword combo),
   * cross-fading each next hit at `triggerNextAtProgress` and optionally blending
   * back into `returnToClip` (looping) when complete.
   */
  playSequence(
    steps: readonly AnimationSequenceStep[],
    returnToClip?: string,
    returnFadeSeconds = DEFAULT_FADE_SECONDS
  ): boolean {
    if (this.disposed || steps.length === 0) {
      return false;
    }
    const validSteps = steps.filter((step) => this.resolveClip(step.clipName) !== null);
    if (validSteps.length === 0) {
      return false;
    }
    const resolvedReturn =
      returnToClip && this.resolveClip(returnToClip) ? returnToClip : null;

    this.activeSequence = {
      steps: validSteps,
      stepIndex: 0,
      returnToClip: resolvedReturn,
      returnFadeSeconds,
    };

    const firstStep = validSteps[0];
    const played = this.playInternal(firstStep.clipName, {
      loop: false,
      fadeSeconds: firstStep.fadeSeconds ?? 0.12,
      forceRestart: true,
      timeScale: firstStep.timeScale ?? 1,
    });
    if (!played) {
      this.activeSequence = null;
    }
    return played;
  }

  stop(): void {
    if (this.disposed) {
      return;
    }
    this.activeSequence = null;
    this.mixer.stopAllAction();
    this.activeAction = null;
    this.clearLayeredActions(0);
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

    const progressAction = this.overlayAction ?? this.activeAction;
    if (this.activeSequence && progressAction && this.activeClip) {
      const step = this.activeSequence.steps[this.activeSequence.stepIndex];
      const clipDuration = progressAction.getClip().duration;
      const triggerAt = step?.triggerNextAtProgress ?? DEFAULT_SEQUENCE_TRIGGER_PROGRESS;
      if (
        this.activeSequence.stepIndex < this.activeSequence.steps.length - 1 &&
        clipDuration > 0 &&
        progressAction.time / clipDuration >= triggerAt
      ) {
        this.advanceOrFinishSequence();
      }
    }
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.activeSequence = null;
    this.mixer.removeEventListener('finished', this.handleFinishedEvent);
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.target);
    this.actions.clear();
    this.splitClipsCache.clear();
    this.finishListeners.clear();
    this.clipChangeListeners.clear();
    this.activeAction = null;
    this.overlayAction = null;
    this.overlayClip = null;
    this.lowerAction = null;
    this.lowerClip = null;
    this.activeClip = null;
    this.isPlaying = false;
  }

  private playInternal(name: string, options: AnimationPlayOptions = {}): boolean {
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
    const timeScale = options.timeScale ?? 1;

    if (
      !forceRestart &&
      !this.isLayered() &&
      this.activeClip === clip.name &&
      this.isPlaying &&
      this.loop === nextLoop
    ) {
      if (this.activeAction) {
        this.activeAction.setEffectiveTimeScale(timeScale);
      }
      return true;
    }

    const wasLayered = this.isLayered();
    if (wasLayered) {
      this.clearLayeredActions(fadeSeconds);
    }

    const nextAction = this.getOrCreateAction(clip);
    this.applyLoopMode(nextAction, nextLoop);
    nextAction.stopFading();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.setEffectiveTimeScale(timeScale);

    const prevAction = this.activeAction;
    if (prevAction && prevAction !== nextAction && fadeSeconds > 0) {
      prevAction.enabled = true;
      nextAction.reset();
      nextAction.play();
      prevAction.crossFadeTo(nextAction, fadeSeconds, false);
    } else if (wasLayered && fadeSeconds > 0) {
      nextAction.reset();
      nextAction.fadeIn(fadeSeconds);
      nextAction.play();
    } else {
      if (prevAction && prevAction !== nextAction) {
        prevAction.stop();
      }
      nextAction.reset();
      nextAction.play();
    }

    const clipChanged = this.activeClip !== clip.name;
    this.activeAction = nextAction;
    this.activeClip = clip.name;
    this.loop = nextLoop;
    this.isPlaying = true;
    if (clipChanged) {
      this.emitClipChange(clip.name);
    }
    return true;
  }

  private clearLayeredActions(fadeSeconds: number): void {
    for (const action of [this.lowerAction, this.overlayAction]) {
      if (!action) {
        continue;
      }
      if (fadeSeconds > 0) {
        action.fadeOut(fadeSeconds);
      } else {
        action.stop();
      }
    }
    this.lowerAction = null;
    this.lowerClip = null;
    this.overlayAction = null;
    this.overlayClip = null;
  }

  private getSplitClips(clip: THREE.AnimationClip): SplitClips {
    const cached = this.splitClipsCache.get(clip.name);
    if (cached) {
      return cached;
    }
    const upperTracks: THREE.KeyframeTrack[] = [];
    const lowerTracks: THREE.KeyframeTrack[] = [];
    for (const track of clip.tracks) {
      if (isUpperBodyTrack(track.name)) {
        upperTracks.push(track.clone());
      } else {
        lowerTracks.push(track.clone());
      }
    }
    const split: SplitClips = {
      upper: new THREE.AnimationClip(`${clip.name}__upper`, clip.duration, upperTracks),
      lower: new THREE.AnimationClip(`${clip.name}__lower`, clip.duration, lowerTracks),
    };
    this.splitClipsCache.set(clip.name, split);
    return split;
  }

  private advanceOrFinishSequence(): void {
    const sequence = this.activeSequence;
    if (!sequence) {
      return;
    }
    const nextIndex = sequence.stepIndex + 1;
    if (nextIndex < sequence.steps.length) {
      const prevStep = sequence.steps[sequence.stepIndex];
      sequence.stepIndex = nextIndex;
      const nextStep = sequence.steps[nextIndex];
      this.playInternal(nextStep.clipName, {
        loop: false,
        fadeSeconds: prevStep.fadeSeconds ?? nextStep.fadeSeconds ?? 0.14,
        forceRestart: true,
        timeScale: nextStep.timeScale ?? prevStep.timeScale ?? 1,
      });
      return;
    }

    const lastFinished = this.activeClip;
    const returnToClip = sequence.returnToClip;
    const returnFade = sequence.returnFadeSeconds;
    this.activeSequence = null;

    if (returnToClip) {
      this.playInternal(returnToClip, {
        loop: true,
        fadeSeconds: returnFade,
        forceRestart: true,
      });
    } else {
      this.isPlaying = false;
    }

    if (lastFinished) {
      for (const listener of this.finishListeners) {
        listener(lastFinished);
      }
    }
  }

  private emitClipChange(clipName: string | null): void {
    for (const listener of this.clipChangeListeners) {
      listener(clipName);
    }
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
