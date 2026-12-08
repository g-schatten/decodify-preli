import Phaser from 'phaser';
import { DEPTH } from '@/config/game';
import { TEX } from '@/core/textures';
import { glitchPhase, type GlitchTiming } from '@/utils/glitch';
import type { GameScene } from '@/scenes/GameScene';

/**
 * A solid block that phases in and out of existence on a timer.
 *
 * It jitters and flickers during the warning window, so the timing is always
 * readable, and it never rematerialises inside the player: if the player is
 * standing where it would reappear, it waits until they leave.
 */
export class GlitchBlock extends Phaser.Physics.Arcade.Sprite {
  declare body: Phaser.Physics.Arcade.StaticBody;

  private readonly homeX: number;
  private solid = true;

  constructor(
    scene: GameScene,
    x: number,
    y: number,
    private readonly timing: GlitchTiming,
  ) {
    super(scene, x, y, TEX.glitchBlock);
    this.homeX = x;
    scene.add.existing(this);
    scene.physics.add.existing(this, true);
    this.setDepth(DEPTH.tiles + 1);
    scene.groups.glitch.add(this);
  }

  override preUpdate(time: number, delta: number): void {
    super.preUpdate(time, delta);
    const phase = glitchPhase(time, this.timing);

    if (phase === 'off') this.setSolid(false);
    else if (!this.solid && !this.overlapsPlayer()) this.setSolid(true);

    if (!this.solid) {
      this.x = this.homeX;
      this.setAlpha(0.14);
    } else if (phase === 'warn') {
      this.x = this.homeX + Phaser.Math.Between(-2, 2);
      this.setAlpha(Math.random() < 0.3 ? 0.35 : 1);
    } else {
      this.x = this.homeX;
      this.setAlpha(1);
    }
  }

  private setSolid(solid: boolean): void {
    if (this.solid === solid) return;
    this.solid = solid;
    this.body.enable = solid;
    this.emit(solid ? 'appear' : 'vanish');
  }

  private overlapsPlayer(): boolean {
    const player = (this.scene as GameScene).player;
    if (!player || player.dead) return false;
    const b = player.body;
    const half = this.body.width / 2;
    return (
      b.right > this.homeX - half &&
      b.left < this.homeX + half &&
      b.bottom > this.y - half &&
      b.top < this.y + half
    );
  }
}
