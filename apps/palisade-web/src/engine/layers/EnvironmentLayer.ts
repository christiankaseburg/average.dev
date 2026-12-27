import * as THREE from 'three';
import type { SceneContext, SceneLayer } from '../core/SceneLayer';

export interface EnvironmentLayerOptions {
  backgroundColor?: string;
  fogColor?: string;
  groundLightColor?: string;
}

const DEFAULT_BACKGROUND_COLOR = '#18191b';
const DEFAULT_FOG_COLOR = '#18191b';
const DEFAULT_GROUND_LIGHT_COLOR = '#2a2c30';

/**
 * Sets up sky backdrop, distance fog, and a balanced three-point lighting rig
 * suited to low-poly medieval geometry and the UV editor reference map.
 */
export class EnvironmentLayer implements SceneLayer {
  readonly id = 'environment';
  readonly subscribedStates = [] as const;

  private readonly backgroundColor: string;
  private readonly fogColor: string;
  private readonly groundLightColor: string;

  private scene: THREE.Scene | null = null;
  private lights: THREE.Light[] = [];

  constructor(options: EnvironmentLayerOptions = {}) {
    this.backgroundColor = options.backgroundColor ?? DEFAULT_BACKGROUND_COLOR;
    this.fogColor = options.fogColor ?? DEFAULT_FOG_COLOR;
    this.groundLightColor = options.groundLightColor ?? DEFAULT_GROUND_LIGHT_COLOR;
  }

  init({ scene }: SceneContext): void {
    this.scene = scene;
    scene.background = new THREE.Color(this.backgroundColor);
    scene.fog = new THREE.Fog(this.fogColor, 38, 92);

    const hemiLight = new THREE.HemisphereLight('#f4efe6', this.groundLightColor, 1.1);
    hemiLight.position.set(0, 28, 0);

    const sunLight = new THREE.DirectionalLight('#fff5de', 1.45);
    sunLight.position.set(18, 28, 16);
    sunLight.castShadow = true;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.near = 4;
    sunLight.shadow.camera.far = 75;
    sunLight.shadow.camera.left = -22;
    sunLight.shadow.camera.right = 22;
    sunLight.shadow.camera.top = 22;
    sunLight.shadow.camera.bottom = -22;
    sunLight.shadow.bias = -0.0005;

    const rimLight = new THREE.DirectionalLight('#7ea8be', 0.45);
    rimLight.position.set(-16, 12, -18);

    this.lights = [hemiLight, sunLight, rimLight];
    for (const light of this.lights) {
      scene.add(light);
    }
  }

  dispose(): void {
    if (this.scene) {
      for (const light of this.lights) {
        this.scene.remove(light);
        light.dispose?.();
      }
      this.scene.fog = null;
    }
    this.lights = [];
    this.scene = null;
  }
}
