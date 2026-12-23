import { useMemo } from 'react';
import { useGameRuntime } from '../../core/runtime';
import { StaticModel } from '../shared/StaticModel';
import { StaticProps } from '../shared/StaticProps';
import { layoutDecor } from './decorLayout';
import { getSleighTrackBundle } from './sleighWorld';

/** Scenery along the track: village houses, pines, lamps, candy canes, fences, the lake and the gate. */
export function TrackDecor() {
  const runtime = useGameRuntime();
  const { def, built } = getSleighTrackBundle();
  const layout = useMemo(() => layoutDecor(def, built), [def, built]);
  const scale = runtime.quality.decorScale;

  return (
    <group>
      {Object.entries(layout.props).map(([key, all]) => {
        // Lower quality draws a deterministic subset of the (cheap, instanced) scenery.
        const keep = key === 'candy_fence' || scale >= 1 ? all : all.filter((_, i) => i % 100 < scale * 100);
        return <StaticProps key={key} assetKey={key} transforms={keep} castShadow={false} />;
      })}
      {layout.gate ? (
        <group position={[layout.gate.x, 0, layout.gate.z]} rotation={[0, layout.gate.rotY + Math.PI, 0]}>
          <StaticModel assetKey="sleigh_gate" />
        </group>
      ) : null}
      {layout.lake ? (
        <mesh
          position={[layout.lake.x, 0.02, layout.lake.z]}
          rotation={[-Math.PI / 2, 0, layout.lake.rotY]}
          scale={[layout.lake.radiusX, layout.lake.radiusZ, 1]}
        >
          <circleGeometry args={[1, 18]} />
          <meshLambertMaterial color="#9ad7f5" flatShading />
        </mesh>
      ) : null}
    </group>
  );
}
