/**
 * Timing for glitch blocks. Pure maths, no Phaser, so it is unit-tested.
 *
 * A block cycles every `period` ms. It is solid for the first
 * `period * onFraction` ms of the cycle, the last `warnMs` of which are a
 * visible warning, then it is gone for the rest of the cycle.
 */
export interface GlitchTiming {
  period: number;
  offset: number;
  onFraction: number;
  warnMs: number;
}

export type GlitchPhase = 'on' | 'warn' | 'off';

export const DEFAULT_GLITCH: GlitchTiming = {
  period: 3200,
  offset: 0,
  onFraction: 0.6,
  warnMs: 650,
};

export function glitchPhase(time: number, timing: GlitchTiming): GlitchPhase {
  const { period, offset, onFraction, warnMs } = timing;
  const local = (((time - offset) % period) + period) % period;
  const onMs = period * onFraction;
  if (local >= onMs) return 'off';
  return local >= onMs - warnMs ? 'warn' : 'on';
}
