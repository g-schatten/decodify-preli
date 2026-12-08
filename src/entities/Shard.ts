import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A data shard. Collect every shard in a level to dissolve its firewalls.
 * Lives in `scene.groups.shards`; the game scene handles the pickup.
 */
export class Shard extends Phaser.Physics.Arcade.Image {
  declare body: Phaser.Physics.Arcade.Body;

  collected = false;

  constructor(scene: GameScene, x: number, y: number) {
    super(scene, x, y, TEX.shard);
    scene.add.existing(this);
    scene.physics.add.existing(this);

    this.setDepth(DEPTH.items);
    this.body.setAllowGravity(false);
    this.body.setImmovable(true);
    this.body.setSize(18, 22);

    scene.groups.shards.add(this);

    scene.tweens.add({
      targets: this,
      y: y - 5,
      angle: { from: -6, to: 6 },
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  collect(): boolean {
    if (this.collected) return false;
    this.collected = true;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      y: this.y - 24,
      alpha: 0,
      scale: 2,
      angle: 180,
      duration: 320,
      onComplete: () => this.destroy(),
    });
    return true;
  }
}
