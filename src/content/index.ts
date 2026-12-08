import { registerEntity } from '@/core/Registry';
import { DEFAULT_GLITCH } from '@/utils/glitch';
import { Checkpoint } from '@/entities/Checkpoint';
import { Coin } from '@/entities/Coin';
import { Firewall } from '@/entities/Firewall';
import { Shard } from '@/entities/Shard';
import { GlitchBlock } from '@/entities/GlitchBlock';
import { Goal } from '@/entities/Goal';
import { MovingPlatform } from '@/entities/MovingPlatform';
import { Npc } from '@/entities/Npc';
import { Glitchling } from '@/entities/enemies/Glitchling';
import { Walker } from '@/entities/enemies/Walker';

/**
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  YOUR GAME LIVES HERE                                            │
 * └──────────────────────────────────────────────────────────────────┘
 *
 * Every object in a level JSON is created by a factory registered below.
 * `"type": "coin"` in JSON -> the coin factory -> `new Coin(...)`.
 *
 * The built-ins are registered first. Add your own in the PARTICIPANT ZONE.
 *
 * The factory receives pixel coordinates (the level loader has already
 * converted the tile position for you).
 */

/* ------------------------------------------------------------ built-ins */

registerEntity('coin', (scene, spec) => new Coin(scene, spec.x, spec.y));

registerEntity('enemy.walker', (scene, spec) => new Walker(scene, spec.x, spec.y));

registerEntity('goal', (scene, spec) => new Goal(scene, spec.x, spec.y));

registerEntity('platform.moving', (scene, spec) => {
  return new MovingPlatform(scene, spec.x, spec.y, {
    dx: Number(spec.dx ?? 0),
    dy: Number(spec.dy ?? 0),
    speed: Number(spec.speed ?? 80),
  });
});

registerEntity('npc.keeper', (scene, spec) => {
  return new Npc(scene, spec.x, spec.y, {
    name: String(spec.name ?? 'Keeper'),
    lines: Array.isArray(spec.lines) ? spec.lines.map(String) : [],
    // Optional: `"texture": "npc-smith"` in level JSON after preloading
    // `assets/npc-smith.png`. See docs/CHARACTERS.md.
    texture: typeof spec.texture === 'string' ? spec.texture : undefined,
  });
});

/* ------------------------------------------------- PARTICIPANT ZONE ___ */

/** `enemy.glitch`: teleports up to `blink` tiles (default 3) every `rest` ms (default 2400). */
registerEntity('enemy.glitch', (scene, spec) => {
  return new Glitchling(scene, spec.x, spec.y, Number(spec.blink ?? 3), Number(spec.rest ?? 2400));
});

registerEntity('checkpoint', (scene, spec) => new Checkpoint(scene, spec.x, spec.y));

registerEntity('shard', (scene, spec) => new Shard(scene, spec.x, spec.y));

/** `firewall`: `x, y` is the bottom tile, `h` tiles tall (default 3). */
registerEntity('firewall', (scene, spec) => {
  return new Firewall(scene, spec.x, spec.y, Math.max(1, Number(spec.h ?? 3)));
});

/**
 * `glitch.block`: phases in and out. `w` places a row of blocks, each one
 * `step` ms later than the last, so a bridge can vanish from one end to the other.
 * Returns the first block; the rest register themselves in `groups.glitch`.
 */
registerEntity('glitch.block', (scene, spec) => {
  const count = Math.max(1, Math.floor(Number(spec.w ?? 1)));
  const step = Number(spec.step ?? 0);
  const timing = {
    period: Number(spec.period ?? DEFAULT_GLITCH.period),
    offset: Number(spec.offset ?? DEFAULT_GLITCH.offset),
    onFraction: Number(spec.onFraction ?? DEFAULT_GLITCH.onFraction),
    warnMs: Number(spec.warnMs ?? DEFAULT_GLITCH.warnMs),
  };
  const size = scene.level.tileSize;
  const blocks = Array.from(
    { length: count },
    (_, i) =>
      new GlitchBlock(scene, spec.x + i * size, spec.y, {
        ...timing,
        offset: timing.offset + i * step,
      }),
  );
  return blocks[0]!;
});

// TODO(workshop): register your NPC here (challenge 1).
// TODO(workshop): register your enemy here (challenge 2).
// TODO(workshop): register your collectible here (challenge 6).
//
// One line each. The walkthroughs are in docs/CHALLENGES.md.
//
// Pattern:
//   import { MyThing } from '@/entities/MyThing';
//   registerEntity('my.thing', (scene, spec) => new MyThing(scene, spec.x, spec.y));

/**
 * A second NPC type. Copy this pattern for your own characters.
 *
 *   import { Npc } from '@/entities/Npc';
 *
 *   registerEntity('npc.smith', (scene, spec) =>
 *     new Npc(scene, spec.x, spec.y, {
 *       name: 'Smith',
 *       lines: ['I fix things.', 'Mostly things I broke.'],
 *     }),
 *   );
 *
 * Then in any level JSON:
 *
 *   { "type": "npc.smith", "x": 12, "y": 13 }
 */

/**
 * Your first enemy. Copy `Walker` (src/entities/enemies/Walker.ts) to a new
 * file, change how it moves, then register it here.
 *
 *   import { MySlime } from '@/entities/enemies/MySlime';
 *   registerEntity('enemy.slime', (scene, spec) => new MySlime(scene, spec.x, spec.y));
 */

// Nothing else needed: importing this file runs the registrations.
