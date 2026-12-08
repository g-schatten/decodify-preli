import { CONTRACTS, selectContract } from '@/expansion/contracts';
import { progression, type Item } from '@/expansion/progression';
import { CoopClient } from '@/expansion/coop';
import { createBrain, think, type Brain } from '@/expansion/opponents';
import { openPanel } from '@/expansion/panel';
import { CampaignMusic, audioPrefs } from '@/expansion/music';
import { input } from '@/systems/InputManager';
import Phaser from 'phaser';
import type { GameScene } from '@/scenes/GameScene';
import { GAME, SCENES } from '@/config/game';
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
    brain: Brain;
    stunUntil: number;
    index: number;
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
    private contract = selectContract(director.plan.profile);
    private phaseEnabled: boolean;
    private pulse: Phaser.GameObjects.Rectangle | null = null;
    private bossText: Phaser.GameObjects.Text | null = null;
    private bossCore: Phaser.GameObjects.Graphics | null = null;
    private alive = true;
    private coop: CoopClient;
    private partner: Phaser.GameObjects.Sprite;
    private partnerEcho: Phaser.GameObjects.Sprite;
    private partnerLabel: Phaser.GameObjects.Text;
    private partnerPing: Phaser.GameObjects.Graphics;
    private expansionHud: Phaser.GameObjects.Text;
    private panelClose?: () => void;
    private music: CampaignMusic;
    private shieldSpent = false;
    private armorSpent = false;
    private cellShield = false;
    private medicSpent = false;
    private empReady = 0;
    private recallReady = 0;
    private eggKeys: string[] = [];
    private resonance = false;
    private usedCoop = false;
    private bossCycle=-1;
    private bossLane=0;
    private scan: Phaser.GameObjects.Graphics;
    private scanUntil = 0;
    private nextScan = 0;
    private maxRecord(): number { return progression.has('echo') ? 10 : 6; }
    private rangeBonus(): number { return (progression.has('range') ? 40 : 0) + (progression.gear('lens') ? 50 : 0); }

    private keyHandlers: Array<[
        string,
        () => void
    ]> = [];
    constructor(private scene: GameScene, private spec: Protocol, private harm: () => void) {
        const p = scene.player;
        this.music = new CampaignMusic(spec.boss);
        const startMusic = () => this.music.start();
        scene.input.on('pointerdown', startMusic);
        scene.input.keyboard?.on('keydown', startMusic);
        this.partner = scene.add.sprite(0,0,p.texture.key,0).setTint(0xffd166).setAlpha(.85).setDepth(29).setVisible(false);
        this.partnerEcho = scene.add.sprite(0,0,p.texture.key,0).setTint(0xffd166).setAlpha(.35).setDepth(28).setVisible(false);
        this.partnerLabel = this.text(0,0,'PARTNER',0xffd166).setDepth(45).setVisible(false);
        this.partnerPing = scene.add.graphics().setDepth(46);
        this.scan = scene.add.graphics().setDepth(42);
        this.coop = new CoopClient(scene.levelDef.id,()=>({x:p.x,y:p.y,flip:p.flipX,frame:Number(p.frame.name)||0,echoX:this.echo?.visible?this.echo.x:null,echoY:this.echo?.visible?this.echo.y:null}),snap=>{
            if (!this.alive) return;
            this.usedCoop=true; this.banks={...snap.banks}; this.phase=snap.phase;
            for(const r of this.robots){const bot=snap.bots[r.index];if(!this.coop.pending('disable',r.index)){const was=r.disabled;r.disabled=!!bot?.disabled;r.body.setVisible(!r.disabled);r.eye.setVisible(!r.disabled);if(r.disabled&&!was)this.robotLoot(r);}if(!this.coop.pending('hack',r.index))r.hackedUntil=this.stats.seconds+Math.max(0,((bot?.hackUntil??0)-snap.serverTime)/1000);if(!this.coop.pending('stun',r.index))r.stunUntil=this.stats.seconds+Math.max(0,((bot?.stunUntil??0)-snap.serverTime)/1000);}

        }, msg=>this.toast(msg));
        scene.add.rectangle(0, 54, GAME.WIDTH, 22, 0x050b14, 0.72).setOrigin(0).setScrollFactor(0).setDepth(89);
        this.expansionHud = scene.add.text(GAME.WIDTH - 12, 65, '', {fontFamily:GAME.MONO,fontSize:'11px',color:'#f8d89a'}).setOrigin(1, .5).setScrollFactor(0).setDepth(91);
        this.checkpoint = { x: p.x, y: p.y };
        this.lastX = p.x;
        this.phaseEnabled = spec.devices.some(d => d.phase !== undefined);
        this.graphics = scene.add.graphics().setDepth(3);
        this.trail = scene.add.graphics().setDepth(29);
        this.overlay = scene.add.text(12, 65, '', { fontFamily: GAME.MONO, fontSize: '11px', color: '#b5fbe9' }).setOrigin(0, .5).setScrollFactor(0).setDepth(90);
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
            this.text(x, y - 15, 'ECHO / PARTNER PLATE', 0x7edaff);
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
        this.bind('T', () => this.showPanel('skills'));
        this.bind('I', () => this.showPanel('inventory'));
        this.bind('O', () => this.showPanel('coop'));
        this.bind('Y', () => { if(this.coop.send('ping')) this.toast('Partner ping sent'); else this.toast('Join a room with O first'); });
        this.bind('SHIFT', () => { if(p.dash(scene.time.now)){this.spark(p.x,p.y,color,12);this.tone(240,.15);}else this.toast('Pulse Dash: unlock in T, or wait for cooldown'); });
        this.bind('C', () => { if(!progression.has('emp')) return this.toast('Unlock Blackout in the skill tree'); if(this.stats.seconds < this.empReady)return this.toast('EMP recharging');this.empReady=this.stats.seconds+12;this.emp(); });
        this.bind('L', () => {if(!progression.has('recall'))return this.toast('Unlock Recall in the skill tree');if(this.stats.seconds<this.recallReady)return this.toast('Recall recharging');this.recallReady=this.stats.seconds+30;this.recoverPosition();this.toast('Recall: returned to checkpoint');});
        this.bind('SEMICOLON', () => this.signalScan());
        const archiveKey = (e:KeyboardEvent) => { if(e.repeat||!scene.scene.isActive()||this.panelClose)return;this.eggKeys.push(e.code);if(this.eggKeys.length>10)this.eggKeys.shift();if(this.eggKeys.join(',')==='ArrowUp,ArrowUp,ArrowDown,ArrowDown,ArrowLeft,ArrowRight,ArrowLeft,ArrowRight,KeyB,KeyA'&&progression.egg('legacy-30')){this.toast('LEGACY PROTOCOL FOUND — 30 lives? Nice try. Archive +50 XP.');this.spark(p.x,p.y,0xffd166,30);} };
        scene.input.keyboard?.on('keydown',archiveKey);
        // Pointer controls complement the starter touch movement controls.
        const actions = [['E', 'WIRE'], ['Q', 'ECHO'], ['F', 'PHASE'], ['X', 'HACK'], ['H', 'HINT'], ['M', 'ASSIST'], ['T','SKILLS'], ['I','BAG'], ['O','CO-OP'], ['SEMICOLON','SCAN']];
        scene.add.rectangle(0, GAME.HEIGHT - 24, GAME.WIDTH, 24, 0x050b14, 0.72).setOrigin(0).setScrollFactor(0).setDepth(89);
        let actionX = 10;
        for (const [key, label] of actions) {
            const chip = scene.add.text(actionX, GAME.HEIGHT - 12, `${key === 'SEMICOLON' ? ';' : key} ${label}`, { fontFamily: GAME.MONO, fontSize: '11px', color: '#b5fbe9', backgroundColor: '#0e2a38', padding: { x: 6, y: 2 } })
                .setOrigin(0, .5).setScrollFactor(0).setDepth(90).setInteractive({ useHandCursor: true });
            chip.on('pointerdown', () => this.keyHandlers.find(([k]) => k === key)?.[1]());
            actionX += chip.width + 6;
        }
        this.coop.onStage = (s) => { if (this.alive) scene.coopAdvance(s.level, !!s.complete); };
        this.coop.resume();
        this.sync();
        scene.time.delayedCall(1500,()=>this.toast(`SIGNAL CONTRACT: ${CONTRACTS[this.contract].name} — ${CONTRACTS[this.contract].description}`));
        scene.events.once('shutdown', () => { this.alive = false; this.coop.detach();
            // Restarts and stage changes reopen the Game scene and resume the room; anything else ends co-op.
            window.setTimeout(() => { if (!scene.game.scene.isActive(SCENES.GAME)) CoopClient.endSession(); }, 400); this.panelClose?.(); this.music.stop(); scene.input.off('pointerdown',startMusic); scene.input.keyboard?.off('keydown', startMusic); scene.input.keyboard?.off('keydown',archiveKey); for (const [key, fn] of this.keyHandlers)
            scene.input.keyboard?.off(`keydown-${key}`, fn); void this.audio?.close().catch(() => { }); });
    }
    private bind(key: string, fn: () => void): void { const handler = (event?: KeyboardEvent) => { if (!event?.repeat && !this.panelClose && this.scene.scene.isActive() && this.scene.player.body.enable && !this.scene.player.dead)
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
    private makeRobot(spec: Robot): void { const { x, y } = this.world(spec); const body = this.scene.add.rectangle(x, y, 26, 24, 0x7f405c).setStrokeStyle(2, 0xff8193).setDepth(21); const eye = this.scene.add.rectangle(x + 5, y - 3, 8, 5, 0xffe6a4).setDepth(22); this.robots.push({ spec, body, eye, x, y, hackedUntil: 0, disabled: false, brain:createBrain(), stunUntil:0, index:this.robots.length }); }
    private toast(text: string): void { bus.emit('toast', { text }); }
    private tone(hz: number, duration = .12): void { try {
        if (audioPrefs.muted || typeof AudioContext === 'undefined')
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
    private near(x: number, y: number, r = 68 + this.rangeBonus()): boolean { return Phaser.Math.Distance.Between(this.scene.player.x, this.scene.player.y, x, y) < r; }
    private rewire(): void { const t = this.terminals.filter(t => this.near(t.x, t.y)).sort((a, b) => Math.abs(a.x - this.scene.player.x) - Math.abs(b.x - this.scene.player.x))[0]; if (!t) {
        this.toast('Move close to a terminal to rewire.');
        return;
    } if(this.coop.active){if(this.coop.send('wire',t.spec.bank)){this.stats.rewires++;this.toast(`Shared bank ${t.spec.bank}: signal sent`);this.tone(660);}return;} const next = route(this.banks, t.spec); this.stats.rewires++; this.toast(`BANK ${t.spec.bank}: ${next.toUpperCase()} powered`); this.tone(660); this.spark(t.x, t.y - 12, color, 12); this.scene.cameras.main.flash(110, 70, 170, 150); this.sync(); }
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
        this.toast(`Recording echo: Q to deploy (max ${this.maxRecord()} seconds)`);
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
    } if(this.coop.active){if(this.coop.send('phase')){this.toast('Shared phase shift requested');if(progression.has('phase'))this.cooldown=this.stats.seconds+1;}return;} this.phase = newPhase; if(progression.has('phase'))this.cooldown=this.stats.seconds+1; this.scene.cameras.main.flash(180, this.phase ? 125 : 30, 70, this.phase ? 220 : 140); this.tone(this.phase ? 380 : 760); this.sync(); }
    private hack(): void { const r = this.robots.filter(r => !r.disabled && this.near(r.body.x, r.body.y, 130 + (progression.has('range') ? 60 : 0) + (progression.gear('lens') ? 50 : 0))).sort((a, b) => Math.abs(a.body.x - this.scene.player.x) - Math.abs(b.body.x - this.scene.player.x))[0]; if (!r) {
        this.toast('No robot within hack range.');
        return;
    } const duration=progression.has('hack')?14:8; this.coop.send('hack',undefined,r.index,duration); r.hackedUntil = this.stats.seconds + duration; this.toast(`${r.spec.kind.toUpperCase()} hacked / ${duration} seconds`); this.tone(980); }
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
            const on = this.near(pl.x, pl.y, 24) || this.coop.peers.some(peer=>Math.hypot(peer.x-pl.x,peer.y-pl.y)<24||(peer.echoX!==null&&peer.echoY!==null&&Math.hypot(peer.echoX-pl.x,peer.echoY-pl.y)<24)) || (this.echo.visible && Phaser.Math.Distance.Between(this.echo.x, this.echo.y, pl.x, pl.y) < 24);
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
        if (this.recording && now - this.recordStart >= this.maxRecord())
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
        this.updateExpansion(now);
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
                if(progression.has('medic')&&!this.medicSpent&&gameState.restoreLife()){this.medicSpent=true;this.toast('Recovery Loop: +1 life');}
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
                const archive = `${this.scene.levelDef.id}:memory:${this.secrets.indexOf(m)}`;
                if(progression.reward(archive,45,3)){progression.add('repair');if(this.secrets.indexOf(m)>0){progression.egg('archive-'+archive);if(this.scene.levelDef.id==='1-1')this.scene.time.delayedCall(2000,()=>this.toast('Archive 1986: up up down down left right left right B A'));}}
                this.toast('Memory recovered / +250 · archive loot on first discovery');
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
            const stunned = r.stunUntil > now;
            const goalX = mimic ? mimic.x : p.x;
            const canMove = (dir:number) => {const ahead=r.body.x+dir*20;const blocked=this.devices.some(d=>d.active&&d.spec.kind==='gate'&&Math.abs(ahead-d.rect.x)<d.rect.width/2+9&&Math.abs(r.y-d.rect.y)<d.rect.height/2+12);return !blocked&&(r.spec.kind==='drone'||(this.scene.level.isSolidAt(ahead,r.y+19)&&!this.scene.level.isSolidAt(ahead,r.y)));};
            const decision = think(r.brain,{now,x:r.body.x,anchor:r.x,playerX:goalX,playerY:p.y,y:r.y,playerVX:p.body.velocity.x,deaths:this.stats.deaths,kind:r.spec.kind,friendly,stunned,groundLeft:canMove(-1),groundRight:canMove(1),dt});
            const x=decision.x, y=r.y+(r.spec.kind==='drone'?Math.sin(now*3)*18-14:0);
            const tint = friendly?0x207f6d:stunned?0x415b91:decision.mode==='windup'?0xe7a049:decision.mode==='strike'?0xc53d49:shielded?0x8e5caa:0x7f405c;
            r.body.setPosition(x,y).setVisible(!asleep).setFillStyle(tint).setStrokeStyle(decision.mode==='windup'?3:2,friendly?color:decision.mode==='windup'?0xffdf88:0xff8193);
            r.eye.setPosition(x+5*(r.brain.direction||1),y-3).setVisible(!asleep).setFillStyle(stunned?0x8ad3ff:decision.mode==='windup'?0xffffff:0xffe6a4);
            if (friendly) {
                for (const other of this.robots)
                    if (other !== r && !other.disabled && Phaser.Math.Distance.Between(x, y, other.body.x, other.body.y) < 45) {
                        other.disabled = true; this.coop.send('disable',undefined,other.index);
                        other.body.setVisible(false);
                        other.eye.setVisible(false);
                        gameState.addScore(100);
                        this.robotLoot(other);
                    }
            }
            else if (!asleep && !stunned && this.near(x, y, 24) && now > this.cooldown) {
                if (p.body.velocity.y > 40 && p.y < y - 9 && !shielded) {
                    r.disabled = true; this.coop.send('disable',undefined,r.index);
                    r.body.setVisible(false);
                    r.eye.setVisible(false);
                    p.bounce();
                    gameState.addScore(150);
                    this.robotLoot(r);
                    this.tone(300);
                    this.scene.cameras.main.shake(90, .004);
                }
                else if (!this.assist && decision.danger) {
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
        if (!this.music.active && now - this.lastTone > (this.spec.boss ? .44 : .72)) {
            this.lastTone = now;
            const sequence = this.spec.boss ? [98, 98, 147, 110, 98, 196, 147, 110] : this.phase ? [147, 220, 294, 247, 147, 196, 220, 165] : [196, 294, 330, 392, 294, 330, 247, 294];
            this.tone(sequence[this.musicStep++ % sequence.length], .18);
        }
        const nearby = this.terminals.find(t => this.near(t.x, t.y));
        this.prompt.setText(nearby ? `E / REROUTE ${nearby.spec.bank}  [${nearby.spec.targets.join(' / ')}]` : this.recording ? `RECORDING ${(now - this.recordStart).toFixed(1)} / ${this.maxRecord()}s` : this.replay.length ? 'ECHO ACTIVE' : this.phaseEnabled ? `PHASE ${this.phase ? 'B' : 'A'}` : '');
        this.prompt.setVisible(!!this.prompt.text);
        this.overlay.setText(`⏱ ${now.toFixed(1)}s   ✖ ${this.stats.deaths}   ◈ MEM ${this.stats.secrets}${this.phaseEnabled ? `   PHASE ${this.phase ? 'B' : 'A'}` : ''}${this.assist ? '   ASSIST' : ''}${this.scene.levelDef.id === '1-6' ? `   ${this.plan.profile} · seed ${this.seed} · N/J/K` : ''}`);
    }
    private updateBoss(now: number): void { const remaining = ['shield', 'pulse', 'core'].filter(id => !Object.values(this.banks).includes(id)).length; const pos = this.world({ x: 55, y: 10 }); this.bossCore?.clear().fillStyle(remaining ? 0x6b2943 : 0x1e8b72, .9).fillCircle(pos.x, pos.y, 42).lineStyle(3, remaining ? 0xff7182 : color).strokeCircle(pos.x, pos.y, 46 + Math.sin(now * 4) * 3).fillStyle(remaining ? 0xff7182 : color).fillCircle(pos.x, pos.y, 14); this.bossText?.setText(`CORE / ${remaining} SUBSYSTEMS`); if (!this.pulse)
        return; const p = this.scene.player, cycle = now % 5; const danger = remaining > 0 && p.x > 24 * 32 && p.x < 52 * 32 && !this.assist; const round=Math.floor(now/5); if(round!==this.bossCycle){this.bossCycle=round;this.bossLane=this.adaptiveBoss?Math.max(0,Math.min(2,Math.round((p.x/32-31)/7))):(round+this.plan.variant)%3;} const px=(31+this.bossLane*7)*32; this.pulse.setPosition(px, 469).setVisible(danger).setAlpha(cycle > 3.8 ? .85 : .2); if (danger && cycle > 3.8 && cycle < 4.65 && this.intersects(this.pulse) && now > this.cooldown)
        this.harm(); }
    private toggleMusic(){this.toast(this.music.toggle()?'Audio muted':'Audio enabled');}
    private showPanel(tab:'skills'|'inventory'|'coop'){
        if(this.panelClose)return;
        input.clearTransient();this.scene.scene.pause();
        this.panelClose=openPanel(tab,{level:this.scene.levelDef.id,use:item=>this.useItem(item),join:code=>this.coop.join(code,this.banks,this.phase),leave:()=>this.coop.leave(),status:()=>this.coop.status,code:()=>this.coop.snapshot?.code??'',music:()=>this.toggleMusic(),close:()=>{this.panelClose=undefined;input.clearTransient();if(this.alive)this.scene.scene.resume();}});
    }
    private useItem(item:Item):boolean {
        if(item==='repair'){if(gameState.lives>=3||gameState.lives<=0||!progression.consume(item))return false;gameState.restoreLife();return true;}
        if(item==='capacitor'){if(this.cellShield||!progression.consume(item))return false;this.cellShield=true;return true;}
        if(item==='pulse'){if(!progression.consume(item))return false;this.emp();return true;}return false;
    }
    private emp(){let hits=0;for(const r of this.robots)if(!r.disabled&&this.near(r.body.x,r.body.y,180)){r.stunUntil=this.stats.seconds+4;this.coop.send('stun',undefined,r.index);hits++;}this.toast(`EMP: ${hits} robot(s) disabled for 4s`);this.spark(this.scene.player.x,this.scene.player.y,0x99eaff,24);this.tone(190,.25);}
    private recoverPosition(){const p=this.scene.player;this.cooldown=this.stats.seconds+1.4;p.body.reset(this.checkpoint.x,this.checkpoint.y);p.setPosition(this.checkpoint.x,this.checkpoint.y);p.body.setVelocity(0,0);}
    private robotLoot(r:RobotView){const id=`${this.scene.levelDef.id}:robot:${r.index}`;if(progression.reward(id,20,progression.has('salvage')?3:2)){if(r.index%3===0)progression.add('pulse');this.toast('Robot salvage recovered');}}
    private signalScan(){if(this.stats.seconds<this.nextScan){this.toast('Scanner recharging');return;}this.nextScan=this.stats.seconds+8;this.scanUntil=this.stats.seconds+3;this.toast('Signal scan: nearby memories and devices revealed');this.tone(720);}
    private updateExpansion(now:number){
        const p=this.scene.player,peer=this.coop.peers.find(x=>x.x>=0);
        this.partnerPing.clear();
        if(peer){const jump=!this.partner.visible||Math.hypot(this.partner.x-peer.x,this.partner.y-peer.y)>200;this.partner.setPosition(jump?peer.x:Phaser.Math.Linear(this.partner.x,peer.x,.35),jump?peer.y:Phaser.Math.Linear(this.partner.y,peer.y,.35)).setFlipX(peer.flip).setFrame(peer.frame).setVisible(true);this.partnerLabel.setPosition(this.partner.x,this.partner.y-24).setVisible(true);if(Date.now()-peer.ping<2500)this.partnerPing.lineStyle(2,0xffd166,.85).strokeCircle(peer.x,peer.y,18+Math.sin(now*8)*5);
        }else{this.partner.setVisible(false);this.partnerLabel.setVisible(false);}
        if(peer&&peer.echoX!==null&&peer.echoY!==null)this.partnerEcho.setPosition(peer.echoX,peer.echoY).setVisible(true);else this.partnerEcho.setVisible(false);
        // An optional cooperative reward: a live partner or recorded echo holds a plate while you reach a memory.
        if(!this.resonance&&this.plates.length&&this.secrets.some(m=>this.near(m.shape.x,m.shape.y,32))&&this.plates.some(pl=>(peer&&(Math.hypot(peer.x-pl.x,peer.y-pl.y)<24||(peer.echoX!==null&&peer.echoY!==null&&Math.hypot(peer.echoX-pl.x,peer.echoY-pl.y)<24)))||(this.echo.visible&&Math.hypot(this.echo.x-pl.x,this.echo.y-pl.y)<24))){this.resonance=true;if(progression.egg(`resonance-${this.scene.levelDef.id}`)){progression.add('capacitor');this.toast('RESONANCE CACHE: two signals synchronized / shield cell + archive');this.spark(p.x,p.y,0xffd166,30);}}
        this.scan.clear();if(now<this.scanUntil){const radius=260;this.scan.lineStyle(2,0x74f1d1,.45).strokeCircle(p.x,p.y,radius);for(const m of this.secrets)if(!m.done&&this.near(m.shape.x,m.shape.y,radius))this.scan.lineStyle(2,0xffd166,.9).strokeCircle(m.shape.x,m.shape.y,22);for(const t of this.terminals)if(this.near(t.x,t.y,radius))this.scan.lineStyle(2,0x74f1d1,.8).strokeCircle(t.x,t.y,20);}
        this.expansionHud.setText(`XP ${progression.data.xp} · SP ${progression.data.points} · SALV ${progression.data.salvage}   ${this.coop.status.slice(0,30)}   ⚑ ${CONTRACTS[this.contract].name}`);
    }
    /** True while connected to a co-op room. */
    get coopActive(): boolean { return this.coop.active; }
    /** Reached the exit in co-op: tell the room and wait for the partner. */
    coopFinish(): void { this.coop.send('finish'); this.toast('At the exit. Waiting for your partner…'); this.tone(880); }
    canFinish(): boolean { if (this.spec.boss && ['shield', 'pulse', 'core'].some(id => !Object.values(this.banks).includes(id))) {
        this.toast('Disable all three Core subsystems first.');
        return false;
    } return true; }
    respawn(): boolean { const falling=this.scene.player.y>this.scene.level.heightPx+120;if(!falling){if(this.stats.seconds<this.cooldown)return true;if(this.cellShield||(progression.has('shield')&&!this.shieldSpent)||(progression.gear('armor')&&!this.armorSpent)){if(this.cellShield)this.cellShield=false;else if(progression.has('shield')&&!this.shieldSpent)this.shieldSpent=true;else this.armorSpent=true;this.cooldown=this.stats.seconds+1.5;this.toast('Shield absorbed the hit');this.tone(950);return true;}} this.stats.deaths++; if (!this.assist && !gameState.loseLife())
        return false; this.cooldown = this.stats.seconds + 1.4; this.scene.player.body.reset(this.checkpoint.x, this.checkpoint.y); this.scene.player.setPosition(this.checkpoint.x, this.checkpoint.y); this.scene.player.body.setVelocity(0, 0); this.scene.cameras.main.shake(110, .006); this.toast('Recovered at checkpoint'); this.tone(100, .2); return true; }
    finish(): Telemetry { if(!this.usedAssist&&CONTRACTS[this.contract].check(this.stats))progression.reward(`${this.scene.levelDef.id}:contract:${this.contract}`,60,3); progression.reward(`${this.scene.levelDef.id}:clear`,120,5); if(this.stats.deaths===0&&!this.usedAssist)progression.reward(`${this.scene.levelDef.id}:perfect`,40,2); if (!this.usedAssist && !this.usedCoop && (!this.best || this.stats.seconds < this.best.seconds))
        storageSet(`decodify.protocol.best.${this.scene.levelDef.id}`, { seconds: this.stats.seconds, track: this.track }); const achievements = storageGet<string[]>('decodify.protocol.achievements') ?? []; if (this.stats.deaths === 0 && !this.usedAssist && !achievements.includes('DEATHLESS'))
        achievements.push('DEATHLESS'); if (this.stats.secrets && !achievements.includes('ARCHIVIST'))
        achievements.push('ARCHIVIST'); if (grade(this.stats) === 'S' && !this.usedAssist && !achievements.includes('SIGNAL MASTER'))
        achievements.push('SIGNAL MASTER'); storageSet('decodify.protocol.achievements', achievements); planChallenge({ ...this.stats }); return { ...this.stats }; }
}
