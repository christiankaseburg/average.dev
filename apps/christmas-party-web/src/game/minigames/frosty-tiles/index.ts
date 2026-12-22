import type { ClientMinigameModule } from '../ClientMinigameModule';
import { FrostyTilesScene } from './FrostyTilesScene';
import { createFrostyWorld } from './frostyWorld';

export const frostyTilesModule: ClientMinigameModule = {
  id: 'frosty_tiles',
  Scene: FrostyTilesScene,
  camera: 'arena-overview',
  preloadAssets: ['frosty_tile', 'frosty_lake', 'frosty_decor', 'christmas_tree', 'present_stack', 'candy_cane', 'snow_pile'],
  createWorld: createFrostyWorld,
  hideInactiveAvatars: true,
  environment: {
    skyTop: '#5fa8e8',
    skyBottom: '#dff0ff',
    fog: '#dff0ff',
    fogNear: 40,
    fogFar: 140,
    sunColor: '#fff3dc',
    hemiSky: '#d8ecff',
    hemiGround: '#f2e4d6',
  },
};
