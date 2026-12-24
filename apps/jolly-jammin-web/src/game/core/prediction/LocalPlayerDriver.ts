import { SIM_DT, type DownhillBody, type SleighBody } from '@average.dev/jolly-jammin-shared';
import type { PartyStore } from '../../../state/partyStore';
import { INTERPOLATION_DELAY } from '../../../state/transformBuffer';
import type { ClientWorld } from '../../minigames/ClientMinigameModule';
import { writeInterpolatedPose } from '../avatars/poseSampling';
import type { InputController } from '../input/InputController';
import type { PoseRegistry } from '../poses';
import { LocalPredictor, shouldPredict, type PredictedPose } from './localPredictor';

const MAX_FRAME_DT = 0.1;
const MAX_STEPS_PER_FRAME = 6;

/** Animations the server decides (the client cannot predict them). */
const SERVER_ANIMS: ReadonlySet<string> = new Set([
  'push',
  'knocked',
  'getup',
  'celebrate',
  'sad',
  'eliminated',
]);

export interface LocalPlayerDriverDeps {
  store: PartyStore;
  input: InputController;
  poses: PoseRegistry;
  world: ClientWorld;
  predictor: LocalPredictor;
}

/**
 * Runs once per rendered frame (before avatars draw): syncs collider state, decides whether to
 * predict or follow the server, advances the fixed-step prediction, reconciles on new server
 * samples and writes the local player's draw pose into the pose registry.
 */
export class LocalPlayerDriver {
  private accumulator = 0;
  private readonly scratch: PredictedPose = { x: 0, y: 0, z: 0, rotY: 0, vx: 0, vz: 0, grounded: true };

  constructor(private readonly deps: LocalPlayerDriverDeps) {}

  update(frameDt: number): void {
    const { store, input, poses, world, predictor } = this.deps;
    const snapshot = store.getSnapshot();
    const selfId = snapshot.selfSessionId;
    if (!selfId) return;
    const pose = poses.ensure(selfId);

    world.sync(store.transforms);
    const sample = store.transforms.latest(`p:${selfId}`);
    if (!sample) {
      pose.valid = false;
      return;
    }

    const predicting = snapshot.phase === 'playing' && shouldPredict(sample, snapshot.pause.paused);
    if (!predicting) {
      if (!predictor.following || predictor.isNewSample(sample)) predictor.follow(sample);
      this.accumulator = 0;
      writeInterpolatedPose(
        store.transforms,
        selfId,
        pose,
        performance.now() / 1000 - INTERPOLATION_DELAY,
      );
      return;
    }

    if (predictor.following) {
      predictor.follow(sample);
      predictor.resume(pose.x, pose.y, pose.z);
      this.accumulator = 0;
    } else if (predictor.isNewSample(sample)) {
      predictor.reconcile(sample);
    }

    this.accumulator += Math.min(frameDt, MAX_FRAME_DT);
    let steps = 0;
    while (this.accumulator >= SIM_DT && steps < MAX_STEPS_PER_FRAME) {
      predictor.step(input.current);
      this.accumulator -= SIM_DT;
      steps += 1;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.accumulator = 0;
    predictor.smooth(frameDt);
    predictor.writePose(this.accumulator / SIM_DT, this.scratch);

    pose.valid = true;
    pose.x = this.scratch.x;
    pose.y = this.scratch.y;
    pose.z = this.scratch.z;
    pose.rotY = this.scratch.rotY;
    pose.vx = this.scratch.vx;
    pose.vz = this.scratch.vz;
    pose.active = sample.active;
    pose.grounded = this.scratch.grounded;
    if (predictor.movement.id === 'sleigh') {
      const sleigh = predictor.body as SleighBody;
      pose.driftDir = sleigh.driftDir;
      pose.driftCharge = sleigh.driftCharge;
      pose.tucking = false;
    } else if (predictor.movement.id === 'downhill_sleigh') {
      pose.driftDir = 0;
      pose.driftCharge = 0;
      pose.tucking = (predictor.body as DownhillBody).tucking;
    } else {
      pose.driftDir = 0;
      pose.driftCharge = 0;
      pose.tucking = false;
    }
    pose.anim = sample.anim !== '' && SERVER_ANIMS.has(sample.anim) ? sample.anim : predictor.movement.deriveAnim(predictor.body, predictor.now);
  }
}
