import {
  ATTACK_BUFFER_TIME,
  BLITZ_DURATION_SEC,
  BUILDING_MODEL_OPTIONS,
  CELL_H,
  CELL_W,
  COMBO_WINDOW,
  COYOTE_TIME,
  DEFAULT_RULES,
  EMPTY_INPUT,
  GRAVITY,
  GROUND_Y,
  JUMP_BUFFER_TIME,
  MONSTER_ROSTER,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './constants';
import { CITIES } from './levels';
import {
  calculateCityDestructionPct,
  checkAllBuildingsCleared,
  checkGrudgeMatchWinner,
  computeComboMultiplier,
  computeDifficultyScale,
  shouldBuildingCollapse,
} from './rules';
import type {
  Building,
  BuildingCell,
  CellContent,
  Enemy,
  EnemyKind,
  GameRulesConfig,
  MonsterId,
  MonsterModelStyle,
  PickupKind,
  PlayerInput,
  PlayerState,
  WorldState,
} from './types';

export interface PlayerSeed {
  id: string;
  slot: number;
  name: string;
  monsterId: MonsterId;
  modelStyle?: MonsterModelStyle;
  customColor?: string;
}

function nextId(world: WorldState, prefix: string): string {
  world.nextEntityId += 1;
  return `${prefix}_${world.nextEntityId}`;
}

function deterministicRoll(seed: number): number {
  const x = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function pickCellContent(
  stageIdx: number,
  buildingIdx: number,
  row: number,
  col: number,
  style: string
): CellContent {
  const r = deterministicRoll(stageIdx * 997 + buildingIdx * 131 + row * 37 + col * 17);
  if (r < 0.09) return 'burger';
  if (r < 0.14) return 'steak';
  if (r < 0.21) return 'rage';
  if (r < 0.29) return 'gold';
  if (r < 0.34 && row > 0) return 'trap';
  if (style === 'neon' && r < 0.65) return 'diner';
  if (style === 'titanium' && r < 0.65) return 'lab';
  return r < 0.72 ? 'office' : 'empty';
}

export function createBuildingFromSpec(
  spec: {
    x: number;
    cols: number;
    rows: number;
    style: Building['style'];
    accentColor: string;
    baseColor: string;
    signText?: string;
    hasCage?: boolean;
  },
  stageIndex: number,
  buildingIdx: number,
  rules?: Partial<GameRulesConfig>
): Building {
  const theme = rules?.buildingTheme ?? 'city';
  const heightPreset = rules?.buildingHeight ?? 'standard';
  const resolvedStyle: Building['style'] =
    theme === 'city' ? spec.style : theme;
  const themePalette =
    theme === 'city'
      ? null
      : BUILDING_MODEL_OPTIONS.find((opt) => opt.id === theme) ?? null;
  const resolvedBase = themePalette ? themePalette.baseColor : spec.baseColor;
  const resolvedAccent = themePalette ? themePalette.accentColor : spec.accentColor;

  const rowDelta =
    heightPreset === 'skyscrapers' ? 2 : heightPreset === 'lowrise' ? -2 : 0;
  const resolvedRows = Math.max(3, Math.min(10, spec.rows + rowDelta));

  const cells: BuildingCell[] = [];
  const baseHp = 45 + stageIndex * 10;
  const cageRow = Math.max(1, resolvedRows - 2);
  const cageCol = Math.floor(spec.cols / 2);
  for (let row = 0; row < resolvedRows; row += 1) {
    for (let col = 0; col < spec.cols; col += 1) {
      const isCage = Boolean(spec.hasCage && row === cageRow && col === cageCol);
      cells.push({
        row,
        col,
        hp: isCage ? baseHp + 15 : baseHp,
        maxHp: isCage ? baseHp + 15 : baseHp,
        destroyed: false,
        content: isCage ? 'cage' : pickCellContent(stageIndex, buildingIdx, row, col, resolvedStyle),
        hitFlashTimer: 0,
      });
    }
  }
  return {
    id: `bld_${stageIndex}_${buildingIdx}`,
    x: spec.x,
    width: spec.cols * CELL_W,
    cols: spec.cols,
    rows: resolvedRows,
    cellW: CELL_W,
    cellH: CELL_H,
    style: resolvedStyle,
    accentColor: resolvedAccent,
    baseColor: resolvedBase,
    signText: spec.signText,
    isLabTarget: Boolean(spec.hasCage),
    cells,
    collapsing: false,
    collapseOffsetY: 0,
    collapseSpeed: 0,
    collapsed: false,
    totalCells: cells.length,
    destroyedCells: 0,
  };
}

export function createPlayer(seed: PlayerSeed, totalPlayers: number): PlayerState {
  const def = MONSTER_ROSTER[seed.monsterId];
  const spread = totalPlayers === 1 ? 0 : (seed.slot - (totalPlayers - 1) / 2) * 140;
  const spawnX = WORLD_WIDTH * 0.5 + spread;
  return {
    id: seed.id,
    slot: seed.slot,
    name: seed.name,
    monsterId: seed.monsterId,
    modelStyle: seed.modelStyle ?? 'classic',
    customColor: seed.customColor || undefined,
    x: spawnX,
    y: GROUND_Y,
    vx: 0,
    vy: 0,
    width: 62,
    height: 88,
    facing: seed.slot % 2 === 0 ? 1 : -1,
    hp: def.maxHp,
    maxHp: def.maxHp,
    ghostHp: def.maxHp,
    rage: 25,
    score: 0,
    combo: 0,
    comboTimer: 0,
    buildingsSmashed: 0,
    enemiesDefeated: 0,
    damageTaken: 0,
    onGround: true,
    coyoteTimer: COYOTE_TIME,
    jumpBufferTimer: 0,
    attackBufferTimer: 0,
    climbingBuildingId: null,
    attackPhase: 'idle',
    attackTimer: 0,
    attackKind: 'punch',
    specialFxTimer: 0,
    invulnTimer: 0,
    hitFlashTimer: 0,
    stunTimer: 0,
    scaleX: 1,
    scaleY: 1,
    gaitPhase: 0,
    alive: true,
    respawnTimer: 0,
  };
}

export function createWorldState(
  stageIndex: number,
  playerSeeds: PlayerSeed[],
  carryScores?: Record<string, number>,
  rulesConfig?: Partial<GameRulesConfig>
): WorldState {
  const clampedIdx = Math.max(0, Math.min(CITIES.length - 1, stageIndex));
  const city = CITIES[clampedIdx];
  const rules: GameRulesConfig = {
    ...DEFAULT_RULES,
    ...rulesConfig,
  };
  const buildings = city.buildingSpecs.map((spec, idx) =>
    createBuildingFromSpec(spec, clampedIdx, idx, rules)
  );
  const players = playerSeeds.map((seed) => {
    const p = createPlayer(seed, playerSeeds.length);
    if (carryScores && typeof carryScores[seed.id] === 'number') {
      p.score = carryScores[seed.id];
    }
    return p;
  });

  const world: WorldState = {
    stageIndex: clampedIdx,
    city,
    rules,
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    groundY: GROUND_Y,
    elapsedTime: 0,
    timeRemaining: rules.matchType === 'blitz' ? BLITZ_DURATION_SEC : null,
    newsTimer: 5.5,
    players,
    buildings,
    enemies: [],
    civilians: [],
    projectiles: [],
    pickups: [],
    events: [],
    destructionPct: 0,
    spawnTimer: 1.5,
    attackTokensUsed: 0,
    maxAttackTokens: 2 + clampedIdx,
    winnerPlayerId: null,
    status: 'playing',
    statusTimer: 0,
    nextEntityId: 1,
  };

  // Spawn 2 initial patrol units + 2 street civilians so city feels alive immediately
  spawnEnemy(world, 'trooper', 90);
  spawnEnemy(world, 'chopper', WORLD_WIDTH - 110);
  spawnCivilian(world, 320, 'citizen');
  spawnCivilian(world, 1340, 'technician');

  return world;
}

export function getBuildingRoofY(b: Building): number {
  return GROUND_Y - b.rows * b.cellH + b.collapseOffsetY;
}

export function getCellWorldRect(b: Building, cell: BuildingCell): {
  x: number;
  y: number;
  w: number;
  h: number;
} {
  const x = b.x + cell.col * b.cellW;
  const y = GROUND_Y - (cell.row + 1) * b.cellH + b.collapseOffsetY;
  return { x, y, w: b.cellW, h: b.cellH };
}

function awardPoints(player: PlayerState, basePoints: number): number {
  player.combo += 1;
  player.comboTimer = COMBO_WINDOW;
  const mult = computeComboMultiplier(player.combo);
  const pts = Math.round(basePoints * mult);
  player.score += pts;
  return pts;
}

function spawnPickup(world: WorldState, kind: PickupKind, x: number, y: number): void {
  world.pickups.push({
    id: nextId(world, 'pk'),
    kind,
    x,
    y,
    vy: -240,
    life: 16,
    bobPhase: world.elapsedTime * 3,
  });
}

export function spawnCivilian(
  world: WorldState,
  x: number,
  kind: 'citizen' | 'technician' = 'citizen'
): void {
  if (world.civilians.length >= 10) return;
  const dir: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
  world.civilians.push({
    id: nextId(world, 'civ'),
    x: Math.max(40, Math.min(world.width - 40, x)),
    y: GROUND_Y,
    vx: dir * (kind === 'technician' ? 92 : 76),
    facing: dir,
    kind,
    life: 14,
    panicPhase: Math.random() * Math.PI * 2,
  });
}

export function spawnEnemy(world: WorldState, kind: EnemyKind, overrideX?: number): Enemy {
  const fromLeft = overrideX !== undefined ? overrideX < world.width / 2 : Math.random() < 0.5;
  const x = overrideX !== undefined ? overrideX : fromLeft ? -40 : world.width + 40;

  let y = GROUND_Y;
  let width = 44;
  let height = 34;
  let hp = 40 + world.stageIndex * 12;
  let points = 150;

  if (kind === 'tank') {
    width = 66;
    height = 38;
    hp = 68 + world.stageIndex * 18;
    points = 260;
  } else if (kind === 'chopper') {
    y = 145 + Math.random() * 110;
    width = 74;
    height = 36;
    hp = 52 + world.stageIndex * 14;
    points = 320;
  } else if (kind === 'trooper') {
    width = 28;
    height = 38;
    hp = 22 + world.stageIndex * 8;
    points = 110;
  } else if (kind === 'ufo') {
    y = 105 + Math.random() * 55;
    width = 76;
    height = 34;
    hp = 80 + world.stageIndex * 15;
    points = 450;
  }

  const enemy: Enemy = {
    id: nextId(world, 'en'),
    kind,
    x,
    y,
    vx: 0,
    vy: 0,
    width,
    height,
    facing: fromLeft ? 1 : -1,
    hp,
    maxHp: hp,
    state: 'patrol',
    stateTimer: 1.2 + Math.random() * 1.2,
    hitFlashTimer: 0,
    hasToken: false,
    targetPlayerId: null,
    spinAngle: 0,
    points,
  };
  world.enemies.push(enemy);
  return enemy;
}

export function damageBuildingCell(
  world: WorldState,
  building: Building,
  cell: BuildingCell,
  damage: number,
  attacker: PlayerState
): void {
  if (cell.destroyed || building.collapsing || building.collapsed) return;

  cell.hp -= damage;
  cell.hitFlashTimer = 0.08;
  const rect = getCellWorldRect(building, cell);
  const cx = rect.x + rect.w * 0.5;
  const cy = rect.y + rect.h * 0.5;

  if (cell.hp <= 0) {
    cell.hp = 0;
    cell.destroyed = true;
    building.destroyedCells += 1;
    attacker.rage = Math.min(100, attacker.rage + 7);
    const pts = awardPoints(attacker, 75);

    world.events.push({
      type: 'building_hit',
      x: cx,
      y: cy,
      intensity: 0.7,
      color: building.accentColor,
      text: `+${pts}`,
      playerId: attacker.id,
    });

    if (cell.content === 'cage') {
      spawnPickup(world, 'ally_cage', cx, cy);
    } else if (
      cell.content === 'burger' ||
      cell.content === 'steak' ||
      cell.content === 'rage' ||
      cell.content === 'gold'
    ) {
      spawnPickup(world, cell.content, cx, cy);
    } else if (cell.content === 'trap') {
      // Exposed live transformer zaps attacker unless invulnerable
      if (attacker.invulnTimer <= 0) {
        attacker.hp = Math.max(0, attacker.hp - 7);
        attacker.damageTaken += 7;
        attacker.hitFlashTimer = 0.14;
        attacker.invulnTimer = 0.45;
        world.events.push({
          type: 'trap_zap',
          x: cx,
          y: cy,
          intensity: 0.6,
          text: 'ZAP!',
          playerId: attacker.id,
        });
      }
    } else if (Math.random() < 0.28) {
      spawnCivilian(world, cx, cell.content === 'lab' ? 'technician' : 'citizen');
    }

    if (shouldBuildingCollapse(building)) {
      building.collapsing = true;
      building.collapseSpeed = 70;
      attacker.buildingsSmashed += 1;
      const bonus = awardPoints(attacker, 600);
      attacker.rage = Math.min(100, attacker.rage + 18);

      // Detach anyone climbing this building
      for (const p of world.players) {
        if (p.climbingBuildingId === building.id) {
          p.climbingBuildingId = null;
          p.vy = -260;
        }
      }

      world.events.push({
        type: 'building_collapse',
        x: building.x + building.width * 0.5,
        y: getBuildingRoofY(building) + building.rows * building.cellH * 0.5,
        intensity: 1,
        color: building.accentColor,
        text: `COLLAPSE +${bonus}!`,
        playerId: attacker.id,
      });
    }
  } else {
    const pts = awardPoints(attacker, 20);
    attacker.rage = Math.min(100, attacker.rage + 3);
    world.events.push({
      type: 'punch_hit',
      x: cx,
      y: cy,
      intensity: 0.35,
      color: building.baseColor,
      text: `+${pts}`,
      playerId: attacker.id,
    });
  }
}

export function damageEnemy(
  world: WorldState,
  enemy: Enemy,
  damage: number,
  knockVx: number,
  knockVy: number,
  attacker: PlayerState
): void {
  if (enemy.state === 'dying') return;
  enemy.hp -= damage;
  enemy.hitFlashTimer = 0.08;
  enemy.vx = knockVx;
  enemy.vy = knockVy;

  if (enemy.hp <= 0) {
    enemy.hp = 0;
    enemy.state = 'dying';
    enemy.stateTimer = enemy.kind === 'chopper' || enemy.kind === 'ufo' ? 0.52 : 0.32;
    if (enemy.hasToken) {
      enemy.hasToken = false;
      world.attackTokensUsed = Math.max(0, world.attackTokensUsed - 1);
    }
    attacker.enemiesDefeated += 1;
    attacker.rage = Math.min(100, attacker.rage + 10);
    const pts = awardPoints(attacker, enemy.points);

    if (enemy.kind === 'trooper' && Math.random() < 0.35) {
      spawnPickup(world, 'burger', enemy.x, enemy.y - 20);
    }

    world.events.push({
      type: 'enemy_ko',
      x: enemy.x,
      y: enemy.y - enemy.height * 0.5,
      intensity: enemy.kind === 'trooper' ? 0.5 : 0.9,
      text: `SMASH +${pts}!`,
      playerId: attacker.id,
    });
  } else {
    world.events.push({
      type: 'enemy_hit',
      x: enemy.x,
      y: enemy.y - enemy.height * 0.5,
      intensity: 0.4,
      playerId: attacker.id,
    });
  }
}

function hurtPlayer(world: WorldState, player: PlayerState, damage: number, knockX: number): void {
  if (!player.alive || player.invulnTimer > 0) return;
  player.hp = Math.max(0, player.hp - damage);
  player.damageTaken += damage;
  player.invulnTimer = 0.65;
  player.hitFlashTimer = 0.14;
  player.vx = knockX;
  player.vy = -210;
  player.climbingBuildingId = null;
  player.scaleX = 1.24;
  player.scaleY = 0.78;

  world.events.push({
    type: 'player_hurt',
    x: player.x,
    y: player.y - player.height * 0.5,
    intensity: 0.75,
    text: `-${damage}`,
    playerId: player.id,
  });

  if (player.hp <= 0) {
    player.alive = false;
    if (world.rules.matchType === 'grudge') {
      // Grudge Match: no auto-respawn — last kaiju standing wins!
      player.respawnTimer = 0;
    } else {
      // In co-op (2+ players), fallen teammate can respawn if another kaiju survives
      const anyOtherAlive = world.players.some((other) => other.id !== player.id && other.alive);
      player.respawnTimer = anyOtherAlive ? 7.5 : 0;
    }
  }
}

function executeMeleeStrike(world: WorldState, player: PlayerState, radiusBoost = 0): void {
  const def = MONSTER_ROSTER[player.monsterId];
  const reachX = 64 + radiusBoost;
  const reachY = 66 + radiusBoost;
  const strikeX = player.climbingBuildingId ? player.x : player.x + player.facing * 36;
  const strikeY = player.y - player.height * 0.52;

  let hitSomething = false;

  // 1. Hit building cells (max 2 cells per normal punch, up to 5 on stomp/special)
  const maxCells = radiusBoost > 0 ? 5 : 2;
  let cellsHit = 0;

  for (const b of world.buildings) {
    if (b.collapsed || b.collapsing) continue;
    if (strikeX + reachX < b.x || strikeX - reachX > b.x + b.width) continue;

    // Sort intact cells by proximity to strike center
    const candidates: Array<{ cell: BuildingCell; distSq: number }> = [];
    for (const cell of b.cells) {
      if (cell.destroyed) continue;
      const rect = getCellWorldRect(b, cell);
      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.5;
      const dx = Math.abs(cx - strikeX);
      const dy = Math.abs(cy - strikeY);
      if (dx <= reachX * 0.75 && dy <= reachY * 0.78) {
        candidates.push({ cell, distSq: dx * dx + dy * dy });
      }
    }
    candidates.sort((a, bCell) => a.distSq - bCell.distSq);

    for (const item of candidates) {
      if (cellsHit >= maxCells) break;
      const dmg = radiusBoost > 0 ? def.punchDamage * 1.45 : def.punchDamage;
      damageBuildingCell(world, b, item.cell, dmg, player);
      cellsHit += 1;
      hitSomething = true;
    }
  }

  // 2. Hit enemies
  for (const en of world.enemies) {
    if (en.state === 'dying') continue;
    const ex = en.x;
    const ey = en.y - en.height * 0.5;
    if (Math.abs(ex - strikeX) <= reachX && Math.abs(ey - strikeY) <= reachY) {
      const dmg = radiusBoost > 0 ? def.punchDamage * 1.8 : def.punchDamage * 1.45;
      const dir = ex >= player.x ? 1 : -1;
      damageEnemy(world, en, dmg, dir * 240, -220, player);
      hitSomething = true;
    }
  }

  // 3. Swat projectiles!
  for (let i = world.projectiles.length - 1; i >= 0; i -= 1) {
    const proj = world.projectiles[i];
    if (Math.abs(proj.x - strikeX) <= reachX && Math.abs(proj.y - strikeY) <= reachY) {
      world.projectiles.splice(i, 1);
      const pts = awardPoints(player, 100);
      world.events.push({
        type: 'punch_hit',
        x: proj.x,
        y: proj.y,
        intensity: 0.4,
        color: '#facc15',
        text: `SWAT +${pts}`,
        playerId: player.id,
      });
      hitSomething = true;
    }
  }

  // 4. Friendly fire / Grudge Match brawl against rival kaiju!
  if (world.rules.damageFriends || world.rules.matchType === 'grudge') {
    for (const other of world.players) {
      if (other.id === player.id || !other.alive) continue;
      const oy = other.y - other.height * 0.5;
      if (Math.abs(other.x - strikeX) <= reachX && Math.abs(oy - strikeY) <= reachY) {
        const dmg = Math.round(def.punchDamage * (radiusBoost > 0 ? 0.75 : 0.5));
        const dir = other.x >= player.x ? 1 : -1;
        hurtPlayer(world, other, dmg, dir * 270);
        awardPoints(player, 80);
        hitSomething = true;
      }
    }
  }

  if (!hitSomething && radiusBoost === 0) {
    // Whiff subtle feedback is handled visually by punch arc
  }
}

function executeSpecialMove(world: WorldState, player: PlayerState): void {
  const def = MONSTER_ROSTER[player.monsterId];
  player.rage = 0;
  player.invulnTimer = Math.max(player.invulnTimer, 0.7);
  player.specialFxTimer = 0.55;
  player.attackPhase = 'active';
  player.attackKind = 'special';
  player.attackTimer = 0.25;
  player.scaleX = 1.28;
  player.scaleY = 0.78;

  const centerX = player.x + player.facing * 95;
  const centerY = player.y - player.height * 0.5;
  const radiusX = 210;
  const radiusY = 175;

  for (const b of world.buildings) {
    if (b.collapsed || b.collapsing) continue;
    for (const cell of b.cells) {
      if (cell.destroyed) continue;
      const rect = getCellWorldRect(b, cell);
      const cx = rect.x + rect.w * 0.5;
      const cy = rect.y + rect.h * 0.5;
      if (Math.abs(cx - centerX) <= radiusX && Math.abs(cy - centerY) <= radiusY) {
        damageBuildingCell(world, b, cell, 85, player);
      }
    }
  }

  for (const en of world.enemies) {
    if (en.state === 'dying') continue;
    const ey = en.y - en.height * 0.5;
    if (Math.abs(en.x - centerX) <= radiusX + 40 && Math.abs(ey - centerY) <= radiusY + 40) {
      const dir = en.x >= player.x ? 1 : -1;
      damageEnemy(world, en, 110, dir * 360, -320, player);
    }
  }

  for (let i = world.projectiles.length - 1; i >= 0; i -= 1) {
    const proj = world.projectiles[i];
    if (Math.abs(proj.x - centerX) <= radiusX && Math.abs(proj.y - centerY) <= radiusY) {
      world.projectiles.splice(i, 1);
    }
  }

  if (world.rules.damageFriends || world.rules.matchType === 'grudge') {
    for (const other of world.players) {
      if (other.id === player.id || !other.alive) continue;
      const oy = other.y - other.height * 0.5;
      if (Math.abs(other.x - centerX) <= radiusX && Math.abs(oy - centerY) <= radiusY) {
        const dir = other.x >= player.x ? 1 : -1;
        hurtPlayer(world, other, 28, dir * 340);
      }
    }
  }

  world.events.push({
    type: 'special_cast',
    x: centerX,
    y: centerY,
    intensity: 1,
    color: def.accentColor,
    text: `${def.specialName.toUpperCase()}!`,
    playerId: player.id,
  });
}

function stepPlayer(world: WorldState, player: PlayerState, input: PlayerInput, dt: number): void {
  const def = MONSTER_ROSTER[player.monsterId];

  if (!player.alive) {
    if (player.respawnTimer > 0) {
      player.respawnTimer -= dt;
      if (player.respawnTimer <= 0) {
        player.alive = true;
        player.hp = Math.round(player.maxHp * 0.7);
        player.ghostHp = player.hp;
        player.invulnTimer = 2.0;
        player.x = WORLD_WIDTH * 0.5 + (player.slot - 1) * 110;
        player.y = GROUND_Y - 120;
        player.vy = 0;
        player.climbingBuildingId = null;
      }
    }
    return;
  }

  // Smooth ghost HP bar trail & squash/stretch recovery
  if (player.ghostHp > player.hp) {
    player.ghostHp = Math.max(player.hp, player.ghostHp - 38 * dt);
  } else {
    player.ghostHp = player.hp;
  }
  player.scaleX += (1 - player.scaleX) * Math.min(1, dt * 14);
  player.scaleY += (1 - player.scaleY) * Math.min(1, dt * 14);

  if (player.invulnTimer > 0) player.invulnTimer = Math.max(0, player.invulnTimer - dt);
  if (player.hitFlashTimer > 0) player.hitFlashTimer = Math.max(0, player.hitFlashTimer - dt);
  if (player.specialFxTimer > 0) player.specialFxTimer = Math.max(0, player.specialFxTimer - dt);
  if (player.stunTimer > 0) player.stunTimer = Math.max(0, player.stunTimer - dt);

  if (player.comboTimer > 0) {
    player.comboTimer -= dt;
    if (player.comboTimer <= 0) {
      player.combo = 0;
    }
  }

  // Input buffers
  if (input.jumpPressed) {
    player.jumpBufferTimer = JUMP_BUFFER_TIME;
  } else if (player.jumpBufferTimer > 0) {
    player.jumpBufferTimer = Math.max(0, player.jumpBufferTimer - dt);
  }

  if (input.attackPressed) {
    player.attackBufferTimer = ATTACK_BUFFER_TIME;
  } else if (player.attackBufferTimer > 0) {
    player.attackBufferTimer = Math.max(0, player.attackBufferTimer - dt);
  }

  // Special trigger
  if (input.specialPressed && player.rage >= 100 && player.attackPhase === 'idle') {
    executeSpecialMove(world, player);
  }

  // Attack phase machine
  if (player.attackPhase !== 'idle') {
    player.attackTimer -= dt;
    if (player.attackPhase === 'windup' && player.attackTimer <= 0) {
      player.attackPhase = 'active';
      player.attackTimer = 0.085;
      executeMeleeStrike(world, player, 0);
    } else if (player.attackPhase === 'active' && player.attackTimer <= 0) {
      if (player.attackKind === 'stomp') {
        // Stomp stays active until landing
        player.attackTimer = 0.05;
      } else {
        player.attackPhase = 'recovery';
        player.attackTimer = 0.11;
      }
    } else if (player.attackPhase === 'recovery' && player.attackTimer <= 0) {
      player.attackPhase = 'idle';
    }
  }

  if (player.attackBufferTimer > 0 && player.attackPhase === 'idle') {
    player.attackBufferTimer = 0;
    if (!player.onGround && !player.climbingBuildingId && input.down) {
      // Meteor stomp dive!
      player.attackKind = 'stomp';
      player.attackPhase = 'active';
      player.attackTimer = 0.5;
      player.vy = 940;
      player.scaleX = 0.82;
      player.scaleY = 1.24;
    } else {
      player.attackKind = 'punch';
      player.attackPhase = 'windup';
      player.attackTimer = 0.05;
      player.scaleX = 1.14;
      player.scaleY = 0.9;
    }
  }

  // Check if still attached to valid building
  let climbingBld = player.climbingBuildingId
    ? world.buildings.find((b) => b.id === player.climbingBuildingId && !b.collapsed && !b.collapsing)
    : undefined;
  if (!climbingBld) {
    player.climbingBuildingId = null;
  }

  // Attempt to latch onto building facade when holding UP
  if (!climbingBld && input.up && player.attackKind !== 'stomp') {
    for (const b of world.buildings) {
      if (b.collapsed || b.collapsing) continue;
      const roofY = getBuildingRoofY(b);
      if (
        player.x >= b.x - 8 &&
        player.x <= b.x + b.width + 8 &&
        player.y <= GROUND_Y + 4 &&
        player.y >= roofY + 12
      ) {
        player.climbingBuildingId = b.id;
        climbingBld = b;
        player.vy = 0;
        player.onGround = false;
        break;
      }
    }
  }

  const moveAxis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  if (moveAxis !== 0) {
    player.facing = moveAxis > 0 ? 1 : -1;
  }

  if (climbingBld) {
    // Climbing movement
    const climbAxis = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    player.vx = moveAxis * def.speed * 0.65;
    player.vy = climbAxis * def.climbSpeed;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.gaitPhase += (Math.abs(player.vx) + Math.abs(player.vy)) * dt * 0.05;

    const roofY = getBuildingRoofY(climbingBld);
    // Reached rooftop
    if (player.y <= roofY + 4 && input.up) {
      player.y = roofY;
      player.vy = 0;
      player.climbingBuildingId = null;
      player.onGround = true;
      player.coyoteTimer = COYOTE_TIME;
    } else if (player.y >= GROUND_Y) {
      player.y = GROUND_Y;
      player.vy = 0;
      player.climbingBuildingId = null;
      player.onGround = true;
      player.coyoteTimer = COYOTE_TIME;
    } else if (player.x < climbingBld.x - 16 || player.x > climbingBld.x + climbingBld.width + 16) {
      player.climbingBuildingId = null;
    }

    // Jump off building!
    if (player.jumpBufferTimer > 0) {
      player.jumpBufferTimer = 0;
      player.climbingBuildingId = null;
      player.vy = -def.jumpForce * 0.94;
      player.vx = moveAxis * def.speed * 1.1;
      player.onGround = false;
      player.coyoteTimer = 0;
      player.scaleX = 0.85;
      player.scaleY = 1.18;
      world.events.push({ type: 'jump', x: player.x, y: player.y, playerId: player.id });
    }
  } else {
    // Standard platformer movement
    const targetVx = moveAxis * def.speed;
    const accel = player.onGround ? 14 : 9;
    player.vx += (targetVx - player.vx) * Math.min(1, dt * accel);

    if (player.onGround) {
      player.coyoteTimer = COYOTE_TIME;
      player.gaitPhase += Math.abs(player.vx) * dt * 0.042;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    // Jump with coyote time & input buffer
    if (player.jumpBufferTimer > 0 && player.coyoteTimer > 0) {
      player.jumpBufferTimer = 0;
      player.coyoteTimer = 0;
      player.onGround = false;
      player.vy = -def.jumpForce;
      player.scaleX = 0.84;
      player.scaleY = 1.2;
      world.events.push({ type: 'jump', x: player.x, y: player.y, playerId: player.id });
    }

    // Variable jump cut on release
    if (!input.jumpHeld && player.vy < -180 && player.attackKind !== 'stomp') {
      player.vy *= 0.45;
    }

    player.vy += GRAVITY * dt;
    const prevY = player.y;
    player.x += player.vx * dt;
    player.y += player.vy * dt;

    let landed = false;

    // Rooftop one-way landing (unless holding down to drop through)
    if (player.vy >= 0 && !input.down) {
      for (const b of world.buildings) {
        if (b.collapsed || b.collapsing) continue;
        const roofY = getBuildingRoofY(b);
        if (
          player.x >= b.x + 6 &&
          player.x <= b.x + b.width - 6 &&
          prevY <= roofY + 10 &&
          player.y >= roofY
        ) {
          player.y = roofY;
          landed = true;
          break;
        }
      }
    }

    // Street ground collision
    if (player.y >= GROUND_Y) {
      player.y = GROUND_Y;
      landed = true;
    }

    if (landed) {
      const impactVy = player.vy;
      player.vy = 0;
      if (!player.onGround) {
        player.scaleX = 1.22;
        player.scaleY = 0.78;
      }
      player.onGround = true;

      if (player.attackKind === 'stomp' && player.attackPhase === 'active') {
        player.attackPhase = 'recovery';
        player.attackTimer = 0.14;
        player.attackKind = 'punch';
        executeMeleeStrike(world, player, 46);
        world.events.push({
          type: 'stomp_land',
          x: player.x,
          y: player.y,
          intensity: 0.9,
          color: def.accentColor,
          text: 'QUAKE!',
          playerId: player.id,
        });
      } else if (impactVy > 340) {
        // Squashing troopers by landing on them!
        for (const en of world.enemies) {
          if (en.kind === 'trooper' && en.state !== 'dying') {
            if (Math.abs(en.x - player.x) < 42 && Math.abs(en.y - player.y) < 34) {
              damageEnemy(world, en, 40, 0, -140, player);
            }
          }
        }
      }
    } else {
      player.onGround = false;
    }
  }

  // Clamp inside arena walls
  const halfW = player.width * 0.5;
  if (player.x < halfW) {
    player.x = halfW;
    player.vx = 0;
  } else if (player.x > world.width - halfW) {
    player.x = world.width - halfW;
    player.vx = 0;
  }

  // Collect pickups
  for (let i = world.pickups.length - 1; i >= 0; i -= 1) {
    const pk = world.pickups[i];
    const pCenterY = player.y - player.height * 0.5;
    if (Math.abs(pk.x - player.x) < 44 && Math.abs(pk.y - pCenterY) < 52) {
      world.pickups.splice(i, 1);
      let label = '+100';
      let evType: 'pickup' | 'cage_rescue' = 'pickup';
      if (pk.kind === 'burger') {
        player.hp = Math.min(player.maxHp, player.hp + 22);
        label = '+22 HP';
      } else if (pk.kind === 'steak') {
        player.hp = Math.min(player.maxHp, player.hp + 38);
        label = '+38 HP';
      } else if (pk.kind === 'rage') {
        player.rage = Math.min(100, player.rage + 45);
        label = '+RAGE!';
      } else if (pk.kind === 'gold') {
        const pts = awardPoints(player, 400);
        label = `+${pts}`;
      } else if (pk.kind === 'ally_cage') {
        evType = 'cage_rescue';
        player.hp = Math.min(player.maxHp, player.hp + 35);
        player.rage = 100;
        const pts = awardPoints(player, 1200);
        label = `ALLY FREED +${pts}!`;
      }
      world.events.push({
        type: evType,
        x: pk.x,
        y: pk.y,
        color: evType === 'cage_rescue' ? '#22d3ee' : '#4ade80',
        text: label,
        playerId: player.id,
      });
    }
  }

  // Chomp / Stomp fleeing civilians & technicians ("People can be quite helpful when you are feeling low!")
  for (let i = world.civilians.length - 1; i >= 0; i -= 1) {
    const civ = world.civilians[i];
    if (Math.abs(civ.x - player.x) < 38 && Math.abs(civ.y - player.y) < 44) {
      world.civilians.splice(i, 1);
      const heal = civ.kind === 'technician' ? 10 : 7;
      player.hp = Math.min(player.maxHp, player.hp + heal);
      player.rage = Math.min(100, player.rage + 6);
      const pts = awardPoints(player, civ.kind === 'technician' ? 140 : 90);
      world.events.push({
        type: 'technician_chomp',
        x: civ.x,
        y: civ.y - 16,
        color: '#fde047',
        text: `+${heal} HP · +${pts}`,
        playerId: player.id,
      });
    }
  }
}

function findNearestAlivePlayer(world: WorldState, x: number): PlayerState | null {
  let best: PlayerState | null = null;
  let bestDist = Infinity;
  for (const p of world.players) {
    if (!p.alive) continue;
    const d = Math.abs(p.x - x);
    if (d < bestDist) {
      bestDist = d;
      best = p;
    }
  }
  return best;
}

function stepEnemies(
  world: WorldState,
  dt: number,
  speedMult: number,
  damageMult: number
): void {
  for (let i = world.enemies.length - 1; i >= 0; i -= 1) {
    const en = world.enemies[i];
    if (en.hitFlashTimer > 0) en.hitFlashTimer = Math.max(0, en.hitFlashTimer - dt);

    if (en.state === 'dying') {
      en.stateTimer -= dt;
      en.x += en.vx * dt;
      en.y += en.vy * dt;
      if (en.kind === 'chopper' || en.kind === 'ufo') {
        en.vy += 420 * dt;
        en.spinAngle += 10 * dt;
      } else {
        en.vy += 880 * dt;
        if (en.y > GROUND_Y) en.y = GROUND_Y;
        en.spinAngle += 6 * dt;
      }
      if (en.stateTimer <= 0) {
        world.enemies.splice(i, 1);
      }
      continue;
    }

    const target = findNearestAlivePlayer(world, en.x);
    if (!target) continue;

    const dx = target.x - en.x;
    const dist = Math.abs(dx);
    en.facing = dx >= 0 ? 1 : -1;

    if (en.state === 'patrol') {
      en.stateTimer -= dt;
      if (en.kind === 'tank') {
        const desiredDist = 290;
        const dir = dist > desiredDist + 30 ? en.facing : dist < desiredDist - 50 ? -en.facing : 0;
        en.vx = dir * 95 * speedMult;
        en.x += en.vx * dt;
      } else if (en.kind === 'trooper') {
        const desiredDist = 200;
        const dir = dist > desiredDist + 20 ? en.facing : dist < 110 ? -en.facing : 0;
        en.vx = dir * 135 * speedMult;
        en.x += en.vx * dt;
      } else if (en.kind === 'chopper') {
        const desiredDist = 250;
        const dir = dist > desiredDist + 30 ? en.facing : dist < 140 ? -en.facing : 0;
        en.vx = dir * 165 * speedMult;
        en.x += en.vx * dt;
        const targetHoverY = Math.max(115, Math.min(275, target.y - 240));
        en.y += (targetHoverY - en.y) * Math.min(1, dt * 1.8);
      } else if (en.kind === 'ufo') {
        en.vx = en.facing * 185 * speedMult;
        en.x += en.vx * dt;
      }

      en.x = Math.max(36, Math.min(world.width - 36, en.x));

      const inAttackRange =
        (en.kind === 'ufo' && dist < 85) || (en.kind !== 'ufo' && dist < 520);

      if (en.stateTimer <= 0 && inAttackRange && world.attackTokensUsed < world.maxAttackTokens) {
        en.hasToken = true;
        world.attackTokensUsed += 1;
        en.state = 'telegraph';
        en.targetPlayerId = target.id;
        en.stateTimer =
          en.kind === 'ufo'
            ? 0.65
            : en.kind === 'chopper'
              ? 0.55
              : en.kind === 'tank'
                ? 0.5
                : 0.42;
        en.vx = 0;
      }
    } else if (en.state === 'telegraph') {
      en.stateTimer -= dt;
      if (en.stateTimer <= 0) {
        // Fire projectile!
        const aimTarget = world.players.find((p) => p.id === en.targetPlayerId && p.alive) ?? target;
        const originX = en.x + en.facing * 20;
        const originY = en.y - en.height * 0.55;
        const tx = aimTarget.x;
        const ty = aimTarget.y - aimTarget.height * 0.5;
        const len = Math.max(1, Math.hypot(tx - originX, ty - originY));

        if (en.kind === 'tank') {
          const speed = 430 * speedMult;
          world.projectiles.push({
            id: nextId(world, 'pr'),
            kind: 'shell',
            x: originX,
            y: originY,
            vx: ((tx - originX) / len) * speed,
            vy: ((ty - originY) / len) * speed - 95,
            radius: 7,
            damage: Math.round(14 * damageMult),
            life: 2.6,
            fromEnemyId: en.id,
          });
        } else if (en.kind === 'chopper') {
          const speed = 460 * speedMult;
          world.projectiles.push({
            id: nextId(world, 'pr'),
            kind: 'rocket',
            x: originX,
            y: originY,
            vx: ((tx - originX) / len) * speed,
            vy: ((ty - originY) / len) * speed,
            radius: 6,
            damage: Math.round(12 * damageMult),
            life: 2.4,
            fromEnemyId: en.id,
          });
        } else if (en.kind === 'trooper') {
          const speed = 380 * speedMult;
          world.projectiles.push({
            id: nextId(world, 'pr'),
            kind: 'rpg',
            x: originX,
            y: originY,
            vx: en.facing * speed,
            vy: ((ty - originY) / len) * speed * 0.6,
            radius: 5,
            damage: Math.round(9 * damageMult),
            life: 2.2,
            fromEnemyId: en.id,
          });
        } else if (en.kind === 'ufo') {
          world.projectiles.push({
            id: nextId(world, 'pr'),
            kind: 'beam',
            x: en.x,
            y: en.y + 12,
            vx: 0,
            vy: 660,
            radius: 14,
            damage: Math.round(18 * damageMult),
            life: 1.4,
            fromEnemyId: en.id,
          });
        }

        if (en.hasToken) {
          en.hasToken = false;
          world.attackTokensUsed = Math.max(0, world.attackTokensUsed - 1);
        }
        en.state = 'cooldown';
        en.stateTimer = 1.1 + Math.random() * 0.7;
      }
    } else if (en.state === 'cooldown') {
      en.stateTimer -= dt;
      if (en.stateTimer <= 0) {
        en.state = 'patrol';
        en.stateTimer = 1.4 + Math.random() * 1.4;
      }
    }
  }
}

function stepProjectiles(world: WorldState, dt: number): void {
  for (let i = world.projectiles.length - 1; i >= 0; i -= 1) {
    const pr = world.projectiles[i];
    pr.life -= dt;
    if (pr.kind === 'shell') {
      pr.vy += 260 * dt;
    }
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;

    if (pr.life <= 0 || pr.y >= GROUND_Y + 4 || pr.x < -60 || pr.x > world.width + 60) {
      world.projectiles.splice(i, 1);
      continue;
    }

    let hitPlayer = false;
    for (const p of world.players) {
      if (!p.alive) continue;
      const px = p.x;
      const py = p.y - p.height * 0.5;
      if (
        Math.abs(pr.x - px) <= p.width * 0.42 + pr.radius &&
        Math.abs(pr.y - py) <= p.height * 0.45 + pr.radius
      ) {
        hurtPlayer(world, p, pr.damage, pr.vx >= 0 ? 180 : -180);
        hitPlayer = true;
        break;
      }
    }
    if (hitPlayer) {
      world.projectiles.splice(i, 1);
    }
  }
}

export function stepWorld(
  world: WorldState,
  inputsByPlayerId: Record<string, PlayerInput>,
  rawDt: number
): void {
  const dt = Math.min(rawDt, 0.05);
  world.events.length = 0;

  if (world.status !== 'playing') {
    world.statusTimer += dt;
    return;
  }

  world.elapsedTime += dt;
  if (world.newsTimer > 0) {
    world.newsTimer = Math.max(0, world.newsTimer - dt);
  }
  if (world.timeRemaining !== null) {
    world.timeRemaining = Math.max(0, world.timeRemaining - dt);
  }

  // Step collapsing buildings
  for (const b of world.buildings) {
    if (b.collapsing && !b.collapsed) {
      b.collapseSpeed += 380 * dt;
      b.collapseOffsetY += b.collapseSpeed * dt;
      if (b.collapseOffsetY >= b.rows * b.cellH) {
        b.collapseOffsetY = b.rows * b.cellH;
        b.collapsing = false;
        b.collapsed = true;
        for (const c of b.cells) {
          c.destroyed = true;
        }
        b.destroyedCells = b.totalCells;
      }
    }
    for (const c of b.cells) {
      if (c.hitFlashTimer > 0) c.hitFlashTimer = Math.max(0, c.hitFlashTimer - dt);
    }
  }

  // Step pickups
  for (let i = world.pickups.length - 1; i >= 0; i -= 1) {
    const pk = world.pickups[i];
    pk.life -= dt;
    pk.bobPhase += dt * 4;
    if (pk.y < GROUND_Y - 14) {
      pk.vy += 680 * dt;
      pk.y += pk.vy * dt;
      if (pk.y > GROUND_Y - 14) {
        pk.y = GROUND_Y - 14;
        pk.vy = 0;
      }
    }
    if (pk.life <= 0) {
      world.pickups.splice(i, 1);
    }
  }

  // Step fleeing civilians / lab technicians
  for (let i = world.civilians.length - 1; i >= 0; i -= 1) {
    const civ = world.civilians[i];
    civ.life -= dt;
    civ.panicPhase += dt * 12;
    const nearest = findNearestAlivePlayer(world, civ.x);
    if (nearest && Math.abs(nearest.x - civ.x) < 280) {
      const away: 1 | -1 = civ.x >= nearest.x ? 1 : -1;
      civ.facing = away;
      civ.vx = away * (civ.kind === 'technician' ? 105 : 85);
    }
    civ.x += civ.vx * dt;
    if (civ.x < 24 || civ.x > world.width - 24) {
      civ.vx *= -1;
      civ.facing = civ.vx >= 0 ? 1 : -1;
      civ.x = Math.max(24, Math.min(world.width - 24, civ.x));
    }
    if (civ.life <= 0) {
      world.civilians.splice(i, 1);
    }
  }

  // Step players
  for (const player of world.players) {
    const input = inputsByPlayerId[player.id] ?? EMPTY_INPUT;
    stepPlayer(world, player, input, dt);
  }

  // Difficulty ramp & spawning
  world.destructionPct = calculateCityDestructionPct(world.buildings);
  const diff = computeDifficultyScale(
    world.elapsedTime,
    world.destructionPct,
    world.stageIndex,
    world.rules.difficulty
  );
  world.maxAttackTokens = diff.maxTokens;

  world.spawnTimer -= dt;
  const activeCount = world.enemies.filter((e) => e.state !== 'dying').length;
  if (world.spawnTimer <= 0 && activeCount < diff.maxEnemies) {
    world.spawnTimer = diff.spawnInterval;
    const pool = world.city.allowedEnemies;
    const kind = pool[Math.floor(Math.random() * pool.length)];
    spawnEnemy(world, kind);
  }

  stepEnemies(world, dt, diff.speedMult, diff.damageMult);
  stepProjectiles(world, dt);

  // Check Victory / Game Over across Match Types
  if (world.rules.matchType === 'grudge' && world.players.length >= 2) {
    const winner = checkGrudgeMatchWinner(world.players);
    if (winner) {
      world.status = 'victory';
      world.winnerPlayerId = winner.id;
      world.statusTimer = 0;
      world.events.push({
        type: 'stage_clear',
        x: world.width * 0.5,
        y: world.height * 0.4,
        intensity: 1,
        text: `${winner.name.toUpperCase()} WINS GRUDGE MATCH!`,
      });
      return;
    }
  }

  if (checkAllBuildingsCleared(world.buildings)) {
    world.status = 'victory';
    world.statusTimer = 0;
    world.events.push({
      type: 'stage_clear',
      x: world.width * 0.5,
      y: world.height * 0.4,
      intensity: 1,
      text: `${world.city.name.toUpperCase()} DEMOLISHED!`,
    });
  } else if (world.timeRemaining !== null && world.timeRemaining <= 0) {
    world.status = 'victory';
    world.statusTimer = 0;
    world.events.push({
      type: 'stage_clear',
      x: world.width * 0.5,
      y: world.height * 0.4,
      intensity: 1,
      text: `BLITZ COMPLETE · ${world.destructionPct}%!`,
    });
  } else if (world.players.every((p) => !p.alive)) {
    world.status = 'gameover';
    world.statusTimer = 0;
    world.events.push({
      type: 'game_over',
      x: world.width * 0.5,
      y: world.height * 0.4,
      intensity: 1,
      text: 'KAIJU DOWN!',
    });
  }
}
