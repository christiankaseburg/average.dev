import type {
  AssetCategory,
  AssetDefinition,
  CharacterBodyRegionDefinition,
  CharacterSocketDefinition,
  ColorSwatchPreset,
  EquipmentSlotId,
} from './types';

export const DEFAULT_CHARACTER_ASSET_KEY = 'character_base';

export const DEFAULT_CHARACTER_SKIN_COLOR = '#DCAA82';
export const DEFAULT_SUBLIGACULUM_COLOR = '#7A634B';
export const DEFAULT_CHARACTER_HAIR_COLOR = '#3B281E';

export type SkinTonePreset = ColorSwatchPreset;
export type SubligaculumColorPreset = ColorSwatchPreset;
export type HairColorPreset = ColorSwatchPreset;

export const CHARACTER_SKIN_COLOR_PRESETS: readonly SkinTonePreset[] = [
  { id: 'porcelain', label: 'Porcelain', hex: '#F2D3BC' },
  { id: 'fair', label: 'Fair', hex: '#E8BE9E' },
  { id: 'tan', label: 'Tan (Default)', hex: '#DCAA82' },
  { id: 'olive', label: 'Olive', hex: '#C68E64' },
  { id: 'bronze', label: 'Bronze', hex: '#A46C46' },
  { id: 'umber', label: 'Umber', hex: '#7A4B2E' },
  { id: 'espresso', label: 'Espresso', hex: '#4E2F1E' },
];

export const SUBLIGACULUM_COLOR_PRESETS: readonly SubligaculumColorPreset[] = [
  { id: 'linen', label: 'Linen', hex: '#C8B9A1' },
  { id: 'burlap', label: 'Burlap (Default)', hex: '#7A634B' },
  { id: 'bark', label: 'Bark', hex: '#563E2C' },
  { id: 'charcoal', label: 'Charcoal', hex: '#3A3B3E' },
  { id: 'forest', label: 'Forest', hex: '#3F5D46' },
  { id: 'crimson', label: 'Crimson', hex: '#7E2E2B' },
  { id: 'indigo', label: 'Indigo', hex: '#33486B' },
];

export const CHARACTER_HAIR_COLOR_PRESETS: readonly HairColorPreset[] = [
  { id: 'raven', label: 'Raven', hex: '#1C1B1E' },
  { id: 'espresso', label: 'Espresso (Default)', hex: '#3B281E' },
  { id: 'chestnut', label: 'Chestnut', hex: '#5E3A24' },
  { id: 'auburn', label: 'Auburn', hex: '#8A3F26' },
  { id: 'honey', label: 'Honey Blonde', hex: '#B98D4E' },
  { id: 'ash', label: 'Ash Grey', hex: '#73767A' },
  { id: 'silver', label: 'Silver', hex: '#C4C8CE' },
];

export const CHARACTER_SOCKETS: readonly CharacterSocketDefinition[] = [
  {
    name: 'HairSocket',
    label: 'Hair',
    parentBone: 'mixamorig:Head',
    attachmentMode: 'socket',
    supportedGear: ['hair'],
    gizmoColor: '#F6E05E',
  },
  {
    name: 'FacialHairSocket',
    label: 'Facial Hair',
    parentBone: 'mixamorig:Head',
    attachmentMode: 'socket',
    supportedGear: ['facialHair'],
    gizmoColor: '#ECC94B',
  },
  {
    name: 'HelmSocket',
    label: 'Helm',
    parentBone: 'mixamorig:Head',
    attachmentMode: 'socket',
    supportedGear: ['helm'],
    gizmoColor: '#D69E2E',
  },
  {
    name: 'CapeSocket',
    label: 'Cape',
    parentBone: 'mixamorig:Spine2',
    attachmentMode: 'both',
    supportedGear: ['cape'],
    gizmoColor: '#9F7AEA',
  },
  {
    name: 'BackSocket',
    label: 'Back / Stowed',
    parentBone: 'mixamorig:Spine2',
    attachmentMode: 'socket',
    supportedGear: ['quiver', 'stowedBow', 'stowed2H', 'backpack'],
    gizmoColor: '#805AD5',
  },
  {
    name: 'BodySocket',
    label: 'Body / Chest',
    parentBone: 'mixamorig:Spine2',
    attachmentMode: 'both',
    supportedGear: ['body'],
    gizmoColor: '#48BB78',
  },
  {
    name: 'WaistSocket',
    label: 'Waist / Belt',
    parentBone: 'mixamorig:Hips',
    attachmentMode: 'both',
    supportedGear: ['belt', 'legs', 'sidearm'],
    gizmoColor: '#38A169',
  },
  {
    name: 'HandSocket.R',
    label: 'Main Hand (R)',
    parentBone: 'mixamorig:RightHand',
    attachmentMode: 'socket',
    supportedGear: ['sword', 'axe', 'mace', 'dagger', 'tool', 'potion'],
    gizmoColor: '#FC8181',
  },
  {
    name: 'HandSocket.L',
    label: 'Off Hand (L)',
    parentBone: 'mixamorig:LeftHand',
    attachmentMode: 'socket',
    supportedGear: ['bow', 'dualWield1H', 'torch', 'potion'],
    gizmoColor: '#63B3ED',
  },
  {
    name: 'ShieldSocket.L',
    label: 'Shield (L Forearm)',
    parentBone: 'mixamorig:LeftForeArm',
    attachmentMode: 'socket',
    supportedGear: ['shield'],
    gizmoColor: '#4FD1C5',
  },
  {
    name: 'BootSocket.L',
    label: 'Boot (L)',
    parentBone: 'mixamorig:LeftFoot',
    attachmentMode: 'both',
    supportedGear: ['boots'],
    gizmoColor: '#68D391',
  },
  {
    name: 'BootSocket.R',
    label: 'Boot (R)',
    parentBone: 'mixamorig:RightFoot',
    attachmentMode: 'both',
    supportedGear: ['boots'],
    gizmoColor: '#68D391',
  },
];

export const CHARACTER_BODY_REGIONS: readonly CharacterBodyRegionDefinition[] = [
  { regionId: 'head', meshName: 'BaseCharacter_Head', label: 'Head & Neck' },
  { regionId: 'torso', meshName: 'BaseCharacter_Torso', label: 'Torso & Arms' },
  { regionId: 'hands', meshName: 'BaseCharacter_Hands', label: 'Hands' },
  { regionId: 'pelvis', meshName: 'BaseCharacter_Pelvis', label: 'Pelvis Core' },
  {
    regionId: 'legs_default',
    meshName: 'BaseCharacter_Legs_Default',
    label: 'Default Subligaculum',
  },
  { regionId: 'upper_legs', meshName: 'BaseCharacter_UpperLegs', label: 'Thighs & Shins' },
  { regionId: 'feet', meshName: 'BaseCharacter_Feet', label: 'Feet & Ankles' },
];

export const CHARACTER_ASSETS: readonly AssetDefinition[] = [
  {
    key: DEFAULT_CHARACTER_ASSET_KEY,
    category: 'character',
    label: 'Base Character',
    description:
      'Sculpted 1.7m Mixamo-rigged base character with 7 cullable body regions, 12 canonical equipment sockets, modular hair/gear support, and Idle, Walk, Run, Punch, Sword, and Bow animations.',
    targetHeightMeters: 1.7,
    scaleArchetype: 'character_human',
    expectedAnimations: [
      'Idle',
      'Walk',
      'Run',
      'Attack_Punch_1',
      'Attack_Punch_2',
      'Attack_Sword_1',
      'Attack_Sword_2',
      'Attack_Bow_Shot',
      'Attack_Mage_1',
      'Attack_Mage_2',
      'Cast_Inferno_Ascension',
    ],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.4,
      targetHeightRatio: 0.52,
      pedestalSize: 1.2,
      showFacingArrow: true,
    },
    customizableMaterials: [
      {
        slotId: 'skin',
        label: 'Skin Tone',
        materialNames: ['Character_Skin'],
        defaultColor: DEFAULT_CHARACTER_SKIN_COLOR,
        presets: CHARACTER_SKIN_COLOR_PRESETS,
      },
      {
        slotId: 'subligaculum',
        label: 'Subligaculum',
        materialNames: ['Character_Cloth'],
        defaultColor: DEFAULT_SUBLIGACULUM_COLOR,
        presets: SUBLIGACULUM_COLOR_PRESETS,
      },
      {
        slotId: 'hair',
        label: 'Hair Color',
        materialNames: ['Character_Hair'],
        defaultColor: DEFAULT_CHARACTER_HAIR_COLOR,
        presets: CHARACTER_HAIR_COLOR_PRESETS,
      },
    ],
    sockets: CHARACTER_SOCKETS,
    bodyRegions: CHARACTER_BODY_REGIONS,
  },
];

export const NPC_ASSETS: readonly AssetDefinition[] = [
  {
    key: 'npc_tower_archer',
    category: 'npc',
    label: 'Tower Archer',
    description:
      'Garrisoned watchtower defender built on the 52-bone base character rig with fitted tunic, helm, quiver, and bow draw animations.',
    targetHeightMeters: 1.77,
    scaleArchetype: 'npc_humanoid',
    expectedAnimations: ['Idle', 'Attack_Bow_Shot'],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.5,
      targetHeightRatio: 0.52,
      pedestalSize: 1.25,
      showFacingArrow: true,
    },
  },
  {
    key: 'npc_raider_goblin',
    category: 'npc',
    label: 'Goblin Raider',
    description:
      'Fast low-poly horned raider with bronze cleaver built for swarming open mazes.',
    targetHeightMeters: 1.5,
    scaleArchetype: 'npc_humanoid',
    expectedAnimations: ['Idle', 'Run', 'Attack_1', 'Death'],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.2,
      targetHeightRatio: 0.5,
      pedestalSize: 1.2,
      showFacingArrow: true,
    },
  },
  {
    key: 'npc_siege_brute',
    category: 'npc',
    label: 'Siege Brute',
    description:
      'Armored battering-maul breacher with heavy shield built to smash gates and walls.',
    targetHeightMeters: 1.95,
    scaleArchetype: 'npc_humanoid',
    expectedAnimations: ['Idle', 'Run', 'Attack_1', 'Death'],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.8,
      targetHeightRatio: 0.52,
      pedestalSize: 1.35,
      showFacingArrow: true,
    },
  },
  {
    key: 'npc_minotaur_boss',
    category: 'npc',
    label: 'Minotaur Warlord',
    description:
      'Towering 2.9m horned boss with obsidian greataxe and Molten Seismic Slam special attack.',
    targetHeightMeters: 2.9,
    scaleArchetype: 'npc_boss',
    expectedAnimations: ['Idle', 'Run', 'Attack_1', 'Special_Attack', 'Death'],
    preloadInMatch: true,
    preview: {
      cameraDistance: 5.8,
      targetHeightRatio: 0.5,
      pedestalSize: 2.1,
      showFacingArrow: true,
    },
  },
];

export const ITEM_ASSETS: readonly AssetDefinition[] = [
  // Hairstyles & Facial Hair (share Character_Hair material)
  {
    key: 'hair_short_crop',
    category: 'item',
    label: 'Short Crop',
    description: 'Short cropped soldier hairstyle with subtle swept fringe.',
    targetHeightMeters: 0.2,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'HairSocket' },
    equipment: {
      slot: 'hair',
      mode: 'socket',
      socketName: 'HairSocket',
    },
  },
  {
    key: 'hair_swept_warrior',
    category: 'item',
    label: 'Swept Warrior',
    description: 'Medium swept-back medieval hair with layered side sweeps.',
    targetHeightMeters: 0.28,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'HairSocket' },
    equipment: {
      slot: 'hair',
      mode: 'socket',
      socketName: 'HairSocket',
    },
  },
  {
    key: 'hair_topknot',
    category: 'item',
    label: 'Warrior Topknot',
    description: 'Pulled-back hair gathered into a bound warrior topknot.',
    targetHeightMeters: 0.28,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'HairSocket' },
    equipment: {
      slot: 'hair',
      mode: 'socket',
      socketName: 'HairSocket',
    },
  },
  {
    key: 'facial_hair_moustache',
    category: 'item',
    label: 'Moustache',
    description: 'Sculpted medieval handlebar moustache synced with hair color.',
    targetHeightMeters: 0.06,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'FacialHairSocket' },
    equipment: {
      slot: 'facialHair',
      mode: 'socket',
      socketName: 'FacialHairSocket',
    },
  },
  // Rigid Socket Gear & Weapons
  {
    key: 'gear_helm_iron',
    category: 'item',
    label: 'Iron Nasal Helm',
    description: 'Burnished iron medieval helm with riveted brow band and nose guard.',
    targetHeightMeters: 0.28,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'HelmSocket' },
    equipment: {
      slot: 'helm',
      mode: 'socket',
      socketName: 'HelmSocket',
      hidesSlots: ['hair'],
    },
  },
  {
    key: 'gear_cape_cloak',
    category: 'item',
    label: 'Traveler Cape',
    description: 'Shoulder-clasped crimson wool cloak draped clear of the upper back.',
    targetHeightMeters: 0.92,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'CapeSocket' },
    equipment: {
      slot: 'cape',
      mode: 'socket',
      socketName: 'CapeSocket',
    },
  },
  {
    key: 'gear_belt_leather',
    category: 'item',
    label: 'Leather Belt',
    description: 'Weathered leather waist belt with bronze buckle and side pouch.',
    targetHeightMeters: 0.14,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'WaistSocket' },
    equipment: {
      slot: 'belt',
      mode: 'socket',
      socketName: 'WaistSocket',
    },
  },
  {
    key: 'weapon_sword_iron',
    category: 'item',
    label: 'Iron Arming Sword',
    description: 'One-handed iron medieval sword with crossguard, leather grip, and pommel.',
    targetHeightMeters: 0.95,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'HandSocket.R' },
    equipment: {
      slot: 'mainHand',
      mode: 'socket',
      socketName: 'HandSocket.R',
    },
  },
  {
    key: 'weapon_bow_wood',
    category: 'item',
    label: 'Ashwood Bow',
    description: 'Curved ashwood recurve bow with wrapped leather grip and taut bowstring.',
    targetHeightMeters: 1.15,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'HandSocket.L' },
    equipment: {
      slot: 'offHand',
      mode: 'socket',
      socketName: 'HandSocket.L',
    },
  },
  {
    key: 'weapon_bow_fire',
    category: 'item',
    label: 'Ember Recurve Bow',
    description:
      'Charred recurve bow inlaid with molten embers that ignites nocked arrows and fires explosive fire arrows.',
    targetHeightMeters: 1.16,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    itemAttachment: { socketName: 'HandSocket.L' },
    equipment: {
      slot: 'offHand',
      mode: 'socket',
      socketName: 'HandSocket.L',
    },
  },
  // Shared-Skeleton Skinned Armor (zero z-fighting via body-region culling)
  {
    key: 'gear_body_tunic',
    category: 'item',
    label: 'Quilted Tunic',
    description: 'Medieval linen/leather tunic with cuffed sleeves that hides the torso mesh.',
    targetHeightMeters: 0.62,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    equipment: {
      slot: 'body',
      mode: 'skinned',
      hidesBodyRegions: ['torso'],
    },
  },
  {
    key: 'gear_legs_trousers',
    category: 'item',
    label: 'Woven Trousers',
    description:
      'Fitted medieval trousers that replace the default subligaculum and hide pelvis/leg skin.',
    targetHeightMeters: 0.85,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    equipment: {
      slot: 'legs',
      mode: 'skinned',
      hidesBodyRegions: ['legs_default', 'pelvis', 'upper_legs'],
    },
  },
  {
    key: 'gear_boots_leather',
    category: 'item',
    label: 'Leather Boots',
    description: 'Cuffed leather boots covering ankles, feet, and toes.',
    targetHeightMeters: 0.24,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    equipment: {
      slot: 'boots',
      mode: 'skinned',
      hidesBodyRegions: ['feet'],
    },
  },
  {
    key: 'gear_gloves_leather',
    category: 'item',
    label: 'Leather Gloves',
    description: 'Cuffed leather gauntlets weighted to hand and finger bones for clean fists.',
    targetHeightMeters: 0.22,
    scaleArchetype: 'item_handheld',
    expectedAnimations: [],
    preloadInMatch: true,
    equipment: {
      slot: 'gloves',
      mode: 'skinned',
      hidesBodyRegions: ['hands'],
    },
  },
];

export const STRUCTURE_ASSETS: readonly AssetDefinition[] = [
  {
    key: 'wood_wall_straight',
    category: 'structure',
    label: 'Wood Wall (Straight)',
    description: '1m wooden palisade wall bay sliced from the Meshy palisade kit.',
    targetHeightMeters: 1.9,
    scaleArchetype: 'wall_palisade',
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 3.0,
      targetHeightRatio: 0.5,
      pedestalSize: 1.4,
      showFacingArrow: false,
    },
  },
  {
    key: 'wood_wall_arm',
    category: 'structure',
    label: 'Wood Wall (Arm)',
    description: '0.5m wooden palisade connector arm used for corners, tees, crosses, and ends.',
    targetHeightMeters: 1.9,
    scaleArchetype: 'wall_palisade',
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 2.6,
      targetHeightRatio: 0.5,
      pedestalSize: 1.0,
      showFacingArrow: false,
    },
  },
  {
    key: 'wood_wall_post',
    category: 'structure',
    label: 'Wood Wall (Post)',
    description: 'Stout wooden corner stake anchoring palisade wall junctions and endpoints.',
    targetHeightMeters: 2.05,
    scaleArchetype: 'wall_palisade',
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 2.8,
      targetHeightRatio: 0.5,
      pedestalSize: 1.0,
      showFacingArrow: false,
    },
  },
  {
    key: 'wood_tower',
    category: 'structure',
    label: 'Wood Tower',
    description: '3×3 wooden watchtower with front ladder and spiked parapet.',
    targetHeightMeters: 5.5,
    scaleArchetype: 'tower_watch',
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 8.8,
      targetHeightRatio: 0.48,
      pedestalSize: 3.6,
      showFacingArrow: true,
    },
  },
  {
    key: 'wood_gate',
    category: 'structure',
    label: 'Wood Gate',
    description:
      '2×1 wooden palisade gate with interactive hinged double doors that snap seamlessly between wood walls.',
    targetHeightMeters: 2.5,
    scaleArchetype: 'gatehouse',
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 4.5,
      targetHeightRatio: 0.5,
      pedestalSize: 2.2,
      showFacingArrow: true,
    },
  },
  {
    key: 'medieval_keep',
    category: 'structure',
    label: 'Medieval Keep',
    description:
      '3×3 limestone-and-timber citadel centerpiece defended by players in Survivor mode.',
    targetHeightMeters: 4.49,
    scaleArchetype: 'building_1_story',
    expectedAnimations: [],
    preloadInMatch: true,
    preview: {
      cameraDistance: 7.4,
      targetHeightRatio: 0.48,
      pedestalSize: 3.6,
      showFacingArrow: true,
    },
  },
];

export const MAP_ASSETS: readonly AssetDefinition[] = [
  {
    key: 'tree_olive',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Olive Tree',
    description: 'Low-poly Mediterranean olive tree with gnarled trunk and layered olive foliage.',
    targetHeightMeters: 4.8,
    scaleArchetype: 'tree_standard',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 8.5,
      targetHeightRatio: 0.48,
      pedestalSize: 2.6,
      showFacingArrow: false,
    },
  },
  {
    key: 'tree_pine',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Mediterranean Pine',
    description: 'Tall tapered low-poly pine/cypress tree for wilderness groves and treelines.',
    targetHeightMeters: 5.6,
    scaleArchetype: 'tree_standard',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 9.2,
      targetHeightRatio: 0.48,
      pedestalSize: 2.4,
      showFacingArrow: false,
    },
  },
  {
    key: 'tree_stump',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Tree Stump',
    description: 'Depleted timber node stump with flared roots and exposed heartwood.',
    targetHeightMeters: 0.65,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 2.6,
      targetHeightRatio: 0.48,
      pedestalSize: 1.4,
      showFacingArrow: false,
    },
  },
  {
    key: 'rock_boulder',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Limestone Boulder',
    description: 'Faceted low-poly limestone boulder cluster serving as harvestable stone.',
    targetHeightMeters: 1.5,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 4.0,
      targetHeightRatio: 0.48,
      pedestalSize: 2.2,
      showFacingArrow: false,
    },
  },
  {
    key: 'stone_rubble',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Stone Rubble',
    description: 'Depleted stone node consisting of low fractured limestone chunks.',
    targetHeightMeters: 0.35,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 2.8,
      targetHeightRatio: 0.46,
      pedestalSize: 1.8,
      showFacingArrow: false,
    },
  },
  {
    key: 'olive_shrub',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Olive Shrub',
    description: 'Non-blocking low-poly Mediterranean scrub bush for meadow detail.',
    targetHeightMeters: 0.65,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 2.8,
      targetHeightRatio: 0.48,
      pedestalSize: 1.5,
      showFacingArrow: false,
    },
  },
  {
    key: 'grass_tuft',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Grass Tuft',
    description: 'Low faceted meadow grass tuft accent placed over blended terrain.',
    targetHeightMeters: 0.35,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 2.2,
      targetHeightRatio: 0.46,
      pedestalSize: 1.2,
      showFacingArrow: false,
    },
  },
  {
    key: 'stone_path_slab',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Stone Path Slab',
    description: 'Flat weathered limestone stepping-stone cluster flush at ground level.',
    targetHeightMeters: 0.05,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 2.8,
      targetHeightRatio: 0.45,
      pedestalSize: 1.8,
      showFacingArrow: false,
    },
  },
  {
    key: 'ruin_pillar',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Ruin Pillar',
    description: 'Weathered broken Doric limestone column marking the central clearing.',
    targetHeightMeters: 2.9,
    scaleArchetype: 'wall_fortified',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 5.5,
      targetHeightRatio: 0.48,
      pedestalSize: 1.8,
      showFacingArrow: false,
    },
  },
  {
    key: 'border_cliff',
    category: 'map',
    packId: 'greek_wilderness',
    label: 'Border Cliff',
    description: '4m straight-ended perimeter limestone cliff segment sealing the map edge.',
    targetHeightMeters: 2.6,
    scaleArchetype: 'wall_fortified',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 7.5,
      targetHeightRatio: 0.48,
      pedestalSize: 4.5,
      showFacingArrow: false,
    },
  },
  {
    key: 'duel_island_base',
    category: 'map',
    packId: 'duel_arena',
    label: 'Floating Duel Island Base',
    description:
      'Modular faceted low-poly limestone floating island underside with flat Y=0 deck cornice, crags, and trailing roots.',
    targetHeightMeters: 10.0,
    scaleArchetype: 'wall_fortified',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 30,
      targetHeightRatio: 0.5,
      pedestalSize: 22,
      showFacingArrow: false,
    },
  },
  {
    key: 'duel_pillar_banner',
    category: 'map',
    packId: 'duel_arena',
    label: 'Bannered Doric Pillar',
    description:
      'Tall fluted Doric limestone column with bronze spear finial and wind-animated crimson sun-crest banner.',
    targetHeightMeters: 4.2,
    scaleArchetype: 'wall_fortified',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 7.5,
      targetHeightRatio: 0.5,
      pedestalSize: 2.2,
      showFacingArrow: true,
    },
  },
  {
    key: 'duel_pillar_broken',
    category: 'map',
    packId: 'duel_arena',
    label: 'Broken Duel Column',
    description:
      'Sheared fluted Doric limestone column with fallen base drum fragment providing tactical cover.',
    targetHeightMeters: 2.0,
    scaleArchetype: 'wall_fortified',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 4.5,
      targetHeightRatio: 0.48,
      pedestalSize: 1.8,
      showFacingArrow: false,
    },
  },
  {
    key: 'duel_crystal_pedestal',
    category: 'map',
    packId: 'duel_arena',
    label: 'Crystal Pedestal',
    description:
      'Sculpted limestone pedestal brazier crowned with a pulsing emissive crystal orb for selective HDR bloom.',
    targetHeightMeters: 1.65,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 3.8,
      targetHeightRatio: 0.5,
      pedestalSize: 1.6,
      showFacingArrow: false,
    },
  },
  {
    key: 'duel_curb_arc',
    category: 'map',
    packId: 'duel_arena',
    label: 'Arena Curb Wall',
    description:
      'Low carved limestone perimeter parapet segment that frames quadrant rims between ring-out openings.',
    targetHeightMeters: 0.58,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 4.2,
      targetHeightRatio: 0.48,
      pedestalSize: 3.5,
      showFacingArrow: false,
    },
  },
  {
    key: 'duel_stair_threshold',
    category: 'map',
    packId: 'duel_arena',
    label: 'Ring-Out Threshold',
    description:
      'Low-profile stepped limestone ledge framing the open N/S/E/W ring-out drop zones.',
    targetHeightMeters: 0.12,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 4.2,
      targetHeightRatio: 0.45,
      pedestalSize: 3.2,
      showFacingArrow: false,
    },
  },
  {
    key: 'duel_cliff_banner',
    category: 'map',
    packId: 'duel_arena',
    label: 'Cliff Tapestry Banner',
    description:
      'Notched crimson and gold banner draped along the floating island cliff face with GPU wind flutter.',
    targetHeightMeters: 2.2,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 4.5,
      targetHeightRatio: 0.5,
      pedestalSize: 1.6,
      showFacingArrow: true,
    },
  },
  {
    key: 'duel_moss_edge_cluster',
    category: 'map',
    packId: 'duel_arena',
    label: 'Overhanging Moss & Vines',
    description:
      'Low-poly olive turf cushions and trailing vines draping over the floating island limestone cornice.',
    targetHeightMeters: 1.8,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 4.5,
      targetHeightRatio: 0.5,
      pedestalSize: 2.4,
      showFacingArrow: false,
    },
  },
  {
    key: 'duel_floating_shard',
    category: 'map',
    packId: 'duel_arena',
    label: 'Floating Island Shard',
    description:
      'Faceted limestone boulder with olive moss cap rendered via GPU-shader instanced orbiting halo.',
    targetHeightMeters: 1.4,
    scaleArchetype: 'prop_waist',
    expectedAnimations: [],
    preloadInMatch: false,
    preview: {
      cameraDistance: 3.6,
      targetHeightRatio: 0.5,
      pedestalSize: 1.8,
      showFacingArrow: false,
    },
  },
];

export const ASSET_CATALOG: readonly AssetDefinition[] = [
  ...CHARACTER_ASSETS,
  ...NPC_ASSETS,
  ...ITEM_ASSETS,
  ...STRUCTURE_ASSETS,
  ...MAP_ASSETS,
];

export const ASSET_REGISTRY: Readonly<Record<string, AssetDefinition>> =
  Object.fromEntries(ASSET_CATALOG.map((asset) => [asset.key, asset]));

/**
 * Logical asset keys required before entering a live Palisade match.
 * Adding an NPC, item, or structure with `preloadInMatch: true` automatically
 * includes it in the lobby warm-up and pre-match loading gate.
 */
export const MATCH_PRELOAD_ASSET_KEYS: readonly string[] = ASSET_CATALOG.filter(
  (asset) => asset.preloadInMatch
).map((asset) => asset.key);

export function getAssetDefinition(key: string): AssetDefinition | undefined {
  return Object.prototype.hasOwnProperty.call(ASSET_REGISTRY, key)
    ? ASSET_REGISTRY[key]
    : undefined;
}

export function getAssetsByCategory(
  category: AssetCategory
): readonly AssetDefinition[] {
  return ASSET_CATALOG.filter((asset) => asset.category === category);
}

export function getItemsByEquipmentSlot(
  slot: EquipmentSlotId
): readonly AssetDefinition[] {
  return ITEM_ASSETS.filter((asset) => asset.equipment?.slot === slot);
}

export function getDefaultMaterialColors(
  asset: AssetDefinition | undefined
): Record<string, string> {
  const defaults: Record<string, string> = {};
  for (const slot of asset?.customizableMaterials ?? []) {
    for (const materialName of slot.materialNames) {
      defaults[materialName] = slot.defaultColor;
    }
  }
  return defaults;
}

/**
 * Resolves logical customization slot colors (e.g. `{ skin, subligaculum, hair }`) into
 * a GLTF material-name color override map for the given asset definition.
 */
export function resolveSlotMaterialColors(
  asset: AssetDefinition | undefined,
  slotColors: Readonly<Record<string, string | undefined>>,
  baseMaterialColors?: Readonly<Record<string, string>>
): Record<string, string> {
  const resolved: Record<string, string> = {
    ...getDefaultMaterialColors(asset),
    ...baseMaterialColors,
  };
  for (const slot of asset?.customizableMaterials ?? []) {
    const color = slotColors[slot.slotId];
    if (color !== undefined) {
      for (const materialName of slot.materialNames) {
        resolved[materialName] = color;
      }
    }
  }
  return resolved;
}

export function isKnownAssetKey(key: unknown): key is string {
  return (
    typeof key === 'string' &&
    Object.prototype.hasOwnProperty.call(ASSET_REGISTRY, key)
  );
}
