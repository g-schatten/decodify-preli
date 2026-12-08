import { askJson } from '@/ai/client';
import { fallback, isChallenge, type Challenge, type Telemetry } from './model';
let version = 0;
export const director = { plan: fallback({ seconds: 0, deaths: 0, rewires: 0, jumps: 0, secrets: 0, hints: 0, distance: 0 }), source: 'Offline', seed: 2026 };
export function planChallenge(stats: Telemetry, preference = ''): void {
    const token = ++version;
    director.plan = fallback(stats, director.seed);
    director.source = 'Offline';
    if (/easy|assist|relax/i.test(preference))
        director.plan = { profile: 'support', variant: 0, hint: 'jump' };
    else if (/hard|speed|precision/i.test(preference))
        director.plan = { profile: 'speedrunner', variant: 2, hint: 'jump' };
    else if (/puzzle|explore|secret/i.test(preference))
        director.plan = { profile: 'explorer', variant: 1, hint: 'terminal' };
    if (!import.meta.env?.VITE_AI_BASE_URL && import.meta.env?.VITE_AI_ENABLED !== 'true')
        return;
    void askJson<Challenge>(JSON.stringify({ telemetry: stats, seed: director.seed, preference: preference.slice(0, 160) }), isChallenge, {
        system: 'You direct a platform game. Return JSON {profile: explorer|speedrunner|solver|support, variant: 0|1|2, hint: terminal|echo|phase|jump}. Variant 0 is assisted, 1 is puzzle/exploration, 2 is precision. Choose based on anonymous telemetry. Never return code.', temperature: 0.2
    }).then(plan => { if (token === version && plan) {
        director.plan = plan;
        director.source = 'Online AI';
    } });
}
export function resetDirectorSeed(seed: number, stats: Telemetry): void { version++; director.seed = seed >>> 0; director.plan = fallback(stats, director.seed); director.source = 'Offline'; }
export function applyShareCode(code: string): boolean {
    const [seed, profile, variant] = code.trim().split(':');
    const plan = { profile, variant: Number(variant), hint: 'terminal' };
    if (!/^\d+$/.test(seed ?? '') || !isChallenge(plan))
        return false;
    version++;
    director.seed = Number(seed) >>> 0;
    director.plan = plan;
    director.source = 'Shared code';
    return true;
}
export function aiEnabled(): boolean { return !!import.meta.env?.VITE_AI_BASE_URL || import.meta.env?.VITE_AI_ENABLED === 'true'; }
export async function requestMentor(context: unknown, allowed: Challenge['hint'][]): Promise<Challenge['hint'] | null> {
    if (!aiEnabled())
        return null;
    const answer = await askJson<{
        hint: Challenge['hint'];
    }>(JSON.stringify({ context, allowed }), (v): v is {
        hint: Challenge['hint'];
    } => !!v && typeof v === 'object' && allowed.includes((v as {
        hint: Challenge['hint'];
    }).hint), { system: 'Choose one allowed hint for the stuck player. Reply JSON {"hint":"..."}. Do not provide a full solution.', temperature: 0.1 });
    return answer?.hint ?? null;
}
