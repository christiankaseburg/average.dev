import { FeastArena } from './FeastArena';
import { FeastCoinFountain } from './FeastCoinFountain';
import { FeastItemsLayer } from './FeastItemsLayer';

/** Feast Square scene: snowy fenced holiday plaza + giant tree + treats + local coin fountain. */
export function FeastSquareScene() {
  return (
    <>
      <FeastArena />
      <FeastItemsLayer />
      <FeastCoinFountain />
    </>
  );
}
