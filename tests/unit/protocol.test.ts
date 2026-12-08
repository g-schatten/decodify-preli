import { describe, expect, it } from 'vitest';
import { deviceActive, fallback, grade, initialStats, isChallenge, nextSeed, route, validateProtocol } from '@/protocol/model';
import { configureBonus } from '@/protocol/challenge';
import { allLevels } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
describe('Decodify signal logic', () => {
    it('routes one destination per bank, while independent banks coexist', () => {
        const banks: Record<string, string> = {};
        const terminal = { x: 0, y: 0, bank: 'A', targets: ['lift', 'bridge'] };
        expect(route(banks, terminal)).toBe('lift');
        expect(route(banks, terminal)).toBe('bridge');
        route(banks, { x: 0, y: 0, bank: 'B', targets: ['gate'] });
        expect(banks).toEqual({ A: 'bridge', B: 'gate' });
    });
    it('closes unpowered gates and extends only powered bridges', () => {
        const gate = { id: 'gate', kind: 'gate' as const, x: 1, y: 1, w: 1, h: 6 };
        const bridge = { ...gate, id: 'bridge', kind: 'bridge' as const };
        expect(deviceActive(gate, {}, new Set(), 0)).toBe(true);
        expect(deviceActive(gate, { B: 'gate' }, new Set(), 0)).toBe(false);
        expect(deviceActive(bridge, {}, new Set(), 0)).toBe(false);
        expect(deviceActive(bridge, { A: 'bridge' }, new Set(), 0)).toBe(true);
    });
    it('supports plates and mutually exclusive phases', () => {
        const gate = { id: 'g', kind: 'gate' as const, x: 1, y: 1, w: 1, h: 6, plate: 'echo' };
        expect(deviceActive(gate, {}, new Set(['echo']), 0)).toBe(false);
        expect(deviceActive(gate, {}, new Set(), 0)).toBe(true);
        const bridge = { ...gate, kind: 'bridge' as const, phase: 1 as const };
        expect(deviceActive(bridge, {}, new Set(), 0)).toBe(false);
        expect(deviceActive(bridge, {}, new Set(), 1)).toBe(true);
    });
    it('rejects invalid LLM variants and non-string labels', () => {
        expect(isChallenge({ profile: 'solver', variant: 2, hint: 'terminal' })).toBe(true);
        for (const v of [null, {}, { profile: ['solver'], variant: 0, hint: 'jump' }, { profile: 'solver', variant: 8, hint: 'jump' }, { profile: 'solver', variant: '1', hint: 'jump' }])
            expect(isChallenge(v)).toBe(false);
    });
    it('adapts offline to telemetry and grades deathless runs', () => {
        expect(fallback({ ...initialStats(), deaths: 3 }, 42).variant).toBe(0);
        expect(fallback({ ...initialStats(), secrets: 1 }, 42).profile).toBe('explorer');
        expect(fallback({ ...initialStats(), distance: 900, seconds: 20 }, 42).profile).toBe('speedrunner');
        expect(grade({ ...initialStats(), seconds: 30 })).toBe('S');
        expect(nextSeed(42)).toBe(nextSeed(42));
    });
    it('validates all six campaign levels and custom device references', () => {
        // World 1 is the protocol campaign; World 2 levels use glitch mechanics instead.
        const campaign = allLevels().filter((l) => l.world === 1);
        expect(campaign).toHaveLength(6);
        for (const l of campaign) {
            expect(validateLevel(l).errors).toEqual([]);
            expect(validateProtocol(l.protocol!, l.map[0].length, l.map.length)).toEqual([]);
        }
    });
    it('generates reproducible bonus layouts without changing required floor or devices', () => {
        const l = allLevels()[5];
        for (const seed of [0, 1, 42, 2026, 4294967295])
            for (const variant of [0, 1, 2] as const) {
                const plan = { profile: 'explorer' as const, variant, hint: 'terminal' as const };
                const a = configureBonus(l, plan, seed);
                expect(a).toEqual(configureBonus(l, plan, seed));
                expect(a.map.slice(14)).toEqual(l.map.slice(14));
                expect(a.protocol?.devices).toEqual(l.protocol?.devices);
                expect(validateLevel(a).errors).toEqual([]);
            }
    });
});
