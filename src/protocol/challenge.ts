import type { LevelDef } from '../types';
import { validateLevel } from '../utils/validateLevel';
import { validateProtocol, type Challenge, type Protocol } from './model';
/** The generator may move optional platforms and memories, never required gates or bridge. */
export function configureBonus(base: LevelDef, plan: Challenge, seed: number): LevelDef {
    if (base.id !== '1-6' || !base.protocol)
        return base;
    const candidate: LevelDef = JSON.parse(JSON.stringify(base)) as LevelDef;
    const map = candidate.map.map(row => [...row]);
    // Rows 11–13 above solid ground are reserved for optional traversal.
    // Keep the mandatory floor, pits, device positions and exit untouched.
    for (const x of [8, 30, 43])
        for (let y = 11; y <= 13; y++)
            for (let i = x; i < x + 5; i++)
                map[y][i] = '.';
    const offset = (seed >>> 2) % 2;
    const row = plan.variant === 0 ? 13 : plan.variant === 2 ? 11 : 12;
    for (const x of [8, 30, 43]) {
        for (let i = x; i < x + (plan.variant === 0 ? 5 : 4); i++)
            map[row + ((x === 30 && offset && row < 13) ? 1 : 0)][i] = '=';
        if (plan.variant === 2) {
            map[13][x - 2] = '=';
            map[13][x - 1] = '=';
        }
    }
    candidate.map = map.map(r => r.join(''));
    candidate.objects = candidate.objects?.filter(o => o.type !== 'coin' || o.y === 14);
    candidate.objects?.push(...[8, 30, 43].map(x => ({ type: 'coin', x: x + 1, y: row + ((x === 30 && offset && row < 13) ? 1 : 0) - 1 })));
    const protocol = candidate.protocol as Protocol;
    protocol.secrets = [{ x: 32, y: row + ((offset && row < 13) ? 1 : 0) - 1 }];
    if (plan.profile === 'explorer')
        protocol.secrets.push({ x: 44, y: row - 1 });
    if (plan.variant === 0)
        protocol.enemies = [];
    if (plan.variant === 2)
        protocol.enemies.push({ x: 39, y: 14, kind: 'mimic' });
    return validateLevel(candidate).errors.length === 0 && validateProtocol(protocol, candidate.map[0].length, candidate.map.length).length === 0 ? candidate : base;
}
