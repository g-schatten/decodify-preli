import { bus } from '@/core/EventBus';

interface Snapshot {
  coins: number;
  score: number;
  levelCoins: number;
  levelShards: number;
  collected: number[];
}

export interface Checkpoint extends Snapshot {
  /** Spawn id of the beacon, so it shows as lit after a respawn. */
  spawnId: number;
  x: number;
  y: number;
}

function emptySnapshot(): Snapshot {
  return { coins: 0, score: 0, levelCoins: 0, levelShards: 0, collected: [] };
}

/**
 * Run state that must survive a scene restart: lives, coins, score.
 *
 * Kept as a module singleton on purpose — restarting the GameScene (death,
 * retry) should not wipe the run.
 */
class GameState {
  lives = 3;
  /** Coins collected across the whole run (shown in the HUD). */
  coins = 0;
  score = 0;
  /** Coins collected in the current level (saved as the level best). */
  levelCoins = 0;
  currentLevelId = '';
  /** Data shards collected in the current level, and how many it has. */
  levelShards = 0;
  shardsTotal = 0;
  /** Spawn ids of pickups collected so far in this attempt (skipped on respawn). */
  collected = new Set<number>();
  /** The last checkpoint touched in the current level, if any. */
  checkpoint?: Checkpoint;
  /** Counters when the current level was entered; a full restart rolls back to these. */
  private levelStart: Snapshot = emptySnapshot();

  startRun(levelId: string): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.startLevel(levelId);
  }

  /** Entering a new level keeps lives/score, resets per-level counters. */
  startLevel(levelId: string): void {
    this.currentLevelId = levelId;
    this.levelCoins = 0;
    this.levelShards = 0;
    this.collected.clear();
    this.checkpoint = undefined;
    this.levelStart = this.snapshot();
  }

  /**
   * Retry the current level. Counters roll back to the last checkpoint (or the
   * level start), so pickups from the failed attempt can't be farmed.
   * `fromCheckpoint: false` is a full restart and forgets the checkpoint.
   */
  retryLevel(fromCheckpoint = true): void {
    if (!fromCheckpoint) this.checkpoint = undefined;
    this.restore(this.checkpoint ?? this.levelStart);
  }

  /** Record a checkpoint at pixel position x, y with the current counters. */
  setCheckpoint(spawnId: number, x: number, y: number): void {
    this.checkpoint = { ...this.snapshot(), spawnId, x, y };
  }

  private snapshot(): Snapshot {
    return {
      coins: this.coins,
      score: this.score,
      levelCoins: this.levelCoins,
      levelShards: this.levelShards,
      collected: [...this.collected],
    };
  }

  private restore(snap: Snapshot): void {
    this.coins = snap.coins;
    this.score = snap.score;
    this.levelCoins = snap.levelCoins;
    this.levelShards = snap.levelShards;
    this.collected = new Set(snap.collected);
    bus.emit('coins:changed', { coins: this.coins });
    bus.emit('score:changed', { score: this.score });
  }

  /** Score earned in the current level only (saved as the level best). */
  get levelScore(): number {
    return this.score - this.levelStart.score;
  }

  addCoin(): void {
    this.coins += 1;
    this.levelCoins += 1;
    this.addScore(10);
    bus.emit('coins:changed', { coins: this.coins });
  }

  /** Returns true when that was the last shard in the level. */
  addShard(): boolean {
    this.levelShards += 1;
    this.addScore(50);
    bus.emit('shards:changed', { shards: this.levelShards, total: this.shardsTotal });
    return this.levelShards >= this.shardsTotal;
  }

  addScore(points: number): void {
    this.score += points;
    bus.emit('score:changed', { score: this.score });
  }

  restoreLife(): boolean {
    if (this.lives >= 3 || this.lives <= 0) return false;
    this.lives++;
    bus.emit('lives:changed', { lives: this.lives });
    return true;
  }

  /** Returns true when the player still has lives left. */
  loseLife(): boolean {
    this.lives = Math.max(0, this.lives - 1);
    bus.emit('lives:changed', { lives: this.lives });
    return this.lives > 0;
  }

  reset(): void {
    this.lives = 3;
    this.coins = 0;
    this.score = 0;
    this.levelCoins = 0;
    this.currentLevelId = '';
    this.levelShards = 0;
    this.collected.clear();
    this.checkpoint = undefined;
    this.levelStart = emptySnapshot();
  }
}

export const gameState = new GameState();
