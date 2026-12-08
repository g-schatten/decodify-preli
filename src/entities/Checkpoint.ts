import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A save beacon. Touching it lights it; dying then respawns the player here
 * with the coins, shards and score they had at that moment.
 */
export class Checkpoint extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  lit = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y - 16, TEX.checkpoint, 0);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.items);
    this.body.setSize(24, 60);
    scene.groups.checkpoints.add(this);
  }

  /** Light the beacon. Returns false if it was already lit. */
  light(animate = true): boolean {
    if (this.lit) return false;
    this.lit = true;
    this.setFrame(1);
    if (animate) {
      this.scene.tweens.add({
        targets: this,
        scaleX: 1.25,
        scaleY: 1.25,
        duration: 110,
        yoyo: true,
      });
    }
    return true;
  }
}
