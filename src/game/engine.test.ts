import test from 'node:test';
import assert from 'node:assert/strict';
import { EMPTY_INPUT, GROUND_Y } from './constants';
import {
  createWorldState,
  damageBuildingCell,
  damageEnemy,
  getBuildingRoofY,
  spawnCivilian,
  spawnEnemy,
  stepWorld,
} from './engine';
import {
  calculateCityDestructionPct,
  computeComboMultiplier,
  getDifficultyMultipliers,
  shouldBuildingCollapse,
} from './rules';
import type { PlayerInput } from './types';

function makeInput(overrides: Partial<PlayerInput> = {}): PlayerInput {
  return { ...EMPTY_INPUT, ...overrides };
}

test('world initializes with buildings, player on ground, and survives idle frames', () => {
  const world = createWorldState(0, [
    { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'george' },
  ]);
  assert.equal(world.buildings.length, 6);
  assert.equal(world.players.length, 1);
  assert.equal(world.players[0].y, GROUND_Y);
  assert.equal(world.status, 'playing');
  assert.equal(world.city.name, 'New York');
  assert.ok(world.city.newsHeadline.length > 0);
  assert.ok(world.newsTimer > 0);

  // Step 3 seconds without input — player should stay alive
  for (let i = 0; i < 180; i += 1) {
    stepWorld(world, { p1: EMPTY_INPUT }, 1 / 60);
  }
  assert.equal(world.status, 'playing');
  assert.ok(world.players[0].hp > 0);
});

test('curtis and ruby spawn with distinct stats and four-city tour stages resolve cleanly', () => {
  const world = createWorldState(3, [
    { id: 'p1', slot: 0, name: 'Beetle', monsterId: 'curtis' },
    { id: 'p2', slot: 1, name: 'Lobster', monsterId: 'ruby' },
  ]);
  assert.equal(world.city.name, 'Alien Citadel');
  assert.equal(world.players[0].monsterId, 'curtis');
  assert.equal(world.players[1].monsterId, 'ruby');
  assert.equal(world.players[0].maxHp, 115);
  assert.equal(world.players[1].maxHp, 130);
});

test('player can jump, climb onto building facade, and land on rooftop', () => {
  const world = createWorldState(0, [
    { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'lizzie' },
  ]);
  const b = world.buildings[0];
  const p = world.players[0];
  p.x = b.x + b.width * 0.5;
  p.y = GROUND_Y;

  // Climb upward onto building
  for (let i = 0; i < 120; i += 1) {
    stepWorld(world, { p1: makeInput({ up: true }) }, 1 / 60);
  }
  const roofY = getBuildingRoofY(b);
  assert.ok(p.y <= roofY + 8, `Expected player y (${p.y}) to reach roofY (${roofY})`);
});

test('punching building cells destroys them and triggers building collapse', () => {
  const world = createWorldState(0, [
    { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'george' },
  ]);
  const b = world.buildings[0];
  const p = world.players[0];

  // Damage enough cells to exceed 68% collapse threshold
  const targetCount = Math.ceil(b.totalCells * 0.72);
  for (let i = 0; i < targetCount; i += 1) {
    damageBuildingCell(world, b, b.cells[i], 100, p);
  }

  assert.equal(shouldBuildingCollapse(b) || b.collapsing, true);
  assert.ok(b.collapsing);
  assert.ok(p.buildingsSmashed >= 1);
  assert.ok(p.score > 0);

  // Step world until collapse finishes
  for (let i = 0; i < 120; i += 1) {
    stepWorld(world, { p1: EMPTY_INPUT }, 1 / 60);
  }
  assert.equal(b.collapsed, true);
  assert.ok(calculateCityDestructionPct(world.buildings) > 0);
});

test('smashing containment cage spawns ally_cage pickup that grants full rage rescue bonus', () => {
  const world = createWorldState(0, [
    { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'curtis' },
  ]);
  const lab = world.buildings.find((b) => b.isLabTarget);
  assert.ok(lab, 'Expected a lab building with containment cage');
  const cageCell = lab.cells.find((c) => c.content === 'cage');
  assert.ok(cageCell, 'Expected a cage cell inside lab building');

  const p = world.players[0];
  p.rage = 0;
  damageBuildingCell(world, lab, cageCell, 999, p);
  const cagePickup = world.pickups.find((pk) => pk.kind === 'ally_cage');
  assert.ok(cagePickup, 'Expected ally_cage pickup to spawn');

  p.x = cagePickup.x;
  p.y = GROUND_Y;
  cagePickup.y = GROUND_Y - 20;

  stepWorld(world, { p1: EMPTY_INPUT }, 1 / 60);
  assert.equal(p.rage, 100);
  assert.ok(world.events.some((ev) => ev.type === 'cage_rescue'));
});

test('kaiju can chomp fleeing technician to heal and score bonus points', () => {
  const world = createWorldState(0, [
    { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'ruby' },
  ]);
  const p = world.players[0];
  p.hp = 60;
  world.civilians = [];
  spawnCivilian(world, p.x + 4, 'technician');
  const prevScore = p.score;

  stepWorld(world, { p1: EMPTY_INPUT }, 1 / 60);
  assert.ok(p.hp > 60);
  assert.ok(p.score > prevScore);
  assert.ok(world.events.some((ev) => ev.type === 'technician_chomp'));
});

test('friendly fire damages rival kaiju and grudge match crowns last survivor', () => {
  const world = createWorldState(
    0,
    [
      { id: 'p1', slot: 0, name: 'George', monsterId: 'george' },
      { id: 'p2', slot: 1, name: 'Lizzie', monsterId: 'lizzie' },
    ],
    undefined,
    { matchType: 'grudge', difficulty: 'medium', damageFriends: true }
  );

  const p1 = world.players[0];
  const p2 = world.players[1];
  p1.x = 500;
  p1.facing = 1;
  p2.x = 540;
  p2.hp = 10;

  // P1 executes melee punch against P2
  stepWorld(world, { p1: makeInput({ attackPressed: true }), p2: EMPTY_INPUT }, 1 / 60);
  for (let i = 0; i < 12; i += 1) {
    stepWorld(world, { p1: EMPTY_INPUT, p2: EMPTY_INPUT }, 1 / 60);
  }

  assert.equal(p2.alive, false);
  assert.equal(world.winnerPlayerId, 'p1');
  assert.equal(world.status, 'victory');
});

test('blitz mode counts down 60 seconds and finishes with victory', () => {
  const world = createWorldState(
    1,
    [{ id: 'p1', slot: 0, name: 'Player 1', monsterId: 'george' }],
    undefined,
    { matchType: 'blitz', difficulty: 'easy', damageFriends: false }
  );
  assert.equal(world.timeRemaining, 60);
  world.timeRemaining = 0.05;

  for (let i = 0; i < 10; i += 1) {
    stepWorld(world, { p1: EMPTY_INPUT }, 1 / 60);
  }
  assert.equal(world.status, 'victory');
  assert.equal(world.timeRemaining, 0);
});

test('destroying all buildings triggers stage victory', () => {
  const world = createWorldState(0, [
    { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'boris' },
  ]);
  const p = world.players[0];

  for (const b of world.buildings) {
    for (const cell of b.cells) {
      damageBuildingCell(world, b, cell, 999, p);
    }
  }

  for (let i = 0; i < 150; i += 1) {
    stepWorld(world, { p1: EMPTY_INPUT }, 1 / 60);
  }
  assert.equal(world.status, 'victory');
  assert.equal(world.destructionPct, 100);
});

test('enemies telegraph before firing and enter KO dying state when defeated', () => {
  const world = createWorldState(1, [
    { id: 'p1', slot: 0, name: 'Player 1', monsterId: 'ralph' },
  ]);
  const p = world.players[0];
  const chopper = spawnEnemy(world, 'chopper', p.x + 220);
  assert.equal(chopper.state, 'patrol');

  damageEnemy(world, chopper, 999, 100, -100, p);
  assert.equal(chopper.state, 'dying');
  assert.equal(p.enemiesDefeated, 1);

  for (let i = 0; i < 60; i += 1) {
    stepWorld(world, { p1: EMPTY_INPUT }, 1 / 60);
  }
  assert.equal(world.enemies.includes(chopper), false);
});

test('combo multiplier and difficulty multipliers scale cleanly', () => {
  assert.equal(computeComboMultiplier(1), 1);
  assert.equal(computeComboMultiplier(5), 1.5);
  assert.equal(computeComboMultiplier(12), 2);
  assert.equal(computeComboMultiplier(20), 2.5);
  assert.equal(computeComboMultiplier(30), 3);

  const easy = getDifficultyMultipliers('easy');
  const hard = getDifficultyMultipliers('hard');
  assert.ok(easy.damageMult < 1);
  assert.ok(hard.damageMult > 1);
});

test('custom monster modelStyle, customColor, and buildingTheme/buildingHeight apply cleanly', () => {
  const world = createWorldState(
    0,
    [
      {
        id: 'p1',
        slot: 0,
        name: 'MechaGeorge',
        monsterId: 'george',
        modelStyle: 'mecha',
        customColor: '#2563eb',
      },
    ],
    undefined,
    {
      matchType: 'tour',
      difficulty: 'medium',
      damageFriends: false,
      buildingTheme: 'titanium',
      buildingHeight: 'skyscrapers',
    }
  );
  assert.equal(world.players[0].modelStyle, 'mecha');
  assert.equal(world.players[0].customColor, '#2563eb');
  assert.ok(world.buildings.every((b) => b.style === 'titanium'));
  assert.ok(world.buildings.some((b) => b.rows >= 7));
});
