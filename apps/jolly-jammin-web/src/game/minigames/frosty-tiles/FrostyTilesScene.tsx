import { CocoaLake } from './CocoaLake';
import { FrostyDecor } from './FrostyDecor';
import { TileField } from './TileField';

/** Frosty Tiles map: cocoa lake below, 36 hovering present-wrapped tiles, festive rim. */
export function FrostyTilesScene() {
  return (
    <>
      <CocoaLake />
      <FrostyDecor />
      <TileField />
    </>
  );
}
