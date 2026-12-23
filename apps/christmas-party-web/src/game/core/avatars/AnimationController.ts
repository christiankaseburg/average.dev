import {
  LoopOnce,
  LoopRepeat,
  type AnimationAction,
  type AnimationClip,
  type AnimationMixer,
} from 'three';
import type { PlayerAnimState } from '@average.dev/christmas-party-shared';

export interface ClipSpec {
  /** Clip name per the asset contract. */
  name: string;
  /** Looping clip, or one-shot clamped on its last frame. */
  loop: boolean;
  /** Tried in order when `name` is missing from the model. */
  fallbacks: readonly string[];
}

/** PlayerAnimState → animation clip (names enforced by the asset pipeline). */
export const CLIP_FOR_ANIM: Readonly<Record<PlayerAnimState, ClipSpec>> = {
  idle: { name: 'Idle', loop: true, fallbacks: [] },
  run: { name: 'Run', loop: true, fallbacks: ['Idle'] },
  jump: { name: 'Jump', loop: false, fallbacks: ['Fall', 'Idle'] },
  fall: { name: 'Fall', loop: true, fallbacks: ['Jump', 'Idle'] },
  push: { name: 'Push', loop: false, fallbacks: ['Idle'] },
  knocked: { name: 'Knocked', loop: false, fallbacks: ['Fall', 'Idle'] },
  getup: { name: 'GetUp', loop: false, fallbacks: ['Idle'] },
  celebrate: { name: 'Celebrate', loop: true, fallbacks: ['Idle'] },
  sad: { name: 'Sad', loop: true, fallbacks: ['Idle'] },
  eliminated: { name: 'Sad', loop: true, fallbacks: ['Fall', 'Idle'] },
};

/** Seated (sleigh) overrides: used instead of CLIP_FOR_ANIM for the anims listed here. */
export const SEATED_CLIP_FOR_ANIM: Readonly<Partial<Record<PlayerAnimState, ClipSpec>>> = {
  idle: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
  run: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
  jump: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
  fall: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
  push: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
  knocked: { name: 'SitSpin', loop: true, fallbacks: ['Sit', 'Idle'] },
  getup: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
  celebrate: { name: 'SitCheer', loop: true, fallbacks: ['Celebrate', 'Idle'] },
  sad: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
  eliminated: { name: 'Sit', loop: true, fallbacks: ['Idle'] },
};

export const CROSSFADE_SECONDS = 0.15;

export function clipSpecFor(anim: PlayerAnimState | '', seated = false): ClipSpec {
  const key: PlayerAnimState = anim === '' ? 'idle' : anim;
  if (seated) return SEATED_CLIP_FOR_ANIM[key] ?? CLIP_FOR_ANIM[key];
  return CLIP_FOR_ANIM[key];
}

/** Picks the first clip name that exists on the model, or null when none do. */
export function resolveClipName(spec: ClipSpec, available: ReadonlySet<string>): string | null {
  if (available.has(spec.name)) return spec.name;
  for (const name of spec.fallbacks) {
    if (available.has(name)) return name;
  }
  return null;
}

/** Drives an AnimationMixer from the server's `PlayerAnimState` with crossfades. */
export class AnimationController {
  private readonly actions = new Map<string, AnimationAction>();
  private readonly names: ReadonlySet<string>;
  private current: AnimationAction | null = null;
  private currentAnim: PlayerAnimState | '' | null = null;

  constructor(
    private readonly mixer: AnimationMixer,
    clips: readonly AnimationClip[],
    private readonly seated = false,
  ) {
    this.names = new Set(clips.map((c) => c.name));
    for (const clip of clips) this.actions.set(clip.name, mixer.clipAction(clip));
  }

  get activeClip(): string | null {
    return this.current?.getClip().name ?? null;
  }

  set(anim: PlayerAnimState | ''): void {
    if (anim === this.currentAnim) return;
    this.currentAnim = anim;
    const spec = clipSpecFor(anim, this.seated);
    const name = resolveClipName(spec, this.names);
    const next = name ? this.actions.get(name) : undefined;
    if (!next || next === this.current) return;

    next.reset();
    next.enabled = true;
    next.setLoop(spec.loop ? LoopRepeat : LoopOnce, spec.loop ? Infinity : 1);
    next.clampWhenFinished = !spec.loop;
    next.setEffectiveWeight(1);
    next.setEffectiveTimeScale(1);
    if (this.current) next.crossFadeFrom(this.current, CROSSFADE_SECONDS, false);
    next.play();
    this.current = next;
  }

  update(dt: number): void {
    this.mixer.update(dt);
  }

  dispose(): void {
    this.mixer.stopAllAction();
  }
}
