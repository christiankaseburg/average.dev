import { Sweepers, SlidingPresents } from './CandyHazards';
import { CourseGeometry } from './CourseGeometry';
import { CourseProps } from './CourseProps';

/** Candy Cane Dash course: procedural slabs/walls from the shared layout + hazards + scenery. */
export function CandyCaneDashScene() {
  return (
    <>
      <CourseGeometry />
      <CourseProps />
      <Sweepers />
      <SlidingPresents />
    </>
  );
}
