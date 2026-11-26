import type { Building, Difficulty, PlayerState } from './types';

export function calculateCityDestructionPct(buildings: Building[]): number {
  let total = 0;
  let destroyed = 0;
  for (const b of buildings) {
    total += b.totalCells;
    destroyed += b.collapsed ? b.totalCells : b.destroyedCells;
  }
  if (total === 0) return 100;
  return Math.min(100, Math.round((destroyed / total) * 100));
}

export function shouldBuildingCollapse(building: Building): boolean {
  if (building.collapsing || building.collapsed) return false;
  if (building.totalCells <= 0) return true;

  const ratio = building.destroyedCells / building.totalCells;
  if (ratio >= 0.68) return true;

  const baseCells = building.cells.filter((c) => c.row <= 1);
  if (baseCells.length > 0) {
    const baseDestroyed = baseCells.filter((c) => c.destroyed).length;
    if (baseDestroyed >= Math.ceil(baseCells.length * 0.85)) {
      return true;
    }
  }
  return false;
}

export function computeComboMultiplier(combo: number): number {
  if (combo < 3) return 1;
  if (combo < 8) return 1.5;
  if (combo < 15) return 2;
  if (combo < 25) return 2.5;
  return 3;
}

export function getDifficultyMultipliers(difficulty: Difficulty): {
  spawnRateMult: number;
  damageMult: number;
  speedMult: number;
  maxEnemiesBonus: number;
} {
  if (difficulty === 'easy') {
    return { spawnRateMult: 1.35, damageMult: 0.72, speedMult: 0.86, maxEnemiesBonus: -1 };
  }
  if (difficulty === 'hard') {
    return { spawnRateMult: 0.76, damageMult: 1.32, speedMult: 1.18, maxEnemiesBonus: 2 };
  }
  return { spawnRateMult: 1, damageMult: 1, speedMult: 1, maxEnemiesBonus: 0 };
}

export function computeDifficultyScale(
  elapsedTime: number,
  destructionPct: number,
  stageIndex: number,
  difficulty: Difficulty = 'medium'
): {
  spawnInterval: number;
  maxEnemies: number;
  maxTokens: number;
  speedMult: number;
  damageMult: number;
} {
  const dm = getDifficultyMultipliers(difficulty);
  const stageFactor = stageIndex * 0.25;
  const timeFactor = Math.min(1.5, elapsedTime / 75);
  const heatFactor = (destructionPct / 100) * 0.9;
  const combined = stageFactor + timeFactor + heatFactor;

  const spawnInterval = Math.max(1.0, (3.4 - combined * 0.65) * dm.spawnRateMult);
  const maxEnemies = Math.max(
    2,
    Math.min(11, Math.round(4 + combined * 1.8) + dm.maxEnemiesBonus)
  );
  const maxTokens = Math.min(5, Math.max(2, Math.round(2 + stageIndex * 0.6 + heatFactor)));
  const speedMult = Math.min(1.6, (1 + combined * 0.12) * dm.speedMult);

  return { spawnInterval, maxEnemies, maxTokens, speedMult, damageMult: dm.damageMult };
}

export function checkAllBuildingsCleared(buildings: Building[]): boolean {
  return buildings.length > 0 && buildings.every((b) => b.collapsed);
}

export function checkGrudgeMatchWinner(players: PlayerState[]): PlayerState | null {
  if (players.length < 2) return null;
  const alive = players.filter((p) => p.alive);
  if (alive.length === 1) return alive[0];
  return null;
}

export function checkAllPlayersDefeated(players: PlayerState[]): boolean {
  return players.length > 0 && players.every((p) => !p.alive && p.respawnTimer <= 0);
}
