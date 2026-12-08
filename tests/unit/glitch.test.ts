import { describe, expect, it } from 'vitest';
import { glitchPhase, type GlitchTiming } from '@/utils/glitch';

const timing: GlitchTiming = { period: 1000, offset: 0, onFraction: 0.6, warnMs: 200 };

describe('glitchPhase', () => {
  it('is solid, then warns, then vanishes within one cycle', () => {
    expect(glitchPhase(0, timing)).toBe('on');
    expect(glitchPhase(399, timing)).toBe('on');
    expect(glitchPhase(400, timing)).toBe('warn');
    expect(glitchPhase(599, timing)).toBe('warn');
    expect(glitchPhase(600, timing)).toBe('off');
    expect(glitchPhase(999, timing)).toBe('off');
  });

  it('repeats every period', () => {
    expect(glitchPhase(1450, timing)).toBe(glitchPhase(450, timing));
  });

  it('shifts the cycle by offset, including before time zero', () => {
    const shifted = { ...timing, offset: 700 };
    expect(glitchPhase(700, shifted)).toBe('on');
    expect(glitchPhase(0, shifted)).toBe('on'); // local time 300 of the previous cycle
    expect(glitchPhase(1350, shifted)).toBe('off'); // local time 650
  });
});
