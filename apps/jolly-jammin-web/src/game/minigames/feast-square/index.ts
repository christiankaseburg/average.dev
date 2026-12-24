import type { ClientMinigameModule } from '../ClientMinigameModule';
import { FeastAvatarBody } from './FeastAvatarBody';
import { FeastSquareScene } from './FeastSquareScene';
import { createFeastWorld } from './feastWorld';

export const feastSquareModule: ClientMinigameModule = {
  id: 'feast_square',
  Scene: FeastSquareScene,
  camera: 'feast',
  controls: 'feast_square',
  AvatarBody: FeastAvatarBody,
  preloadAssets: [
    'candy_fence',
    'peppermint',
    'ginger_cookie',
    'marshmallow',
    'cocoa_mug',
    'candy_cane',
    'present_stack',
    'snow_pile',
    'lamp_post',
    'bumper_snowman',
    'christmas_tree',
    'gingerbread_house',
    'star',
  ],
  createWorld: createFeastWorld,
  hideInactiveAvatars: true,
  environment: {
    skyTop: '#4a98e6',
    skyBottom: '#e2f2ff',
    fog: '#e2f2ff',
    fogNear: 48,
    fogFar: 135,
    sunColor: '#fff3dc',
    hemiSky: '#dceeff',
    hemiGround: '#f4e8dc',
  },
};
