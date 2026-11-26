import type {
  BuildingHeightPreset,
  BuildingModelTheme,
  GameRulesConfig,
  MonsterDef,
  MonsterId,
  MonsterModelStyle,
  PlayerInput,
} from './types';

export const WORLD_WIDTH = 1760;
export const WORLD_HEIGHT = 760;
export const GROUND_Y = 656;
export const GRAVITY = 1580;

export const CELL_W = 48;
export const CELL_H = 44;

export const COYOTE_TIME = 0.11;
export const JUMP_BUFFER_TIME = 0.13;
export const ATTACK_BUFFER_TIME = 0.12;
export const COMBO_WINDOW = 3.2;
export const BLITZ_DURATION_SEC = 60;

export const DEFAULT_RULES: GameRulesConfig = {
  matchType: 'tour',
  difficulty: 'medium',
  damageFriends: false,
  buildingTheme: 'city',
  buildingHeight: 'standard',
};

export const MONSTER_MODEL_OPTIONS: Array<{
  id: MonsterModelStyle;
  label: string;
  detail: string;
}> = [
  { id: 'classic', label: 'Classic Kaiju', detail: 'Original comic silhouette' },
  { id: 'mecha', label: 'Mecha Cyber', detail: 'Steel armor & visor core' },
  { id: 'pixel', label: 'Retro 8-Bit', detail: 'Chunky arcade pixel form' },
  { id: 'neon', label: 'Bio-Mutant', detail: 'Luminous energy outline' },
];

export const MONSTER_COLOR_SWATCHES: Array<{ label: string; color: string }> = [
  { label: 'Default', color: '' },
  { label: 'Crimson', color: '#dc2626' },
  { label: 'Cobalt', color: '#2563eb' },
  { label: 'Toxic', color: '#65a30d' },
  { label: 'Violet', color: '#7c3aed' },
  { label: 'Amber', color: '#d97706' },
  { label: 'Obsidian', color: '#334155' },
];

export const BUILDING_MODEL_OPTIONS: Array<{
  id: BuildingModelTheme;
  label: string;
  baseColor: string;
  accentColor: string;
}> = [
  { id: 'city', label: 'City Mix', baseColor: '#475569', accentColor: '#f59e0b' },
  { id: 'brick', label: 'Brick Downtown', baseColor: '#7c3f34', accentColor: '#fbbf24' },
  { id: 'glass', label: 'Glass Towers', baseColor: '#1e3a5f', accentColor: '#38bdf8' },
  { id: 'neon', label: 'Neon Cyber', baseColor: '#261e47', accentColor: '#f43f5e' },
  { id: 'titanium', label: 'Steel Fortress', baseColor: '#334155', accentColor: '#a3e635' },
  { id: 'sandstone', label: 'Historic Stone', baseColor: '#7a6354', accentColor: '#fde047' },
];

export const BUILDING_HEIGHT_OPTIONS: Array<{
  id: BuildingHeightPreset;
  label: string;
}> = [
  { id: 'lowrise', label: 'Low-Rise' },
  { id: 'standard', label: 'Standard' },
  { id: 'skyscrapers', label: 'Skyscrapers' },
];

export const MONSTER_ROSTER: Record<MonsterId, MonsterDef> = {
  george: {
    id: 'george',
    name: 'GEORGE-X',
    species: 'Titan Ape',
    specialName: 'Seismic Slam',
    primaryColor: '#7c4a2d',
    secondaryColor: '#d6a57a',
    accentColor: '#f59e0b',
    speed: 285,
    jumpForce: 680,
    punchDamage: 34,
    climbSpeed: 210,
    maxHp: 120,
  },
  lizzie: {
    id: 'lizzie',
    name: 'LIZZIE-Z',
    species: 'Neon Kaiju',
    specialName: 'Plasma Belch',
    primaryColor: '#15803d',
    secondaryColor: '#bef264',
    accentColor: '#22d3ee',
    speed: 320,
    jumpForce: 710,
    punchDamage: 28,
    climbSpeed: 245,
    maxHp: 105,
  },
  ralph: {
    id: 'ralph',
    name: 'RALPH-W',
    species: 'Cyber Wolf',
    specialName: 'Sonic Howl',
    primaryColor: '#475569',
    secondaryColor: '#cbd5e1',
    accentColor: '#ef4444',
    speed: 335,
    jumpForce: 735,
    punchDamage: 29,
    climbSpeed: 235,
    maxHp: 105,
  },
  boris: {
    id: 'boris',
    name: 'BORIS-7',
    species: 'Star Cyclops',
    specialName: 'Omega Beam',
    primaryColor: '#6d28d9',
    secondaryColor: '#c4b5fd',
    accentColor: '#fb7185',
    speed: 265,
    jumpForce: 660,
    punchDamage: 38,
    climbSpeed: 195,
    maxHp: 135,
  },
  curtis: {
    id: 'curtis',
    name: 'CURTIS-C',
    species: 'Bio Beetle',
    specialName: 'Acid Swarm',
    primaryColor: '#0e7490',
    secondaryColor: '#67e8f9',
    accentColor: '#a3e635',
    speed: 305,
    jumpForce: 720,
    punchDamage: 31,
    climbSpeed: 255,
    maxHp: 115,
  },
  ruby: {
    id: 'ruby',
    name: 'RUBY-R',
    species: 'Iron Lobster',
    specialName: 'Tidal Claw',
    primaryColor: '#b91c1c',
    secondaryColor: '#fca5a5',
    accentColor: '#fbbf24',
    speed: 275,
    jumpForce: 675,
    punchDamage: 36,
    climbSpeed: 215,
    maxHp: 130,
  },
};

export const MONSTER_LIST: MonsterDef[] = [
  MONSTER_ROSTER.george,
  MONSTER_ROSTER.lizzie,
  MONSTER_ROSTER.ralph,
  MONSTER_ROSTER.boris,
  MONSTER_ROSTER.curtis,
  MONSTER_ROSTER.ruby,
];

export const EMPTY_INPUT: PlayerInput = {
  left: false,
  right: false,
  up: false,
  down: false,
  jumpPressed: false,
  jumpHeld: false,
  attackPressed: false,
  specialPressed: false,
};
