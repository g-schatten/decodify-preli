export interface Point {
    x: number;
    y: number;
}
export interface Device extends Point {
    id: string;
    kind: 'bridge' | 'gate' | 'laser' | 'lift';
    w: number;
    h: number;
    plate?: string;
    phase?: 0 | 1;
}
export interface Terminal extends Point {
    bank: string;
    targets: string[];
}
export interface Plate extends Point {
    id: string;
}
export interface Robot extends Point {
    kind: 'sentinel' | 'guardian' | 'mimic' | 'stalker' | 'drone';
    link?: string;
}
export interface Protocol {
    devices: Device[];
    terminals: Terminal[];
    plates: Plate[];
    checkpoints: Point[];
    secrets: Point[];
    enemies: Robot[];
    boss: boolean;
}
export interface Telemetry {
    seconds: number;
    deaths: number;
    rewires: number;
    jumps: number;
    secrets: number;
    hints: number;
    distance: number;
}
export type Profile = 'explorer' | 'speedrunner' | 'solver' | 'support';
export type Challenge = {
    profile: Profile;
    variant: 0 | 1 | 2;
    hint: 'terminal' | 'echo' | 'phase' | 'jump';
};
export const initialStats = (): Telemetry => ({ seconds: 0, deaths: 0, rewires: 0, jumps: 0, secrets: 0, hints: 0, distance: 0 });
export function fallback(t: Telemetry, seed = 0): Challenge {
    const profile: Profile = t.deaths >= 2 || t.hints >= 2 ? 'support' : t.secrets > 0 ? 'explorer' : t.seconds < 25 && t.distance > 500 ? 'speedrunner' : 'solver';
    return { profile, variant: profile === 'support' ? 0 : ((Math.abs(seed) % 2) + 1) as 1 | 2, hint: t.deaths >= 2 ? 'jump' : 'terminal' };
}
export function isChallenge(v: unknown): v is Challenge {
    if (!v || typeof v !== 'object')
        return false;
    const x = v as Record<string, unknown>;
    return typeof x.profile === 'string' && ['explorer', 'speedrunner', 'solver', 'support'].includes(x.profile) && [0, 1, 2].includes(x.variant as number) && typeof x.hint === 'string' && ['terminal', 'echo', 'phase', 'jump'].includes(x.hint);
}
export function route(bank: Record<string, string>, terminal: Terminal): string {
    const i = terminal.targets.indexOf(bank[terminal.bank] ?? '');
    const next = terminal.targets[(i + 1) % terminal.targets.length];
    bank[terminal.bank] = next;
    return next;
}
export function deviceActive(d: Device, bank: Record<string, string>, plates: Set<string>, phase: number): boolean {
    if (d.phase !== undefined)
        return d.phase === phase;
    const powered = d.plate ? plates.has(d.plate) : Object.values(bank).includes(d.id);
    return d.kind === 'gate' || d.kind === 'laser' ? !powered : powered;
}
export function grade(t: Telemetry): string { return t.deaths === 0 && t.seconds < 45 ? 'S' : t.deaths <= 1 ? 'A' : t.deaths <= 3 ? 'B' : 'C'; }
export function nextSeed(seed: number): number { return (Math.imul(seed, 1664525) + 1013904223) >>> 0; }
/** Validate custom device references and placement against the level dimensions. */
export function validateProtocol(p: Protocol, width: number, height: number): string[] {
    const errors: string[] = [];
    const ids = new Set<string>();
    const plates = new Set(p.plates.map(x => x.id));
    const banks = new Set<string>();
    const inside = (x: Point) => Number.isFinite(x.x) && Number.isFinite(x.y) && x.x >= 0 && x.x < width && x.y >= 0 && x.y < height;
    for (const d of p.devices) {
        if (ids.has(d.id))
            errors.push(`duplicate device ${d.id}`);
        ids.add(d.id);
        if (!inside(d) || !(d.w > 0 && d.h > 0) || !Number.isFinite(d.w + d.h))
            errors.push(`invalid device ${d.id}`);
        if (d.plate && !plates.has(d.plate))
            errors.push(`unknown plate ${d.plate}`);
    }
    for (const t of p.terminals) {
        if (!inside(t) || !t.targets.length || banks.has(t.bank) || t.targets.some(x => !ids.has(x)))
            errors.push(`invalid terminal ${t.bank}`);
        banks.add(t.bank);
    }
    for (const x of [...p.plates, ...p.checkpoints, ...p.secrets, ...p.enemies])
        if (!inside(x))
            errors.push(`point outside map ${x.x},${x.y}`);
    for (const r of p.enemies)
        if (r.link && !ids.has(r.link))
            errors.push(`unknown robot link ${r.link}`);
    return errors;
}
