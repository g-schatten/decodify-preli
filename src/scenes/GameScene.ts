import { configureBonus } from '@/protocol/challenge';
import { director } from '@/protocol/director';
import { ProtocolSystem } from '@/protocol/ProtocolSystem';
import { CampaignMusic } from '@/expansion/music';
import Phaser from 'phaser';
import { DEPTH, GAME, SCENES } from '@/config/game';
import { TUNING } from '@/config/physics';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { bus } from '@/core/EventBus';
import { TEX } from '@/core/textures';
import { createPlayer } from '@/content/player';
import type { Checkpoint } from '@/entities/Checkpoint';
import type { Coin } from '@/entities/Coin';
import type { Enemy } from '@/entities/Enemy';
import type { Firewall } from '@/entities/Firewall';
import type { Shard } from '@/entities/Shard';
import type { MovingPlatform } from '@/entities/MovingPlatform';
import type { Npc } from '@/entities/Npc';
import type { Player } from '@/entities/Player';
import type { Spring } from '@/entities/Spring';
import { getLevel, nextLevel } from '@/levels/worlds';
import { gameState } from '@/systems/GameState';
import { input } from '@/systems/InputManager';
import { LevelManager } from '@/systems/LevelManager';
import { save } from '@/systems/SaveManager';
import { TuningPanel } from '@/ui/TuningPanel';
import type { LevelDef, RunResult } from '@/types';

export interface WorldGroups {
  coins: Phaser.Physics.Arcade.Group;
  enemies: Phaser.Physics.Arcade.Group;
  npcs: Phaser.Physics.Arcade.StaticGroup;
  springs: Phaser.Physics.Arcade.StaticGroup;
  hazards: Phaser.Physics.Arcade.StaticGroup;
  platforms: Phaser.Physics.Arcade.Group;
  glitch: Phaser.Physics.Arcade.StaticGroup;
  shards: Phaser.Physics.Arcade.Group;
  firewalls: Phaser.Physics.Arcade.StaticGroup;
  checkpoints: Phaser.Physics.Arcade.StaticGroup;
}

interface GameSceneData {
  levelId?: string;
  /**
   * Restarting the same level: `checkpoint` (death, `R`) respawns at the last
   * beacon; `full` (pause menu) starts over. Either way the failed attempt's
   * pickups are rolled back.
   */
  retry?: 'checkpoint' | 'full';
}

/**
 * The level scene: builds the world, owns the player, and resolves every
 * interaction (collect, stomp, hurt, bounce, finish).
 *
 * Deliberately flat — you can read it top to bottom. Systems live in
 * `src/systems` so this file stays about *rules*, not plumbing.
 */
export class GameScene extends Phaser.Scene {
  groups!: WorldGroups;
  level!: LevelManager;
  player!: Player;
  levelDef!: LevelDef;

  private protocol?: ProtocolSystem;
  private finished = false;
  private dying = false;
  private tuning?: TuningPanel;
  /** Last-seen platform positions, so we can compute their per-frame motion. */
  private platformPrev = new Map<MovingPlatform, { x: number; y: number }>();

  constructor() {
    super(SCENES.GAME);
  }

  create(data: GameSceneData): void {
    const levelId = data.levelId ?? gameState.currentLevelId;
    const original = getLevel(levelId);
    const def = original ? configureBonus(original, director.plan, director.seed) : undefined;
    if (!def) {
      this.scene.start(SCENES.LEVEL_SELECT);
      return;
    }

    this.levelDef = def;
    this.finished = false;
    this.dying = false;
    this.platformPrev.clear();
    if (data.retry && gameState.currentLevelId === def.id) {
      gameState.retryLevel(data.retry === 'checkpoint');
    } else gameState.startLevel(def.id);
    input.clearTransient();

    this.physics.world.gravity.y = TUNING.gravity;

    const theme = resolveTheme(def.theme);
    createBackground(this, theme, (def.map[0]?.length ?? 0) * GAME.TILE_SIZE);

    this.groups = {
      coins: this.physics.add.group({ allowGravity: false }),
      enemies: this.physics.add.group(),
      npcs: this.physics.add.staticGroup(),
      springs: this.physics.add.staticGroup(),
      hazards: this.physics.add.staticGroup(),
      platforms: this.physics.add.group({ allowGravity: false }),
      glitch: this.physics.add.staticGroup(),
      shards: this.physics.add.group({ allowGravity: false }),
      firewalls: this.physics.add.staticGroup(),
      checkpoints: this.physics.add.staticGroup(),
    };

    this.level = new LevelManager(this, def);
    this.level.build();
    gameState.shardsTotal = (def.objects ?? []).filter((o) => o.type === 'shard').length;
    if (gameState.shardsTotal > 0 && gameState.levelShards >= gameState.shardsTotal) {
      // Respawned after the last shard: the firewall is already down.
      this.groups.firewalls.getChildren().forEach((wall) => wall.destroy());
    }

    const checkpoint = gameState.checkpoint;
    for (const beacon of this.groups.checkpoints.getChildren()) {
      if (beacon.getData('spawnId') === checkpoint?.spawnId) (beacon as Checkpoint).light(false);
    }
    const spawn = checkpoint ?? this.level.tileToWorld(def.playerStart.x, def.playerStart.y);
    this.player = createPlayer(this, spawn.x, spawn.y);

    this.setupCamera();
    this.setupCollisions();

    // HUD is a parallel scene so it never scrolls or fades with the camera.
    this.scene.launch(SCENES.HUD, { levelId: def.id });
    this.scene.bringToTop(SCENES.HUD);

    bus.emit('level:started', {
      levelId: def.id,
      name: def.name,
      hint: def.hint,
      lives: gameState.lives,
      coins: gameState.coins,
      score: gameState.score,
    });

    this.bindKeys();
    this.protocol = def.protocol
      ? new ProtocolSystem(this, def.protocol, () => this.killPlayer())
      : undefined;
    if (!this.protocol) {
      // Levels without the protocol layer still get the soundtrack; ProtocolSystem owns its own.
      const music = new CampaignMusic(false);
      this.events.once('shutdown', () => music.stop());
    }

    // Losing window focus mid-jump is a cheap death; pause instead.
    const onBlur = () => this.pauseGame();
    this.game.events.on(Phaser.Core.Events.BLUR, onBlur);

    this.events.once('shutdown', () => {
      this.game.events.off(Phaser.Core.Events.BLUR, onBlur);
      this.input.keyboard?.removeAllListeners('keydown-ESC');
      this.input.keyboard?.removeAllListeners('keydown-P');
      this.input.keyboard?.removeAllListeners('keydown-R');
      this.input.keyboard?.removeAllListeners('keydown-BACKTICK');
      this.scene.stop(SCENES.HUD);
      this.tuning?.destroy();
      this.tuning = undefined;
    });
  }

  override update(time: number, delta: number): void {
    if (!this.level || !this.player) return;

    // Live-tunable gravity.
    this.physics.world.gravity.y = TUNING.gravity;

    if (this.finished || this.dying) return;

    this.player.update(time, delta);
    this.carryRiders();
    this.protocol?.update(delta);

    if (this.player.y > this.level.heightPx + 120) this.killPlayer();
  }

  /* ------------------------------------------------------------- setup */

  private setupCamera(): void {
    const cam = this.cameras.main;
    cam.setBounds(0, 0, this.level.widthPx, Math.max(this.level.heightPx, GAME.HEIGHT));
    cam.startFollow(this.player, true, 0.14, 0.14);
    cam.setDeadzone(150, 90);
    cam.fadeIn(220, 0, 0, 0);
  }

  private setupCollisions(): void {
    this.physics.add.collider(this.player, this.level.solids);
    this.physics.add.collider(this.player, this.level.oneways);
    this.physics.add.collider(this.player, this.groups.platforms);
    this.physics.add.collider(this.player, this.groups.glitch);
    this.physics.add.collider(this.player, this.groups.firewalls);

    this.physics.add.collider(this.groups.enemies, this.level.solids);
    this.physics.add.collider(this.groups.enemies, this.level.oneways);
    this.physics.add.collider(this.groups.enemies, this.groups.platforms);
    this.physics.add.collider(this.groups.enemies, this.groups.glitch);
    this.physics.add.collider(this.groups.enemies, this.groups.firewalls);
    this.physics.add.collider(this.groups.enemies, this.groups.enemies);

    this.physics.add.overlap(this.player, this.groups.coins, (_p, object) => {
      this.handleCoin(object as Coin);
    });

    this.physics.add.overlap(this.player, this.groups.shards, (_p, object) => {
      this.handleShard(object as Shard);
    });

    this.physics.add.overlap(this.player, this.groups.enemies, (_p, object) => {
      this.handleEnemy(object as Enemy);
    });

    this.physics.add.overlap(this.player, this.groups.hazards, () => {
      this.killPlayer();
    });

    this.physics.add.overlap(this.player, this.groups.springs, (_p, object) => {
      this.handleSpring(object as Spring);
    });

    this.physics.add.overlap(this.player, this.groups.checkpoints, (_p, object) => {
      this.handleCheckpoint(object as Checkpoint);
    });

    this.physics.add.overlap(this.player, this.groups.npcs, (_p, object) => {
      (object as Npc).talk(this.time.now);
    });

    if (this.level.goal) {
      this.physics.add.overlap(this.player, this.level.goal, () => {
        this.completeLevel();
      });
    }
  }

  private bindKeys(): void {
    this.input.keyboard?.on('keydown-ESC', () => this.pauseGame());
    this.input.keyboard?.on('keydown-P', () => this.pauseGame());
    this.input.keyboard?.on('keydown-R', () => {
      if (!this.finished && !this.dying)
        this.scene.restart({ levelId: this.levelDef.id, retry: 'checkpoint' });
    });
    this.input.keyboard?.on('keydown-BACKTICK', () => {
      if (!this.tuning) this.tuning = new TuningPanel(this);
      this.tuning.toggle();
    });
  }

  /* ------------------------------------------------------- interaction */

  private handleCoin(coin: Coin): void {
    if (!coin.collect()) return;
    gameState.collected.add(coin.getData('spawnId') as number);
    gameState.addCoin();
    this.burst(coin.x, coin.y, 0xffd166, 6);
  }

  private handleShard(shard: Shard): void {
    if (!shard.collect()) return;
    gameState.collected.add(shard.getData('spawnId') as number);
    this.burst(shard.x, shard.y, 0x27d8ff, 10);
    if (!gameState.addShard()) return;

    // Last shard: every firewall in the level dissolves.
    for (const wall of this.groups.firewalls.getChildren()) (wall as Firewall).dissolve();
    this.cameras.main.shake(220, 0.006);
    this.cameras.main.flash(220, 39, 216, 255);
    bus.emit('toast', { text: 'All shards decoded. Firewall down!' });
  }

  private handleCheckpoint(beacon: Checkpoint): void {
    if (this.dying || !beacon.light()) return;
    // Respawn standing on the beacon's base, not at the player's mid-jump position.
    gameState.setCheckpoint(beacon.getData('spawnId') as number, beacon.x, beacon.y + 16);
    this.burst(beacon.x, beacon.y - 20, 0x27d8ff, 10);
    bus.emit('toast', { text: 'Checkpoint saved.' });
  }

  private handleEnemy(enemy: Enemy): void {
    if (!enemy.alive || this.dying || this.finished) return;

    const player = this.player;
    const stomping = player.body.velocity.y > 40 && player.body.bottom <= enemy.body.top + 18;

    if (stomping) {
      enemy.kill();
      player.bounce();
      gameState.addScore(enemy.points);
      this.burst(enemy.x, enemy.y, 0x9a6cff, 8);
      this.cameras.main.shake(70, 0.0035);
      return;
    }

    if (!player.hurt(enemy.x, this.time.now)) return;
    this.burst(player.x, player.y, 0xff6b6b, 5);
    if (!gameState.loseLife()) this.gameOver();
  }

  private handleSpring(spring: Spring): void {
    const player = this.player;
    // Only launch when not already travelling upward: avoids re-triggering.
    if (player.body.velocity.y < -50 || !spring.canTrigger()) return;
    spring.trigger();
    player.springBounce();
    this.burst(spring.x, spring.y - 8, 0xff8ba5, 6);
  }

  /* ------------------------------------------------------------- state */

  private killPlayer(): void {
    if (this.dying || this.finished) return;
    if (this.protocol) {
      if (this.protocol.respawn()) return;
      this.dying = true;
      this.player.kill();
      this.time.delayedCall(500, () => this.gameOver());
      return;
    }
    this.dying = true;

    this.player.kill();
    const alive = gameState.loseLife();
    this.cameras.main.shake(140, 0.009);

    this.time.delayedCall(780, () => {
      if (alive) this.scene.restart({ levelId: this.levelDef.id, retry: 'checkpoint' });
      else this.gameOver();
    });
  }

  private gameOver(): void {
    if (this.finished) return;
    // Lock input and the goal for the game-over delay: 0 lives means no more play.
    this.dying = true;
    this.player.kill();
    this.time.delayedCall(120, () => this.finishRun('gameover'));
  }

  private completeLevel(): void {
    if (this.finished || this.dying) return;
    if (this.protocol && !this.protocol.canFinish()) return;
    this.finished = true;

    this.player.body.setVelocity(0, 0);
    this.player.body.enable = false;

    if (this.protocol?.coopActive) {
      // Co-op: both players must reach the exit. The room advances both of us together.
      this.protocol.coopFinish();
      const watch = this.time.addEvent({
        delay: 500,
        loop: true,
        callback: () => {
          // Partner link lost while waiting: finish solo rather than hang at the exit.
          if (this.protocol?.coopActive) return;
          watch.remove();
          this.celebrateAndFinish();
        },
      });
      return;
    }
    this.celebrateAndFinish();
  }

  /**
   * The co-op room moved on: both players reached the exit. Record this clear,
   * then load the next stage together, or show results after the last one.
   */
  coopAdvance(nextLevelId: string, campaignComplete: boolean): void {
    if (campaignComplete) {
      this.celebrateAndFinish();
      return;
    }
    this.recordClear();
    this.protocol?.finish();
    this.cameras.main.flash(180, 255, 255, 255);
    gameState.startLevel(nextLevelId);
    this.time.delayedCall(450, () => this.scene.restart({ levelId: nextLevelId }));
  }

  private recordClear(): void {
    save.recordBest(this.levelDef.id, {
      coins: gameState.levelCoins,
      score: gameState.levelScore,
    });

    const next = nextLevel(this.levelDef.id);
    if (next) save.unlock(next.id);

    bus.emit('level:complete', {
      levelId: this.levelDef.id,
      coins: gameState.levelCoins,
      score: gameState.score,
      lives: gameState.lives,
    });
  }

  private celebrateAndFinish(): void {
    this.recordClear();

    this.burst(this.player.x, this.player.y - 24, 0x7ef2d0, 18);
    this.cameras.main.flash(180, 255, 255, 255);

    this.time.delayedCall(550, () => this.finishRun('complete'));
  }

  private finishRun(outcome: RunResult['outcome']): void {
    if (this.finished && outcome === 'gameover') return;
    this.finished = true;

    const result: RunResult = {
      telemetry: outcome === 'complete' ? this.protocol?.finish() : this.protocol?.stats,
      outcome,
      levelId: this.levelDef.id,
      coins: gameState.coins,
      score: gameState.score,
      lives: outcome === 'gameover' ? 0 : gameState.lives,
    };

    this.scene.stop(SCENES.HUD);
    this.scene.start(SCENES.RESULT, result);
  }

  private pauseGame(): void {
    if (this.finished || this.dying) return;
    if (!this.scene.isActive()) return;
    this.scene.pause();
    this.scene.launch(SCENES.PAUSE, { levelId: this.levelDef.id });
    // The HUD is brought to top on level start; the overlay must sit above it.
    this.scene.bringToTop(SCENES.PAUSE);
  }

  /* -------------------------------------------------------- platform ride */

  /**
   * Carry whoever stands on a moving platform by its per-frame motion.
   *
   * We cannot use `platform.body.deltaX()` here: Arcade resets its delta after
   * the physics step, so by the time the scene's `update` runs it is always 0.
   * Instead we remember where each platform was last frame and move the rider
   * by the difference.
   */
  private carryRiders(): void {
    const body = this.player.body;
    const seen = new Set<MovingPlatform>();

    for (const child of this.groups.platforms.getChildren()) {
      const platform = child as MovingPlatform;
      const platformBody = platform.body;
      if (!platformBody || !platformBody.enable) continue;

      seen.add(platform);
      const prev = this.platformPrev.get(platform);
      const dx = prev ? platform.x - prev.x : 0;
      const dy = prev ? platform.y - prev.y : 0;
      this.platformPrev.set(platform, { x: platform.x, y: platform.y });
      if (dx === 0 && dy === 0) continue;

      if (!body.blocked.down) continue;
      if (Math.abs(body.bottom - platformBody.top) > 8) continue;
      if (body.right <= platformBody.left || body.left >= platformBody.right) continue;

      this.player.x += dx;
      this.player.y += dy;
    }

    for (const platform of this.platformPrev.keys()) {
      if (!seen.has(platform)) this.platformPrev.delete(platform);
    }
  }

  /* ------------------------------------------------------------ effects */

  private burst(x: number, y: number, tint: number, quantity: number): void {
    const emitter = this.add.particles(x, y, TEX.particle, {
      speed: { min: 60, max: 190 },
      angle: { min: 200, max: 340 },
      lifespan: 420,
      gravityY: 520,
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      tint,
      emitting: false,
    });
    emitter.setDepth(DEPTH.effects);
    emitter.explode(quantity);
    this.time.delayedCall(700, () => emitter.destroy());
  }
}
