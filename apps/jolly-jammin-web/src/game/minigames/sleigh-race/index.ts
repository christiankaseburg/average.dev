import type { ClientMinigameModule } from '../ClientMinigameModule';
import { SleighRaceScene } from './SleighRaceScene';
import { createSleighWorld } from './sleighWorld';
import { SleighVehicle } from './vehicle/SleighVehicle';

export const sleighRaceModule: ClientMinigameModule = {
  id: 'sleigh_race',
  Scene: SleighRaceScene,
  camera: 'chase',
  preloadAssets: [
    'sleigh',
    'reindeer',
    'reindeer_lead',
    'item_box',
    'trap_present',
    'snowball',
    'boost_pad',
    'sleigh_gate',
    'gingerbread_house',
    'candy_fence',
    'christmas_tree',
    'lamp_post',
    'candy_cane',
    'present_stack',
  ],
  createWorld: createSleighWorld,
  hideInactiveAvatars: false,
  AvatarBody: SleighVehicle,
  nameTagHeight: 3.1,
  controls: 'sleigh',
  environment: {
    skyTop: '#2d4a9a',
    skyBottom: '#cfe6ff',
    fog: '#dcecff',
    fogNear: 60,
    fogFar: 210,
    sunColor: '#fff0d8',
    hemiSky: '#d6e4ff',
    hemiGround: '#eef5ff',
  },
};
