import { EntityState } from '../../rooms/schema/PartyState';

export function addEntity(
  entities: Map<string, EntityState>,
  fields: Partial<Pick<EntityState, 'id' | 'kind' | 'x' | 'y' | 'z' | 'rotY' | 'state'>> & {
    id: string;
    kind: string;
  }
): EntityState {
  const entity = new EntityState();
  entity.id = fields.id;
  entity.kind = fields.kind;
  entity.x = fields.x ?? 0;
  entity.y = fields.y ?? 0;
  entity.z = fields.z ?? 0;
  entity.rotY = fields.rotY ?? 0;
  entity.state = fields.state ?? '';
  entities.set(entity.id, entity);
  return entity;
}
