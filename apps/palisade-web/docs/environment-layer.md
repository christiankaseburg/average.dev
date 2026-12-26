# Environment Layer

`EnvironmentLayer` (`apps/palisade-web/src/engine/layers/EnvironmentLayer.ts`) establishes the atmosphere and lighting for the Palisade 3D scene.

## Responsibilities

- Sets `scene.background` and matching linear `scene.fog` so distant map edges blend cleanly into the dark backdrop.
- Adds a balanced three-point lighting rig suited to flat/low-poly geometry:
  - **HemisphereLight**: Warm sky fill (`#f4efe6`) and mossy ground bounce (`#2e3832`).
  - **DirectionalLight (Sun)**: Shadow-casting key light (`1024×1024` shadow map bounded tightly around the `32×32` UV map for crisp shadows).
  - **DirectionalLight (Rim)**: Subtle cool back-fill (`#7ea8be`) to separate box edges and future silhouettes.

## Configuration

`EnvironmentLayer` accepts an optional `EnvironmentLayerOptions` object (`backgroundColor`, `fogColor`, `groundLightColor`).

- Defaults use neutral charcoal-black values (`#18191b`, `#18191b`, `#2a2c30`) so asset and map colors read without a green cast.
- Developer Studio Playground passes matching neutral black/grey values (`#18191b`, `#18191b`, `#2a2c30`).

## Lifecycle & Disposal

- `init()` attaches the lights, sets `scene.background`, and configures `scene.fog`.
- `dispose()` removes all lights from the scene, disposes them, and clears `scene.fog`.

## Extension Points

- Swap hardcoded colors for time-of-day presets (dawn, noon, dusk, night) driven by `WorldRenderState` once survival day/night cycles are added.
- Add sky dome shaders or cloud planes here while keeping gameplay geometry in separate layers.
