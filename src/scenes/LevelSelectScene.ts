import Phaser from 'phaser';
import { GAME, SCENES } from '@/config/game';
import { resolveTheme } from '@/config/theme';
import { createBackground } from '@/core/background';
import { WORLDS, type World } from '@/levels/worlds';
import { save } from '@/systems/SaveManager';
import { gameState } from '@/systems/GameState';
import type { LevelDef } from '@/types';

interface Card {
  level: LevelDef;
  container: Phaser.GameObjects.Container;
  frame: Phaser.GameObjects.Rectangle;
  locked: boolean;
}

/**
 * Level select. Shows every level in the world, greys out locked ones, and
 * starts the chosen level. Progression is read from the save file.
 */
export class LevelSelectScene extends Phaser.Scene {
  private cards: Card[] = [];
  private selected = 0;
  private worldIndex = 0;

  constructor() {
    super(SCENES.LEVEL_SELECT);
  }

  create(data: { world?: number; unlocked?: boolean } = {}): void {
    // Scene instances are reused: clear last visit's cards or they stack up.
    this.cards = [];
    this.selected = 0;
    this.worldIndex = Phaser.Math.Clamp(data.world ?? this.worldIndex, 0, WORLDS.length - 1);

    const theme = resolveTheme(WORLDS[this.worldIndex]?.levels[0]?.theme);
    createBackground(this, theme, GAME.WIDTH);

    this.add
      .text(GAME.WIDTH / 2, 64, 'Choose a Level', {
        fontFamily: GAME.FONT,
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#ffffff',
        stroke: '#1b2430',
        strokeThickness: 8,
      })
      .setOrigin(0.5);

    this.add
      .text(GAME.WIDTH / 2, 106, 'Beat a level to unlock the next one', {
        fontFamily: GAME.FONT,
        fontSize: '16px',
        color: '#e6f0ff',
      })
      .setOrigin(0.5);

    const world = WORLDS[this.worldIndex]!;
    // One clickable tab per world, so World 2 is visible without knowing the ▲▼ keys.
    const tabWidth = 300;
    WORLDS.forEach((w, i) => {
      const active = i === this.worldIndex;
      const x = GAME.WIDTH / 2 + (i - (WORLDS.length - 1) / 2) * (tabWidth + 16);
      this.add
        .rectangle(x, 176, tabWidth, 34, active ? 0x1f2d40 : 0x0b1220, active ? 0.95 : 0.7)
        .setStrokeStyle(2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.25)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => {
          if (!active) this.scene.restart({ world: i });
        });
      this.add
        .text(x, 176, `WORLD ${w.id} · ${w.name.toUpperCase()}`, {
          fontFamily: GAME.MONO,
          fontSize: '14px',
          color: active ? '#ffe9a8' : '#9fb4cc',
        })
        .setOrigin(0.5);
    });

    world.levels.forEach((level, localIndex) => {
      this.createCard(world, level, localIndex, 320);
    });

    if (data.unlocked) {
      this.add
        .text(GAME.WIDTH / 2, 438, 'All levels unlocked', {
          fontFamily: GAME.FONT,
          fontSize: '16px',
          color: '#7ef2d0',
        })
        .setOrigin(0.5);
    }

    this.add
      .text(
        GAME.WIDTH / 2,
        GAME.HEIGHT - 34,
        '← →  select     ▲ ▼  world     ENTER  play     U  unlock all     ESC  back',
        { fontFamily: GAME.MONO, fontSize: '13px', color: '#dbe7ff' },
      )
      .setOrigin(0.5);

    this.select(0);

    this.input.keyboard?.on('keydown-LEFT', () => this.move(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.move(1));
    this.input.keyboard?.on('keydown-UP', () => this.page(-1));
    this.input.keyboard?.on('keydown-DOWN', () => this.page(1));
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-SPACE', () => this.startSelected());
    this.input.keyboard?.on('keydown-U', () => {
      save.unlockAll(WORLDS.flatMap((w) => w.levels.map((l) => l.id)));
      this.scene.restart({ world: this.worldIndex, unlocked: true });
    });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start(SCENES.TITLE));
    this.input.keyboard?.on('keydown', (event: KeyboardEvent) => {
      const match = /^Digit([1-9])$/.exec(event.code);
      if (!match) return;
      const index = Number(match[1]) - 1;
      if (index < this.cards.length) {
        this.select(index);
        this.startSelected();
      }
    });
  }

  private createCard(world: World, level: LevelDef, localIndex: number, y: number): void {
    const unlocked = save.isUnlocked(level.id);
    const width = 142;
    const height = 168;
    const gap = 12;
    const total = world.levels.length * width + (world.levels.length - 1) * gap;
    const x = GAME.WIDTH / 2 - total / 2 + width / 2 + localIndex * (width + gap);

    const frame = this.add.rectangle(0, 0, width, height, 0x16202e, 0.92).setOrigin(0.5);
    frame.setStrokeStyle(2, 0xffffff, 0.2);

    const number = this.add
      .text(0, -height / 2 + 8, level.id, {
        fontFamily: GAME.MONO,
        fontSize: '13px',
        color: '#9fb4cc',
      })
      .setOrigin(0.5, 0);

    const name = this.add
      .text(0, -22, level.name, {
        fontFamily: GAME.FONT,
        fontSize: '17px',
        color: unlocked ? '#ffffff' : '#7d8ea6',
        align: 'center',
        wordWrap: { width: width - 14 },
      })
      .setOrigin(0.5);

    const best = save.bestFor(level.id);
    const stats = this.add
      .text(0, 34, best ? `best ${best.score} pts` : 'not played yet', {
        fontFamily: GAME.MONO,
        fontSize: '10px',
        color: '#b9c9dd',
        align: 'center',
      })
      .setOrigin(0.5);

    const badge = this.add
      .text(
        0,
        height / 2 - 26,
        unlocked ? 'PLAY' : `LOCKED · finish ${this.previousId(level.id)}`,
        {
          fontFamily: GAME.FONT,
          fontSize: '14px',
          fontStyle: 'bold',
          color: unlocked ? '#7ef2d0' : '#c98a8a',
        },
      )
      .setOrigin(0.5);

    const container = this.add.container(x, y, [frame, number, name, stats, badge]);
    container.setSize(width, height);
    container.setInteractive({ useHandCursor: true });

    const cardIndex = this.cards.length;
    container.on('pointerover', () => this.select(cardIndex));
    container.on('pointerdown', () => {
      this.select(cardIndex);
      this.startSelected();
    });

    this.cards.push({ level, container, frame, locked: !unlocked });
  }

  private select(index: number): void {
    if (this.cards.length === 0) return;
    this.selected = (index + this.cards.length) % this.cards.length;
    this.cards.forEach((card, i) => {
      const active = i === this.selected;
      card.frame.setStrokeStyle(active ? 3 : 2, active ? 0xffd166 : 0xffffff, active ? 0.95 : 0.2);
      card.frame.setFillStyle(active ? 0x1f2d40 : 0x16202e, 0.94);
    });
  }

  /** The level that unlocks this one. */
  private previousId(levelId: string): string {
    const ids = WORLDS.flatMap((w) => w.levels.map((l) => l.id));
    return ids[ids.indexOf(levelId) - 1] ?? '';
  }

  private page(delta: number): void {
    const next = this.worldIndex + delta;
    if (next < 0 || next >= WORLDS.length) return;
    this.scene.restart({ world: next });
  }

  private move(delta: number): void {
    this.select(this.selected + delta);
  }

  private startSelected(): void {
    const card = this.cards[this.selected];
    if (!card) return;

    if (card.locked) {
      this.cameras.main.shake(120, 0.004);
      return;
    }

    gameState.startRun(card.level.id);
    this.scene.start(SCENES.GAME, { levelId: card.level.id });
  }
}
