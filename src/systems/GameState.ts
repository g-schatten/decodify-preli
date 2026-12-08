import { bus } from '@/core/EventBus';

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
  /** Run counters when the current level was entered; a retry rolls back to these. */
  private levelStart = { coins: 0, score: 0 };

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
    this.levelStart = { coins: this.coins, score: this.score };
  }

  /**
   * Retry the current level after a death or restart. Coins and score earned
   * in the failed attempt are rolled back, so restarting can't farm score.
   */
  retryLevel(): void {
    this.coins = this.levelStart.coins;
    this.score = this.levelStart.score;
    this.levelCoins = 0;
    this.levelShards = 0;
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
    this.levelStart = { coins: 0, score: 0 };
  }
}

export const gameState = new GameState();
