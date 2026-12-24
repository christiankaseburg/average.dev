import type { ClientMinigameModule } from '../ClientMinigameModule';
import { DownhillSledVehicle } from './DownhillSledVehicle';
import { DownhillSleighScene } from './DownhillSleighScene';
import { createDownhillWorld } from './downhillWorld';

export const downhillSleighModule: ClientMinigameModule = {
  id: 'downhill_sleigh',
  Scene: DownhillSleighScene,
  camera: 'chase',
  preloadAssets: [
    'downhill_sled',
    'jump_ramp',
    'slalom_gate',
    'snow_rock',
    'bumper_snowman',
    'sliding_present',
    'item_box',
    'trap_present',
    'snowball',
    'boost_pad',
    'sleigh_gate',
    'finish_arch',
    'gingerbread_house',
    'candy_fence',
    'christmas_tree',
    'lamp_post',
    'candy_cane',
    'present_stack',
  ],
  createWorld: createDownhillWorld,
  hideInactiveAvatars: false,
  AvatarBody: DownhillSledVehicle,
  nameTagHeight: 2.5,
  controls: 'downhill_sleigh',
  environment: {
    skyTop: '#2a6bb8',
    skyBottom: '#e5f3ff',
    fog: '#dff0ff',
    fogNear: 75,
    fogFar: 250,
    sunColor: '#fff5e2',
    hemiSky: '#d9ecff',
    hemiGround: '#f0f7ff',
  },
};
