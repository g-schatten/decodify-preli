import Phaser from 'phaser';
import type { GameScene } from '@/scenes/GameScene';
import { GAME } from '@/config/game';
import { TEX } from '@/core/textures';
import { bus } from '@/core/EventBus';
import { gameState } from '@/systems/GameState';
import { deviceActive, grade, initialStats, nextSeed, route, type Device, type Point, type Protocol, type Robot, type Telemetry } from './model';
import { director, planChallenge, resetDirectorSeed, applyShareCode, requestMentor } from './director';
type Sample = {
    t: number;
    x: number;
    y: number;
    flip: boolean;
};
type DeviceView = {
    spec: Device;
    rect: Phaser.GameObjects.Rectangle;
    body?: Phaser.Physics.Arcade.StaticBody;
    label: Phaser.GameObjects.Text;
    active: boolean;
    baseY: number;
};
type RobotView = {
    spec: Robot;
    body: Phaser.GameObjects.Rectangle;
    eye: Phaser.GameObjects.Rectangle;
    x: number;
    y: number;
    hackedUntil: number;
    disabled: boolean;
};
type Marker = {
    spec: Point;
    shape: Phaser.GameObjects.Shape;
    label: Phaser.GameObjects.Text;
    done: boolean;
};
const color = 0x59f5d2;
const hints = { terminal: 'Stand beside a terminal and press E. Each bank powers only one output.', echo: 'Stand on the plate, press Q, wait a moment, then Q again. Your echo loops the recording.', phase: 'Press F near a phase barrier. Cyan and violet indicate which state is active.', jump: 'Hold jump for maximum height. Use H for another clue or M for assist.' };
function storageGet<T>(key: string): T | null { try {
    return JSON.parse(localStorage.getItem(key) ?? 'null') as T | null;
}
catch {
    return null;
} }
function storageSet(key: string, value: unknown): void { try {
    localStorage.setItem(key, JSON.stringify(value));
}
catch { /* no storage */ } }
export class ProtocolSystem {
    readonly stats = initialStats();
    private banks: Record<string, string> = {};
    private phase = 0;
    private devices: DeviceView[] = [];
    private robots: RobotView[] = [];
    private checkpoints: Marker[] = [];
    private secrets: Marker[] = [];
    private terminals: {
        spec: Protocol['terminals'][number];
        x: number;
        y: number;
        label: Phaser.GameObjects.Text;
    }[] = [];
    private plates: {
        id: string;
        x: number;
        y: number;
        rect: Phaser.GameObjects.Rectangle;
    }[] = [];
    private graphics: Phaser.GameObjects.Graphics;
    private overlay: Phaser.GameObjects.Text;
    private prompt: Phaser.GameObjects.Text;
    private echo: Phaser.GameObjects.Sprite;
    private ghost: Phaser.GameObjects.Sprite;
    private trail: Phaser.GameObjects.Graphics;
    private recording: Sample[] | null = null;
    private replay: Sample[] = [];
    private echoStart = 0;
    private recordStart = 0;
    private track: Sample[] = [];
    private best: {
        seconds: number;
        track: Sample[];
    } | null;
    private checkpoint: Point;
    private assist = false;
    private ghostVisible = false;
    private lastX = 0;
    private wasGround = false;
    private maxX = 0;
    private prevVy = 0;
    private lastSample = 0;
    private cooldown = 0;
    private lastTone = 0;
    private muted = false;
    private musicStep = 0;
    private usedAssist = false;
    private mentorToken = 0;
    private adaptiveBoss = false;
    private lastProgress = 0;
    private nextAutoHint = 25;
    private audio?: AudioContext;
    private plan = director.plan;
    private planSource = director.source;
    private seed = director.seed;
    private phaseEnabled: boolean;
    private pulse: Phaser.GameObjects.Rectangle | null = null;
    private bossText: Phaser.GameObjects.Text | null = null;
    private bossCore: Phaser.GameObjects.Graphics | null = null;
    private alive = true;
    private keyHandlers: Array<[
        string,
        () => void
    ]> = [];
    constructor(private scene: GameScene, private spec: Protocol, private harm: () => void) {
        const p = scene.player;
        this.checkpoint = { x: p.x, y: p.y };
        this.lastX = p.x;
        this.phaseEnabled = spec.devices.some(d => d.phase !== undefined);
        this.graphics = scene.add.graphics().setDepth(3);
        this.trail = scene.add.graphics().setDepth(29);
        this.overlay = scene.add.text(16, 60, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#b5fbe9', backgroundColor: '#071523e8', padding: { x: 10, y: 6 } }).setScrollFactor(0).setDepth(90);
        this.prompt = scene.add.text(GAME.WIDTH / 2, 104, '', { fontFamily: GAME.MONO, fontSize: '13px', color: '#f5e6af', backgroundColor: '#091520e8', padding: { x: 10, y: 6 }, align: 'center' }).setOrigin(.5, 0).setScrollFactor(0).setDepth(90);
        this.echo = scene.add.sprite(0, 0, p.texture.key, 0).setTint(0x51d9ff).setAlpha(.65).setDepth(29).setVisible(false);
        this.ghost = scene.add.sprite(0, 0, p.texture.key, 0).setTint(0xf7bd6f).setAlpha(.35).setDepth(28).setVisible(false);
        this.best = storageGet(`decodify.protocol.best.${scene.levelDef.id}`);
        if (this.best && (!Array.isArray(this.best.track) || !Number.isFinite(this.best.seconds)))
            this.best = null;
        for (const d of spec.devices)
            this.makeDevice(d);
        for (const t of spec.terminals) {
            const { x, y } = this.world(t);
            scene.add.rectangle(x, y - 4, 26, 30, 0x102c3b).setStrokeStyle(2, color).setDepth(6);
            scene.add.rectangle(x, y - 8, 14, 8, color).setDepth(7);
            const label = this.text(x, y - 32, `${t.bank} / E`, color);
            this.terminals.push({ spec: t, x, y, label });
        }
        for (const pl of spec.plates) {
            const { x, y } = this.world(pl);
            const rect = scene.add.rectangle(x, y + 12, 38, 5, 0x2b8d9b).setDepth(6);
            this.text(x, y - 15, 'ECHO PLATE', 0x7edaff);
            this.plates.push({ id: pl.id, x, y, rect });
        }
        for (const c of spec.checkpoints)
            this.checkpoints.push(this.marker(c, 'CHECKPOINT', 0x6ec9ff, false));
        for (const s of spec.secrets)
            this.secrets.push(this.marker(s, 'MEMORY', 0xf4bb71, true));
        for (const r of spec.enemies)
            this.makeRobot(r);
        if (scene.levelDef.id === '1-6') {
            // Only change optional hazards and collectibles, never the mandatory route.
            if (this.plan.variant === 0) {
                this.assist = true;
                this.usedAssist = true;
                this.robots.forEach(r => { r.disabled = true; r.body.setVisible(false); r.eye.setVisible(false); });
            }
            this.toast(`Director: ${this.plan.profile} / variant ${this.plan.variant} / ${this.planSource} / seed ${this.seed}`);
        }
        if (spec.boss) {
            const pos = this.world({ x: 55, y: 10 });
            this.bossCore = scene.add.graphics().setDepth(8);
            this.bossText = this.text(pos.x, pos.y - 58, 'CORE / 3 SUBSYSTEMS', 0xff776f);
            this.pulse = scene.add.rectangle(0, 0, 84, 22, 0xff596e, .12).setDepth(9).setVisible(false);
        }
        this.bind('E', () => this.rewire());
        this.bind('Q', () => this.toggleEcho());
        this.bind('F', () => this.shift());
        this.bind('X', () => this.hack());
        this.bind('H', () => this.hint());
        this.bind('M', () => { this.assist = !this.assist; if (this.assist)
            this.usedAssist = true; this.toast(`Assist ${this.assist ? 'enabled' : 'disabled'}`); });
        this.bind('G', () => { this.ghostVisible = !this.ghostVisible; this.toast(this.best ? 'Personal best ghost toggled' : 'Complete a level to unlock its ghost'); });
        this.bind('N', () => { if (scene.levelDef.id === '1-6') {
            resetDirectorSeed(nextSeed(director.seed), this.stats);
            scene.scene.restart({ levelId: scene.levelDef.id });
        } });
        this.bind('J', () => { if (scene.levelDef.id === '1-6') {
            const value = window.prompt('Share this code, enter a different code or numeric seed, or describe a challenge (easy / hard / explore).', `${this.seed}:${this.plan.profile}:${this.plan.variant}`);
            if (value === null)
                return;
            if (applyShareCode(value)) { }
            else if (/^\d+$/.test(value.trim()))
                resetDirectorSeed(Number(value), initialStats());
            else
                planChallenge(this.stats, value);
            scene.scene.restart({ levelId: scene.levelDef.id });
        } });
        this.bind('K', () => { if (scene.levelDef.id === '1-6')
            scene.scene.restart({ levelId: scene.levelDef.id }); });
        this.bind('B', () => { if (this.spec.boss) {
            this.adaptiveBoss = !this.adaptiveBoss;
            this.toast(`Adaptive Core pattern ${this.adaptiveBoss ? 'on' : 'off'} / ${this.planSource}`);
        } });
        this.bind('V', () => { this.muted = !this.muted; this.toast(this.muted ? 'Synth muted' : 'Synth enabled'); });
        // Pointer controls complement the starter touch movement controls.
        const actions = [['E', 'WIRE'], ['Q', 'ECHO'], ['F', 'PHASE'], ['X', 'HACK'], ['H', 'HINT'], ['M', 'ASSIST']];
        actions.forEach(([key, label], i) => scene.add.text(948, 60 + i * 25, `${key} ${label}`, { fontFamily: GAME.MONO, fontSize: '11px', color: '#b5fbe9', backgroundColor: '#071523cc', padding: { x: 6, y: 3 } }).setOrigin(1, 0).setScrollFactor(0).setDepth(90).setInteractive({ useHandCursor: true }).on('pointerdown', () => this.keyHandlers.find(([k]) => k === key)?.[1]()));
        this.sync();
        scene.events.once('shutdown', () => { this.alive = false; for (const [key, fn] of this.keyHandlers)
            scene.input.keyboard?.off(`keydown-${key}`, fn); void this.audio?.close().catch(() => { }); });
    }
    private bind(key: string, fn: () => void): void { const handler = () => { if (this.scene.scene.isActive() && this.scene.player.body.enable && !this.scene.player.dead)
        fn(); }; this.keyHandlers.push([key, handler]); this.scene.input.keyboard?.on(`keydown-${key}`, handler); }
    private world(p: Point): Point { return this.scene.level.tileToWorld(p.x, p.y); }
    private text(x: number, y: number, text: string, tint: number): Phaser.GameObjects.Text { return this.scene.add.text(x, y, text, { fontFamily: GAME.MONO, fontSize: '11px', color: `#${tint.toString(16).padStart(6, '0')}`, backgroundColor: '#091522cc', padding: { x: 3, y: 2 } }).setOrigin(.5).setDepth(12); }
    private marker(spec: Point, name: string, tint: number, secret: boolean): Marker { const { x, y } = this.world(spec); const shape = secret ? this.scene.add.star(x, y, 4, 5, 13, tint, .9) : this.scene.add.rectangle(x, y - 7, 10, 34, tint, .65); shape.setDepth(10).setStrokeStyle(1, 0xffffff, .7); const label = this.text(x, y - 28, name, tint); return { spec, shape, label, done: false }; }
    private makeDevice(spec: Device): void { const { x, y } = this.world(spec); const w = spec.w * 32, h = spec.h * 32; const rect = this.scene.add.rectangle(x, y, w, h, color, .75).setDepth(5).setStrokeStyle(2, color, .8); let body: Phaser.Physics.Arcade.StaticBody | undefined; if (spec.kind !== 'laser') {
        this.scene.physics.add.existing(rect, true);
        body = rect.body as Phaser.Physics.Arcade.StaticBody;
        this.scene.level.solids.add(rect);
    } const label = this.text(x, y - h / 2 - 12, spec.id.toUpperCase(), color); if (body && spec.kind === 'lift') {
        body.checkCollision.down = false;
        body.checkCollision.left = false;
        body.checkCollision.right = false;
    } this.devices.push({ spec, rect, body, label, active: false, baseY: y }); }
    private makeRobot(spec: Robot): void { const { x, y } = this.world(spec); const body = this.scene.add.rectangle(x, y, 26, 24, 0x7f405c).setStrokeStyle(2, 0xff8193).setDepth(21); const eye = this.scene.add.rectangle(x + 5, y - 3, 8, 5, 0xffe6a4).setDepth(22); this.robots.push({ spec, body, eye, x, y, hackedUntil: 0, disabled: false }); }
    private toast(text: string): void { bus.emit('toast', { text }); }
    private tone(hz: number, duration = .12): void { try {
        if (this.muted || typeof AudioContext === 'undefined')
            return;
        this.audio ??= new AudioContext();
        if (this.audio.state === 'suspended')
            void this.audio.resume().catch(() => { });
        const o = this.audio.createOscillator(), g = this.audio.createGain();
        o.type = 'triangle';
        o.frequency.setValueAtTime(hz, this.audio.currentTime);
        g.gain.setValueAtTime(.045, this.audio.currentTime);
        g.gain.exponentialRampToValueAtTime(.001, this.audio.currentTime + duration);
        o.connect(g);
        g.connect(this.audio.destination);
        o.start();
        o.stop(this.audio.currentTime + duration);
    }
    catch { /* audio is optional */ } }
    private spark(x: number, y: number, tint: number, quantity = 8): void {
        const emitter = this.scene.add.particles(x, y, TEX.particle, { speed: { min: 35, max: 130 }, angle: { min: 180, max: 360 }, lifespan: 260, gravityY: 200, scale: { start: .7, end: 0 }, alpha: { start: .8, end: 0 }, tint, emitting: false }).setDepth(40);
        emitter.explode(quantity);
        this.scene.time.delayedCall(350, () => emitter.destroy());
    }
    private moveLifts(now: number): void {
        const p = this.scene.player;
        for (const d of this.devices) {
            if (d.spec.kind !== 'lift' || !d.body || !d.active)
                continue;
            const oldY = d.rect.y;
            const y = d.baseY - 35 + Math.cos(now * 1.7) * 55;
            const top = oldY - d.rect.height / 2;
            const riding = p.body.blocked.down && Math.abs(p.body.bottom - top) < 9 && p.body.right > d.rect.x - d.rect.width / 2 && p.body.left < d.rect.x + d.rect.width / 2;
            d.rect.y = y;
            d.body.updateFromGameObject();
            d.label.y = y - d.rect.height / 2 - 12;
            if (riding)
                p.y += y - oldY;
        }
    }
    private near(x: number, y: number, r = 68): boolean { return Phaser.Math.Distance.Between(this.scene.player.x, this.scene.player.y, x, y) < r; }
    private rewire(): void { const t = this.terminals.filter(t => this.near(t.x, t.y)).sort((a, b) => Math.abs(a.x - this.scene.player.x) - Math.abs(b.x - this.scene.player.x))[0]; if (!t) {
        this.toast('Move close to a terminal to rewire.');
        return;
    } const next = route(this.banks, t.spec); this.stats.rewires++; this.toast(`BANK ${t.spec.bank}: ${next.toUpperCase()} powered`); this.tone(660); this.spark(t.x, t.y - 12, color, 12); this.scene.cameras.main.flash(110, 70, 170, 150); this.sync(); }
    private toggleEcho(): void { if (this.recording) {
        if (this.recording.length === 0)
            this.recording.push(this.sample(0));
        this.replay = this.recording;
        this.recording = null;
        this.echoStart = this.stats.seconds;
        this.echo.setVisible(true);
        this.toast('Echo deployed / looping');
        this.tone(880);
    }
    else {
        this.recording = [this.sample(0)];
        this.recordStart = this.stats.seconds;
        this.echo.setVisible(false);
        this.replay = [];
        this.toast('Recording echo: Q to deploy (max 6 seconds)');
        this.tone(440);
    } }
    private shift(): void { if (!this.phaseEnabled) {
        this.toast('Phase shift is available in Reality Breach.');
        return;
    } const newPhase = 1 - this.phase; for (const d of this.devices) {
        if (d.spec.phase === newPhase && d.body && this.intersects(d.rect)) {
            this.toast('Move clear of the phase barrier first.');
            return;
        }
    } this.phase = newPhase; this.scene.cameras.main.flash(180, this.phase ? 125 : 30, 70, this.phase ? 220 : 140); this.tone(this.phase ? 380 : 760); this.sync(); }
    private hack(): void { const r = this.robots.filter(r => !r.disabled && this.near(r.body.x, r.body.y, 130)).sort((a, b) => Math.abs(a.body.x - this.scene.player.x) - Math.abs(b.body.x - this.scene.player.x))[0]; if (!r) {
        this.toast('No robot within hack range.');
        return;
    } r.hackedUntil = this.stats.seconds + 8; this.toast(`${r.spec.kind.toUpperCase()} hacked / 8 seconds`); this.tone(980); }
    private hint(): void { this.stats.hints++; const special = this.spec.plates.length ? 'echo' : this.phaseEnabled ? 'phase' : this.stats.deaths >= 2 ? 'jump' : this.plan.hint; const local = special === 'echo' && !this.spec.plates.length ? 'terminal' : special === 'phase' && !this.phaseEnabled ? 'terminal' : special; this.toast(hints[local]); this.tone(550); const token = ++this.mentorToken; const time = this.stats.seconds; const allowed: ('terminal' | 'echo' | 'phase' | 'jump')[] = ['terminal', 'jump']; if (this.spec.plates.length)
        allowed.push('echo'); if (this.phaseEnabled)
        allowed.push('phase'); void requestMentor({ level: this.scene.levelDef.id, stats: this.stats, banks: this.banks, phase: this.phase }, allowed).then(h => { if (h && this.alive && token === this.mentorToken && this.stats.seconds - time < 4 && this.scene.scene.isActive())
        this.toast('Online mentor: ' + hints[h]); }); if (this.stats.hints % 2 === 0) {
        const t = this.terminals.find(t => !this.banks[t.spec.bank] || (t.spec.targets.includes('bridge') && this.banks[t.spec.bank] !== 'bridge'));
        if (t && !this.spec.plates.length && !this.phaseEnabled)
            this.toast(`Next signal: bank ${t.spec.bank}. Move toward x ${Math.round(t.x / 32)} and press E${t.spec.targets.includes('bridge') ? ' until BRIDGE is powered' : ''}.`);
    } }
    private sample(t: number): Sample { const p = this.scene.player; return { t, x: p.x, y: p.y, flip: p.flipX }; }
    private intersects(rect: Phaser.GameObjects.Rectangle): boolean { const p = this.scene.player.body; return p.right > rect.x - rect.width / 2 && p.left < rect.x + rect.width / 2 && p.bottom > rect.y - rect.height / 2 && p.top < rect.y + rect.height / 2; }
    private sync(): void {
        const pressed = new Set<string>();
        for (const pl of this.plates) {
            const on = this.near(pl.x, pl.y, 24) || (this.echo.visible && Phaser.Math.Distance.Between(this.echo.x, this.echo.y, pl.x, pl.y) < 24);
            pl.rect.setFillStyle(on ? 0x66f5ca : 0x2b8d9b);
            if (on)
                pressed.add(pl.id);
        }
        this.graphics.clear();
        for (const d of this.devices) {
            let active = deviceActive(d.spec, this.banks, pressed, this.phase);
            if (active && !d.active && d.body && this.intersects(d.rect))
                active = false;
            d.active = active;
            if (d.body)
                d.body.enable = active;
            const tint = d.spec.phase === 1 ? 0xb28cff : d.spec.kind === 'laser' || d.spec.kind === 'gate' ? 0xff657f : color;
            d.rect.setFillStyle(tint, active ? (d.spec.kind === 'laser' ? .72 : .83) : .09).setStrokeStyle(active ? 2 : 1, tint, active ? 1 : .3);
            d.label.setText(`${d.spec.id.toUpperCase()} ${active ? 'ON' : 'OFF'}`).setAlpha(active ? 1 : .5);
        }
        for (const t of this.terminals) {
            const chosen = this.banks[t.spec.bank];
            t.label.setText(`${t.spec.bank} / ${chosen?.toUpperCase() ?? 'OFF'}`);
            for (const id of t.spec.targets) {
                const d = this.devices.find(x => x.spec.id === id);
                if (!d)
                    continue;
                const on = chosen === id;
                this.graphics.lineStyle(on ? 2 : 1, on ? color : 0x4a6577, on ? .75 : .22);
                this.graphics.beginPath();
                this.graphics.moveTo(t.x, t.y - 20);
                this.graphics.lineTo(t.x, t.y - 65);
                this.graphics.lineTo(d.rect.x, t.y - 65);
                this.graphics.lineTo(d.rect.x, d.rect.y);
                this.graphics.strokePath();
            }
        }
    }
    private playback(samples: Sample[], time: number): Sample | null { if (!samples.length)
        return null; const i = Math.min(samples.length - 1, Math.max(0, Math.floor(time / .08))); return samples[i]; }
    update(delta: number): void {
        if (!this.alive)
            return;
        const dt = Math.min(delta, 50) / 1000;
        this.stats.seconds += dt;
        const now = this.stats.seconds, p = this.scene.player;
        this.stats.distance += Math.min(Math.abs(p.x - this.lastX), 20);
        this.lastX = p.x;
        const grounded = p.body.blocked.down;
        if (p.body.velocity.y < -250 && this.prevVy >= -50) {
            this.stats.jumps++;
            this.tone(260, .08);
        }
        if (!this.wasGround && grounded && now > 1) {
            this.tone(130, .06);
            this.spark(p.x, p.y + 10, color, 5);
            this.scene.cameras.main.shake(55, .0008);
        }
        this.wasGround = grounded;
        this.prevVy = p.body.velocity.y;
        if (now - this.lastSample >= .08) {
            this.lastSample = now;
            if (this.track.length < 15000)
                this.track.push(this.sample(now));
            if (this.recording)
                this.recording.push(this.sample(now - this.recordStart));
        }
        if (this.recording && now - this.recordStart >= 6)
            this.toggleEcho();
        if (this.replay.length) {
            const duration = Math.max(.16, this.replay.length * .08);
            const sample = this.playback(this.replay, (now - this.echoStart) % duration);
            if (sample)
                this.echo.setPosition(sample.x, sample.y).setFlipX(sample.flip).setVisible(true);
        }
        if (this.ghostVisible && this.best) {
            const s = this.playback(this.best.track, now);
            if (s)
                this.ghost.setPosition(s.x, s.y).setFlipX(s.flip).setVisible(now <= this.best.seconds);
        }
        else
            this.ghost.setVisible(false);
        this.trail.clear();
        if (Math.abs(p.body.velocity.x) > 180) {
            for (let i = 0; i < 5; i++) {
                const s = this.track[this.track.length - 1 - i];
                if (s)
                    this.trail.fillStyle(color, .14 - i * .02).fillCircle(s.x, s.y, 6 - i * .7);
            }
        }
        this.moveLifts(now);
        this.sync();
        for (const d of this.devices)
            if (d.active && d.spec.kind === 'laser' && this.intersects(d.rect) && !this.assist && now > this.cooldown) {
                this.harm();
                return;
            }
        for (const m of this.checkpoints) {
            if (!m.done && this.near(m.shape.x, m.shape.y, 40)) {
                m.done = true;
                m.shape.setFillStyle(color);
                m.label.setText('SAVED');
                this.checkpoint = { x: m.shape.x, y: m.shape.y - 2 };
                this.toast('Checkpoint secured');
                this.tone(780);
            }
        }
        for (const m of this.secrets) {
            if (!m.done && this.near(m.shape.x, m.shape.y, 28)) {
                m.done = true;
                m.shape.setVisible(false);
                m.label.setVisible(false);
                this.stats.secrets++;
                gameState.addScore(250);
                this.toast('Memory recovered / +250');
                this.tone(1100);
                this.spark(m.shape.x, m.shape.y, 0xffc87c, 14);
            }
        }
        for (const r of this.robots) {
            if (r.disabled)
                continue;
            const friendly = r.hackedUntil > now;
            const asleep = r.spec.kind === 'stalker' && this.phase === 0;
            const shielded = r.spec.link && this.devices.find(d => d.spec.id === r.spec.link)?.active;
            const mimic = r.spec.kind === 'mimic' ? this.track[Math.max(0, this.track.length - 18)] : null;
            const x = mimic ? Phaser.Math.Clamp(mimic.x, r.x - 90, r.x + 90) : r.x + Math.sin(now * (r.spec.kind === 'sentinel' ? 1.5 : 2)) * 45;
            const y = r.y + (r.spec.kind === 'drone' ? Math.sin(now * 3) * 18 - 14 : 0);
            r.body.setPosition(x, y).setVisible(!asleep).setFillStyle(friendly ? 0x207f6d : shielded ? 0x8e5caa : 0x7f405c).setStrokeStyle(2, friendly ? color : 0xff8193);
            r.eye.setPosition(x + 5, y - 3).setVisible(!asleep);
            if (friendly) {
                for (const other of this.robots)
                    if (other !== r && !other.disabled && Phaser.Math.Distance.Between(x, y, other.body.x, other.body.y) < 45) {
                        other.disabled = true;
                        other.body.setVisible(false);
                        other.eye.setVisible(false);
                        gameState.addScore(100);
                    }
            }
            else if (!asleep && this.near(x, y, 24) && now > this.cooldown) {
                if (p.body.velocity.y > 40 && p.y < y - 9 && !shielded) {
                    r.disabled = true;
                    r.body.setVisible(false);
                    r.eye.setVisible(false);
                    p.bounce();
                    gameState.addScore(150);
                    this.tone(300);
                    this.scene.cameras.main.shake(90, .004);
                }
                else if (!this.assist) {
                    this.harm();
                    return;
                }
            }
        }
        if (this.spec.boss)
            this.updateBoss(now);
        if (now - this.lastProgress > 12 && now > this.nextAutoHint) {
            this.nextAutoHint = now + 25;
            this.toast('Need a clue? H offers contextual help. M toggles assist.');
        }
        if (p.x > this.maxX + 25) {
            this.maxX = p.x;
            this.lastProgress = now;
        }
        if (now - this.lastTone > (this.spec.boss ? .44 : .72)) {
            this.lastTone = now;
            const sequence = this.spec.boss ? [98, 98, 147, 110, 98, 196, 147, 110] : this.phase ? [147, 220, 294, 247, 147, 196, 220, 165] : [196, 294, 330, 392, 294, 330, 247, 294];
            this.tone(sequence[this.musicStep++ % sequence.length], .18);
        }
        const nearby = this.terminals.find(t => this.near(t.x, t.y));
        this.prompt.setText(nearby ? `E / REROUTE ${nearby.spec.bank}  [${nearby.spec.targets.join(' / ')}]` : this.recording ? `RECORDING ${(now - this.recordStart).toFixed(1)} / 6s` : this.replay.length ? 'ECHO ACTIVE' : this.phaseEnabled ? `PHASE ${this.phase ? 'B' : 'A'}` : '');
        this.prompt.setVisible(!!this.prompt.text);
        this.overlay.setText(`SIGNAL // ${this.scene.levelDef.id}   ${now.toFixed(1)}s   D:${this.stats.deaths}   MEM:${this.stats.secrets}\n${this.assist ? 'ASSIST ON  /  ' : ''}${this.phaseEnabled ? `PHASE ${this.phase ? 'B' : 'A'}  /  ` : ''}${this.scene.levelDef.id === '1-6' ? `${this.planSource} • ${this.plan.profile} • ${this.seed}  /  N new · J set · K apply` : 'E wire · Q echo · F phase · X hack · H hint · M assist'}`);
    }
    private updateBoss(now: number): void { const remaining = ['shield', 'pulse', 'core'].filter(id => !Object.values(this.banks).includes(id)).length; const pos = this.world({ x: 55, y: 10 }); this.bossCore?.clear().fillStyle(remaining ? 0x6b2943 : 0x1e8b72, .9).fillCircle(pos.x, pos.y, 42).lineStyle(3, remaining ? 0xff7182 : color).strokeCircle(pos.x, pos.y, 46 + Math.sin(now * 4) * 3).fillStyle(remaining ? 0xff7182 : color).fillCircle(pos.x, pos.y, 14); this.bossText?.setText(`CORE / ${remaining} SUBSYSTEMS`); if (!this.pulse)
        return; const p = this.scene.player, cycle = now % 5; const danger = remaining > 0 && p.x > 24 * 32 && p.x < 52 * 32 && !this.assist; const lane = (Math.floor(now / 5) + (this.adaptiveBoss ? this.plan.variant : 0)) % 3; const px = (31 + lane * 7) * 32; this.pulse.setPosition(px, 469).setVisible(danger).setAlpha(cycle > 3.8 ? .85 : .2); if (danger && cycle > 3.8 && cycle < 4.65 && this.intersects(this.pulse) && now > this.cooldown)
        this.harm(); }
    canFinish(): boolean { if (this.spec.boss && ['shield', 'pulse', 'core'].some(id => !Object.values(this.banks).includes(id))) {
        this.toast('Disable all three Core subsystems first.');
        return false;
    } return true; }
    respawn(): boolean { this.stats.deaths++; if (!this.assist && !gameState.loseLife())
        return false; this.cooldown = this.stats.seconds + 1.4; this.scene.player.body.reset(this.checkpoint.x, this.checkpoint.y); this.scene.player.setPosition(this.checkpoint.x, this.checkpoint.y); this.scene.player.body.setVelocity(0, 0); this.scene.cameras.main.shake(110, .006); this.toast('Recovered at checkpoint'); this.tone(100, .2); return true; }
    finish(): Telemetry { if (!this.usedAssist && (!this.best || this.stats.seconds < this.best.seconds))
        storageSet(`decodify.protocol.best.${this.scene.levelDef.id}`, { seconds: this.stats.seconds, track: this.track }); const achievements = storageGet<string[]>('decodify.protocol.achievements') ?? []; if (this.stats.deaths === 0 && !this.usedAssist && !achievements.includes('DEATHLESS'))
        achievements.push('DEATHLESS'); if (this.stats.secrets && !achievements.includes('ARCHIVIST'))
        achievements.push('ARCHIVIST'); if (grade(this.stats) === 'S' && !this.usedAssist && !achievements.includes('SIGNAL MASTER'))
        achievements.push('SIGNAL MASTER'); storageSet('decodify.protocol.achievements', achievements); planChallenge({ ...this.stats }); return { ...this.stats }; }
}
