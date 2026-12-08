import { beforeEach, describe, expect, it } from 'vitest';
import { gameState } from '@/systems/GameState';

describe('GameState', () => {
  beforeEach(() => gameState.startRun('1-1'));

  it('rolls back coins and score from a failed attempt on retry', () => {
    gameState.addCoin();
    gameState.addCoin();
    gameState.retryLevel();
    expect(gameState.coins).toBe(0);
    expect(gameState.score).toBe(0);
    expect(gameState.levelCoins).toBe(0);
  });

  it('keeps earlier levels when retrying a later one', () => {
    gameState.addCoin();
    gameState.startLevel('1-2');
    gameState.addScore(100);
    gameState.retryLevel();
    expect(gameState.coins).toBe(1);
    expect(gameState.score).toBe(10);
  });

  it('reports only the current level score as levelScore', () => {
    gameState.addScore(50);
    gameState.startLevel('1-2');
    gameState.addScore(30);
    expect(gameState.levelScore).toBe(30);
  });

  it('respawns at a checkpoint with the counters and pickups it saved', () => {
    gameState.addCoin();
    gameState.collected.add(4);
    gameState.setCheckpoint(9, 100, 200);
    gameState.addCoin();
    gameState.collected.add(5);
    gameState.retryLevel();
    expect(gameState.coins).toBe(1);
    expect([...gameState.collected]).toEqual([4]);
    expect(gameState.checkpoint?.x).toBe(100);
  });

  it('forgets the checkpoint on a full restart', () => {
    gameState.addCoin();
    gameState.setCheckpoint(9, 100, 200);
    gameState.retryLevel(false);
    expect(gameState.coins).toBe(0);
    expect(gameState.checkpoint).toBeUndefined();
    expect(gameState.collected.size).toBe(0);
  });
});
