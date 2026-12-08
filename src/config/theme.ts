import { TEX } from '@/core/textures';
import type { Theme, ThemeName } from '@/types';

/**
 * Visual themes. A level picks one with `"theme": "cave"`.
 *
 * Colours are plain numbers so you can pass them straight to Phaser.
 * Add a theme here and it is instantly usable in any level JSON.
 */
export const THEMES: Record<ThemeName, Theme> = {
  // TODO(workshop): add your own theme here (challenge 7).
  meadow: {
    sky: 0x19384b,
    hillFar: 0x234a51,
    hillNear: 0x193740,
    cloud: 0x365c64,
    accent: 0x3f8f4a,
  },
  cave: {
    sky: 0x191a2b,
    hillFar: 0x2b2d46,
    hillNear: 0x3a3d5c,
    cloud: 0x4b4e73,
    accent: 0x8f7bd8,
  },
  dusk: {
    sky: 0x211c46,
    hillFar: 0x5b3f74,
    hillNear: 0x7c4f7e,
    cloud: 0x5a4879,
    accent: 0xe38f5c,
  },
  /** World 2: the corrupted build. Circuit-board tiles over a server-rack skyline. */
  glitch: {
    sky: 0x0a0e24,
    hillFar: 0x151a3d,
    hillNear: 0x1f1747,
    cloud: 0x27d8ff,
    accent: 0xff2e88,
    tiles: { top: TEX.circuitTop, fill: TEX.circuitFill, oneway: TEX.circuitOneway },
    backdrop: 'circuit',
  },
};

export function resolveTheme(name?: string): Theme {
  if (name && name in THEMES) return THEMES[name as ThemeName];
  return THEMES.meadow;
}
