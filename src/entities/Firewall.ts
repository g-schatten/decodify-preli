import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A wall that blocks the way until every shard in the level is collected.
 *
 * `x, y` is the bottom tile; the wall extends `h` tiles upward.
 */
export class Firewall extends Phaser.GameObjects.TileSprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  constructor(scene: GameScene, x: number, y: number, heightTiles: number) {
    const size = scene.level.tileSize;
    const h = heightTiles * size;
    super(scene, x, y + size / 2 - h / 2, size, h, TEX.firewall);
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.hazards);
    scene.groups.firewalls.add(this);

    // Scrolling texture reads as an active barrier.
    scene.tweens.add({ targets: this, tilePositionY: -64, duration: 900, repeat: -1 });
  }

  dissolve(): void {
    if (!this.body.enable) return;
    this.body.enable = false;
    this.scene.tweens.killTweensOf(this);
    this.scene.tweens.add({
      targets: this,
      alpha: 0,
      scaleX: 0.1,
      duration: 500,
      ease: 'Cubic.easeIn',
      onComplete: () => this.destroy(),
    });
  }
}
