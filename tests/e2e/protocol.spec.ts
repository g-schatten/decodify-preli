import { test, expect, type Page } from '@playwright/test';
async function start(page: Page, level: number) {
    await page.goto('/');
    await page.waitForFunction(() => (window as any).__DECODIFY__?.scene.isActive('Title'));
    await page.keyboard.press('Enter');
    await page.waitForFunction(() => (window as any).__DECODIFY__?.scene.isActive('LevelSelect'));
    await page.keyboard.press('u');
    await page.waitForTimeout(300);
    await page.keyboard.press(String(level));
    await page.waitForFunction(n => { const g = (window as any).__DECODIFY__; return g?.scene.isActive('Game') && g.scene.getScene('Game').levelDef?.id === `1-${n}`; }, level);
}
async function teleport(page: Page, x: number, y = 14) { await page.evaluate(({ x, y }) => { const s = (window as any).__DECODIFY__.scene.getScene('Game'); s.player.body.reset(x * 32 + 16, y * 32 + 16); }, { x, y }); await page.waitForTimeout(100); }
async function active(page: Page, id: string) { return page.evaluate(id => { const s = (window as any).__DECODIFY__.scene.getScene('Game'); return s.protocol.devices.find((d: any) => d.spec.id === id).active; }, id); }
test('judge unlock and mutually exclusive terminal outputs', async ({ page }) => {
    await start(page, 1);
    await teleport(page, 12);
    await page.keyboard.press('e');
    expect(await active(page, 'lift')).toBe(true);
    expect(await active(page, 'bridge')).toBe(false);
    await page.keyboard.press('e');
    expect(await active(page, 'lift')).toBe(false);
    expect(await active(page, 'bridge')).toBe(true);
});
test('echo continues holding plate after player leaves', async ({ page }) => {
    await start(page, 3);
    await teleport(page, 13);
    await page.keyboard.press('q');
    await page.waitForTimeout(400);
    await page.keyboard.press('q');
    await page.waitForTimeout(150);
    await teleport(page, 16);
    expect(await active(page, 'echoGate')).toBe(false);
});
test('phase switching toggles physical bridge and barrier', async ({ page }) => {
    await start(page, 4);
    expect(await active(page, 'phaseBridge')).toBe(false);
    await page.keyboard.press('f');
    expect(await active(page, 'phaseBridge')).toBe(true);
    expect(await active(page, 'phaseWall')).toBe(false);
});
test('offline bonus is playable and generated map has a goal', async ({ page }) => {
    await page.route('**/llm/**', route => route.abort());
    await start(page, 6);
    const result = await page.evaluate(() => { const s = (window as any).__DECODIFY__.scene.getScene('Game'); return { source: s.protocol.planSource, goal: !!s.level.goal }; });
    expect(result.goal).toBe(true);
    expect(result.source).toBe('Offline');
});
