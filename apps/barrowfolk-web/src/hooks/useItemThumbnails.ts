import { useSyncExternalStore } from 'react';
import {
  getCachedThumbnails,
  subscribeThumbnails,
} from '../components/arena/character/itemThumbnails';

export function useItemThumbnails(): Record<string, string> {
  return useSyncExternalStore(
    subscribeThumbnails,
    getCachedThumbnails,
    getCachedThumbnails
  );
}
