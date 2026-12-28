import { MapSchema, Schema, type } from '@colyseus/schema';
import type { PlayerAction, WeaponStyle } from '@average.dev/palisade-shared';

export class PlayerSchema extends Schema {
  @type('string') sessionId = '';
  @type('string') name = '';
  @type('string') color = '';
  @type('float32') x = 0;
  @type('float32') y = 0.5;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('float32') vx = 0;
  @type('float32') vz = 0;
  @type('string') action: PlayerAction = 'idle';
  @type('string') weaponStyle: WeaponStyle = 'unarmed';
  @type('uint32') lastInputSeq = 0;
  @type('uint16') joinOrder = 0;
  @type('boolean') connected = true;
}

export class StructureSchema extends Schema {
  @type('string') id = '';
  @type('string') structureId = '';
  @type('float32') x = 0;
  @type('float32') y = 0;
  @type('float32') z = 0;
  @type('float32') rotationY = 0;
  @type('string') ownerSessionId = '';
  @type('float64') createdAt = 0;
}

export class PalisadeState extends Schema {
  @type('string') gameName = '';
  @type('string') hostSessionId = '';
  @type('float64') createdAt = 0;
  @type({ map: PlayerSchema }) players = new MapSchema<PlayerSchema>();
  @type({ map: StructureSchema }) structures = new MapSchema<StructureSchema>();
}
