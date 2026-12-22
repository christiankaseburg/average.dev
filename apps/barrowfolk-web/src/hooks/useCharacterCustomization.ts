import { useCallback, useState } from 'react';
import {
  ALL_EQUIPMENT_SLOTS,
  DEFAULT_COLOR_HEX,
  EQUIPMENT_SLOT_META,
  WEAPON_DEFINITIONS,
  createDefaultCharacterColors,
  createDefaultLoadout,
  createEmptyLoadout,
  type CharacterColorScheme,
  type EquipmentLoadout,
  type EquipmentSlot,
  type GearSlotId,
  type PlayerAction,
  type WeaponType,
} from '@average.dev/barrowfolk-shared';

export type AnimationPlaybackMode = 'loop' | 'once';
export type AnimationSpeedMode = '0.5x' | '1x' | 'game';

export interface CustomizationAnimationOption {
  action: PlayerAction;
  label: string;
}

export interface SlotOption {
  id: string;
  label: string;
}

export const CUSTOMIZATION_ANIMATIONS: readonly CustomizationAnimationOption[] = [
  { action: 'idle', label: 'Idle' },
  { action: 'run', label: 'Run' },
  { action: 'punch', label: 'Punch' },
  { action: 'sword', label: 'Sword' },
  { action: 'chop', label: 'Chop' },
  { action: 'mine', label: 'Mine' },
  { action: 'bow_draw', label: 'Bow Draw' },
  { action: 'bow_release', label: 'Bow Release' },
  { action: 'death', label: 'Death' },
];

const WEAPON_OPTIONS: readonly WeaponType[] = ['unarmed', 'sword', 'bow', 'hatchet', 'pickaxe'];

export function getSlotOptions(slot: GearSlotId): readonly SlotOption[] {
  if (slot === 'weapon') {
    return WEAPON_OPTIONS.map((id) => ({
      id,
      label: WEAPON_DEFINITIONS[id].label,
    }));
  }
  const meta = EQUIPMENT_SLOT_META[slot as EquipmentSlot];
  return [
    { id: 'none', label: 'None' },
    { id: slot, label: meta.label },
  ];
}

export function getSlotSelectionIndex(
  slot: GearSlotId,
  equipment: EquipmentLoadout,
  weapon: WeaponType
): number {
  if (slot === 'weapon') {
    const idx = WEAPON_OPTIONS.indexOf(weapon);
    return idx >= 0 ? idx : 0;
  }
  return equipment[slot as EquipmentSlot] ? 1 : 0;
}

function createFullLoadout(): EquipmentLoadout {
  const full = createEmptyLoadout();
  for (const slot of ALL_EQUIPMENT_SLOTS) {
    full[slot] = true;
  }
  return full;
}

export interface ColorSwatchOption {
  label: string;
  hex: string;
}

export const SKIN_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Original', hex: '#ffffff' },
  { label: 'Fair', hex: '#f7e1cc' },
  { label: 'Warm', hex: '#e6be9a' },
  { label: 'Olive', hex: '#c8a57a' },
  { label: 'Bronze', hex: '#a4734d' },
  { label: 'Deep', hex: '#765037' },
];

export const ARMOR_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Original', hex: '#ffffff' },
  { label: 'Steel', hex: '#cbd5e1' },
  { label: 'Iron', hex: '#7c8594' },
  { label: 'Bronze', hex: '#b89463' },
  { label: 'Moss', hex: '#738d74' },
  { label: 'Crimson', hex: '#a86464' },
];

export const CLOTHING_COLOR_SWATCHES: readonly ColorSwatchOption[] = [
  { label: 'Original', hex: '#ffffff' },
  { label: 'Linen', hex: '#ebe0c9' },
  { label: 'Forest', hex: '#5f7e60' },
  { label: 'Ochre', hex: '#c7a467' },
  { label: 'Slate', hex: '#6f7e91' },
  { label: 'Russet', hex: '#946251' },
];

export interface UseCharacterCustomizationResult {
  equipment: EquipmentLoadout;
  weapon: WeaponType;
  colors: CharacterColorScheme;
  action: PlayerAction;
  playbackMode: AnimationPlaybackMode;
  speedMode: AnimationSpeedMode;
  playSeq: number;
  getSlotOptions: (slot: GearSlotId) => readonly SlotOption[];
  getSlotSelectionIndex: (slot: GearSlotId) => number;
  cycleSlot: (slot: GearSlotId, direction: -1 | 1) => void;
  setSkinColor: (hex: string) => void;
  resetSkinColor: () => void;
  setSlotColor: (slot: EquipmentSlot, hex: string) => void;
  resetSlotColor: (slot: EquipmentSlot) => void;
  resetAllColors: () => void;
  applyBasePreset: () => void;
  applyStarterOutfitPreset: () => void;
  applyFullGearPreset: () => void;
  selectAnimation: (nextAction: PlayerAction) => void;
  setPlaybackMode: (mode: AnimationPlaybackMode) => void;
  setSpeedMode: (mode: AnimationSpeedMode) => void;
  replayAnimation: () => void;
}

export function useCharacterCustomization(): UseCharacterCustomizationResult {
  const [equipment, setEquipment] = useState<EquipmentLoadout>(() => createEmptyLoadout());
  const [weapon, setWeapon] = useState<WeaponType>('unarmed');
  const [colors, setColors] = useState<CharacterColorScheme>(
    createDefaultCharacterColors
  );
  const [action, setAction] = useState<PlayerAction>('idle');
  const [playbackMode, setPlaybackMode] = useState<AnimationPlaybackMode>('loop');
  const [speedMode, setSpeedMode] = useState<AnimationSpeedMode>('1x');
  const [playSeq, setPlaySeq] = useState(0);

  const cycleSlot = useCallback((slot: GearSlotId, direction: -1 | 1): void => {
    if (slot === 'weapon') {
      setWeapon((current) => {
        const idx = WEAPON_OPTIONS.indexOf(current);
        const nextIdx = (idx + direction + WEAPON_OPTIONS.length) % WEAPON_OPTIONS.length;
        return WEAPON_OPTIONS[nextIdx];
      });
      return;
    }

    const equipSlot = slot as EquipmentSlot;
    setEquipment((current) => ({
      ...current,
      [equipSlot]: !current[equipSlot],
    }));
  }, []);

  const setSkinColor = useCallback((hex: string): void => {
    setColors((current) => ({
      ...current,
      skin: hex,
    }));
  }, []);

  const resetSkinColor = useCallback((): void => {
    setColors((current) => ({
      ...current,
      skin: DEFAULT_COLOR_HEX,
    }));
  }, []);

  const setSlotColor = useCallback((slot: EquipmentSlot, hex: string): void => {
    setColors((current) => ({
      ...current,
      slots: {
        ...current.slots,
        [slot]: hex,
      },
    }));
  }, []);

  const resetSlotColor = useCallback((slot: EquipmentSlot): void => {
    setColors((current) => ({
      ...current,
      slots: {
        ...current.slots,
        [slot]: DEFAULT_COLOR_HEX,
      },
    }));
  }, []);

  const resetAllColors = useCallback((): void => {
    setColors(createDefaultCharacterColors());
  }, []);

  const applyBasePreset = useCallback((): void => {
    setEquipment(createEmptyLoadout());
    setWeapon('unarmed');
  }, []);

  const applyStarterOutfitPreset = useCallback((): void => {
    setEquipment(createDefaultLoadout());
    setWeapon('unarmed');
  }, []);

  const applyFullGearPreset = useCallback((): void => {
    setEquipment(createFullLoadout());
    setWeapon('sword');
  }, []);

  const selectAnimation = useCallback((nextAction: PlayerAction): void => {
    setAction(nextAction);
    setPlaySeq((seq) => seq + 1);
  }, []);

  const replayAnimation = useCallback((): void => {
    setPlaySeq((seq) => seq + 1);
  }, []);

  const readSelectionIndex = useCallback(
    (slot: GearSlotId): number => getSlotSelectionIndex(slot, equipment, weapon),
    [equipment, weapon]
  );

  return {
    equipment,
    weapon,
    colors,
    action,
    playbackMode,
    speedMode,
    playSeq,
    getSlotOptions,
    getSlotSelectionIndex: readSelectionIndex,
    cycleSlot,
    setSkinColor,
    resetSkinColor,
    setSlotColor,
    resetSlotColor,
    resetAllColors,
    applyBasePreset,
    applyStarterOutfitPreset,
    applyFullGearPreset,
    selectAnimation,
    setPlaybackMode,
    setSpeedMode,
    replayAnimation,
  };
}
