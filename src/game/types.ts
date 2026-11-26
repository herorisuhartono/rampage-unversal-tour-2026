export type MonsterId = 'george' | 'lizzie' | 'ralph' | 'boris' | 'curtis' | 'ruby';

export type GameMode = 'solo' | 'local2p' | 'online';

export type MatchType = 'tour' | 'blitz' | 'grudge';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type MonsterModelStyle = 'classic' | 'mecha' | 'pixel' | 'neon';

export type BuildingModelTheme = 'city' | 'brick' | 'glass' | 'neon' | 'titanium' | 'sandstone';

export type BuildingHeightPreset = 'standard' | 'skyscrapers' | 'lowrise';

export type GamePhase = 'title' | 'playing' | 'paused' | 'victory' | 'gameover';

export interface GameRulesConfig {
  matchType: MatchType;
  difficulty: Difficulty;
  damageFriends: boolean;
  buildingTheme: BuildingModelTheme;
  buildingHeight: BuildingHeightPreset;
}

export interface MonsterDef {
  id: MonsterId;
  name: string;
  species: string;
  specialName: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  speed: number;
  jumpForce: number;
  punchDamage: number;
  climbSpeed: number;
  maxHp: number;
}

export interface PlayerInput {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jumpPressed: boolean;
  jumpHeld: boolean;
  attackPressed: boolean;
  specialPressed: boolean;
}

export interface PlayerState {
  id: string;
  slot: number; // 0, 1, 2
  name: string;
  monsterId: MonsterId;
  modelStyle: MonsterModelStyle;
  customColor?: string;
  x: number;
  y: number; // feet position
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  ghostHp: number;
  rage: number; // 0..100
  score: number;
  combo: number;
  comboTimer: number;
  buildingsSmashed: number;
  enemiesDefeated: number;
  damageTaken: number;
  onGround: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  attackBufferTimer: number;
  climbingBuildingId: string | null;
  attackPhase: 'idle' | 'windup' | 'active' | 'recovery';
  attackTimer: number;
  attackKind: 'punch' | 'stomp' | 'special';
  specialFxTimer: number;
  invulnTimer: number;
  hitFlashTimer: number;
  stunTimer: number;
  scaleX: number;
  scaleY: number;
  gaitPhase: number;
  alive: boolean;
  respawnTimer: number;
}

export type CellContent =
  | 'empty'
  | 'office'
  | 'diner'
  | 'lab'
  | 'burger'
  | 'steak'
  | 'rage'
  | 'gold'
  | 'trap'
  | 'cage';

export interface BuildingCell {
  row: number; // 0 = ground floor, higher = upper floors
  col: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  content: CellContent;
  hitFlashTimer: number;
}

export type BuildingStyle = 'brick' | 'glass' | 'neon' | 'sandstone' | 'titanium';

export interface Building {
  id: string;
  x: number;
  width: number;
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  style: BuildingStyle;
  accentColor: string;
  baseColor: string;
  signText?: string;
  isLabTarget?: boolean;
  cells: BuildingCell[];
  collapsing: boolean;
  collapseOffsetY: number;
  collapseSpeed: number;
  collapsed: boolean;
  totalCells: number;
  destroyedCells: number;
}

export type EnemyKind = 'tank' | 'chopper' | 'trooper' | 'ufo';

export interface Enemy {
  id: string;
  kind: EnemyKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  width: number;
  height: number;
  facing: 1 | -1;
  hp: number;
  maxHp: number;
  state: 'patrol' | 'telegraph' | 'attack' | 'cooldown' | 'dying';
  stateTimer: number;
  hitFlashTimer: number;
  hasToken: boolean;
  targetPlayerId: string | null;
  spinAngle: number;
  points: number;
}

export interface Civilian {
  id: string;
  x: number;
  y: number;
  vx: number;
  facing: 1 | -1;
  kind: 'citizen' | 'technician';
  life: number;
  panicPhase: number;
}

export interface Projectile {
  id: string;
  kind: 'shell' | 'rocket' | 'rpg' | 'beam';
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  life: number;
  fromEnemyId: string;
}

export type PickupKind = 'burger' | 'steak' | 'rage' | 'gold' | 'ally_cage';

export interface Pickup {
  id: string;
  kind: PickupKind;
  x: number;
  y: number;
  vy: number;
  life: number;
  bobPhase: number;
}

export type SimEventType =
  | 'punch_hit'
  | 'building_hit'
  | 'building_collapse'
  | 'stomp_land'
  | 'special_cast'
  | 'jump'
  | 'enemy_hit'
  | 'enemy_ko'
  | 'player_hurt'
  | 'pickup'
  | 'cage_rescue'
  | 'technician_chomp'
  | 'trap_zap'
  | 'stage_clear'
  | 'game_over';

export interface SimEvent {
  type: SimEventType;
  x: number;
  y: number;
  intensity?: number;
  color?: string;
  text?: string;
  playerId?: string;
}

export interface CityConfig {
  id: string;
  index: number;
  name: string;
  subtitle: string;
  newsHeadline: string;
  newsBody: string;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  skylineFar: string;
  skylineMid: string;
  streetColor: string;
  accentColor: string;
  spawnIntervalBase: number;
  maxEnemiesBase: number;
  buildingSpecs: Array<{
    x: number;
    cols: number;
    rows: number;
    style: BuildingStyle;
    accentColor: string;
    baseColor: string;
    signText?: string;
    hasCage?: boolean;
  }>;
  allowedEnemies: EnemyKind[];
}

export interface WorldState {
  stageIndex: number;
  city: CityConfig;
  rules: GameRulesConfig;
  width: number;
  height: number;
  groundY: number;
  elapsedTime: number;
  timeRemaining: number | null; // used in Blitz mode
  newsTimer: number; // non-blocking breaking news ticker timer
  players: PlayerState[];
  buildings: Building[];
  enemies: Enemy[];
  civilians: Civilian[];
  projectiles: Projectile[];
  pickups: Pickup[];
  events: SimEvent[];
  destructionPct: number;
  spawnTimer: number;
  attackTokensUsed: number;
  maxAttackTokens: number;
  winnerPlayerId: string | null;
  status: 'playing' | 'victory' | 'gameover';
  statusTimer: number;
  nextEntityId: number;
}

export interface RunSummary {
  status: 'victory' | 'gameover';
  matchType: MatchType;
  stageIndex: number;
  cityName: string;
  destructionPct: number;
  clearTime: number;
  totalScore: number;
  bestScore: number;
  buildingsSmashed: number;
  enemiesDefeated: number;
  winnerName?: string;
  playerScores: Array<{
    id: string;
    name: string;
    monsterId: MonsterId;
    score: number;
    hp: number;
    maxHp: number;
  }>;
}

export interface LobbyPlayerInfo {
  clientId: string;
  name: string;
  monsterId: MonsterId;
  modelStyle?: MonsterModelStyle;
  customColor?: string;
  slot: number;
  ready: boolean;
}

export interface RoomStatePayload {
  roomCode: string;
  hostId: string;
  stageIndex: number;
  rules: GameRulesConfig;
  phase: 'lobby' | 'playing' | 'paused' | 'victory' | 'gameover';
  players: LobbyPlayerInfo[];
}

export type ClientWsMessage =
  | {
      type: 'create_room';
      name: string;
      monsterId: MonsterId;
      modelStyle?: MonsterModelStyle;
      customColor?: string;
      stageIndex: number;
      rules?: GameRulesConfig;
    }
  | {
      type: 'join_room';
      roomCode: string;
      name: string;
      monsterId: MonsterId;
      modelStyle?: MonsterModelStyle;
      customColor?: string;
    }
  | {
      type: 'update_lobby';
      monsterId?: MonsterId;
      modelStyle?: MonsterModelStyle;
      customColor?: string;
      stageIndex?: number;
      rules?: GameRulesConfig;
      ready?: boolean;
    }
  | { type: 'start_match' }
  | { type: 'input'; input: PlayerInput }
  | { type: 'pause_toggle' }
  | { type: 'restart_stage'; stageIndex?: number }
  | { type: 'leave_room' };

export type ServerWsMessage =
  | { type: 'welcome'; clientId: string }
  | { type: 'room_state'; room: RoomStatePayload }
  | { type: 'world_snapshot'; world: WorldState }
  | { type: 'error'; message: string };
