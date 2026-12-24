import type { ReactNode } from 'react';
import type { PartySnapshot } from '../../../state/partyStore';

export interface HudProps {
  snapshot: PartySnapshot;
  /** Optional tournament standings card rendered inside the shared top-left HUD column. */
  tournamentCard?: ReactNode;
}
