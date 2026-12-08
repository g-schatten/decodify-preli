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
});
