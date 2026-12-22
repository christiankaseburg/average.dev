import type { ClientMinigameModule } from '../ClientMinigameModule';
import { CandyCaneDashScene } from './CandyCaneDashScene';
import { createCandyWorld } from './candyWorld';

export const candyCaneDashModule: ClientMinigameModule = {
  id: 'candy_cane_dash',
  Scene: CandyCaneDashScene,
  camera: 'follow',
  preloadAssets: [
    'sweeper',
    'sliding_present',
    'bumper_snowman',
    'start_arch',
    'finish_arch',
    'christmas_tree',
    'present_stack',
    'candy_cane',
    'snow_pile',
    'lamp_post',
  ],
  createWorld: createCandyWorld,
  hideInactiveAvatars: false,
  environment: {
    skyTop: '#3b4fa8',
    skyBottom: '#f7c6d9',
    fog: '#f1d2e3',
    fogNear: 45,
    fogFar: 170,
    sunColor: '#ffe6cc',
    hemiSky: '#cfd8ff',
    hemiGround: '#f0d9e6',
  },
};
