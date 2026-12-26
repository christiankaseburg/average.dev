import { MapSchema, Schema, type } from '@colyseus/schema';

export class PlayerBoxSchema extends Schema {
  @type('string') sessionId = '';
  @type('string') name = '';
  @type('string') color = '';
  @type('float32') x = 0;
  @type('float32') y = 0.5;
  @type('float32') z = 0;
  @type('uint8') joinOrder = 0;
  @type('boolean') connected = true;
}

export class PalisadeState extends Schema {
  @type('string') gameName = '';
  @type('string') hostSessionId = '';
  @type('float64') createdAt = 0;
  @type({ map: PlayerBoxSchema }) players = new MapSchema<PlayerBoxSchema>();
}
