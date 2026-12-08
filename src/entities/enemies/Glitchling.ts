import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { Enemy } from '@/entities/Enemy';
import type { GameScene } from '@/scenes/GameScene';

type Mode = 'patrol' | 'charge';

const CHARGE_MS = 520;

/**
 * A corrupted process. Patrols like a walker, then flickers and teleports up
 * to `blink` tiles ahead. It only lands on solid floor with open space above,
 * so it never ends inside a wall or over a pit. Stompable.
 */
export class Glitchling extends Enemy {
  private dir = -1;
  private mode: Mode = 'patrol';
  private modeUntil: number;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    private readonly blinkTiles: number,
    private readonly restMs: number,
  ) {
    super(scene, x, y, TEX.glitchling, 0);
    this.body.setSize(24, 24);
    this.body.setOffset(4, 8);
    this.speed = 54;
    this.points = 150;
    this.play('glitchling-walk');
    scene.groups.enemies.add(this);
    // Desync a group of glitchlings so they don't blink together.
    this.modeUntil = scene.time.now + restMs * (0.5 + Math.random() * 0.5);
  }

  protected tick(time: number, _delta: number): void {
    const level = (this.scene as GameScene).level;

    if (this.mode === 'charge') {
      this.setVelocityX(0);
      const flicker = Math.random() < 0.5;
      this.setAlpha(flicker ? 0.3 : 1);
      if (flicker) this.setTint(0x27d8ff);
      else this.clearTint();
      if (time >= this.modeUntil) this.blink();
      return;
    }

    if (this.body.blocked.left) this.dir = 1;
    if (this.body.blocked.right) this.dir = -1;
    const aheadX = this.x + this.dir * (this.body.halfWidth + 4);
    if (level && !level.isSolidAt(aheadX, this.body.bottom + 4)) this.dir *= -1;

    this.setVelocityX(this.dir * this.speed);
    this.setFlipX(this.dir > 0);

    if (time >= this.modeUntil && this.body.blocked.down) {
      this.mode = 'charge';
      this.modeUntil = time + CHARGE_MS;
      this.emit('charge');
    }
  }

  private blink(): void {
    this.mode = 'patrol';
    this.modeUntil = this.scene.time.now + this.restMs;
    this.setAlpha(1);
    this.clearTint();

    const target = this.findLanding();
    if (target === null) {
      this.dir *= -1;
      return;
    }

    // Afterimage where it was.
    const ghost = this.scene.add
      .image(this.x, this.y, TEX.glitchling, 0)
      .setFlipX(this.flipX)
      .setTint(0xff2e88)
      .setAlpha(0.6)
      .setDepth(DEPTH.enemies - 1);
    this.scene.tweens.add({
      targets: ghost,
      alpha: 0,
      scaleX: 1.6,
      duration: 380,
      onComplete: () => ghost.destroy(),
    });

    this.body.reset(target, this.y);
    this.emit('blink');
  }

  /** The farthest x up to `blinkTiles` ahead that has floor and headroom. */
  private findLanding(): number | null {
    const level = (this.scene as GameScene).level;
    if (!level) return null;
    const tile = level.tileSize;
    const footY = this.body.bottom + 4;
    for (let n = this.blinkTiles; n >= 1; n--) {
      const x = this.x + this.dir * n * tile;
      if (x < tile || x > level.widthPx - tile) continue;
      const floor = level.isSolidAt(x, footY);
      const open = !level.isSolidAt(x, this.y) && !level.isSolidAt(x, this.body.top);
      if (floor && open) return x;
    }
    return null;
  }
}
