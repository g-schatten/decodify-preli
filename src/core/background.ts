import Phaser from 'phaser';
import { DEPTH, GAME } from '@/config/game';
import type { Theme } from '@/types';

/**
 * Cheap parallax backdrop: three layers of shapes at different scroll factors.
 * No textures, no assets. Swap in tile sprites if you want a richer look.
 */
export function createBackground(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  scene.cameras.main.setBackgroundColor(theme.sky);
  const grid=scene.add.graphics().setScrollFactor(.2).setDepth(DEPTH.background+1);
  grid.lineStyle(1,0x74d9d0,.10);
  for(let x=0;x<widthPx*.2+GAME.WIDTH;x+=48){grid.beginPath();grid.moveTo(x,0);grid.lineTo(x,GAME.HEIGHT);grid.strokePath();}
  for(let y=0;y<GAME.HEIGHT;y+=48){grid.beginPath();grid.moveTo(0,y);grid.lineTo(widthPx*.2+GAME.WIDTH,y);grid.strokePath();}
  const skyline=scene.add.graphics().setScrollFactor(.3).setDepth(DEPTH.hills+2);
  for(let x=0,i=0;x<widthPx*.3+GAME.WIDTH;x+=92,i++){
    const h=90+(i*73%170);skyline.fillStyle(0x0b1726,.5);skyline.fillRect(x,GAME.HEIGHT-h,65,h);
    skyline.fillStyle(0x8ed9ce,.22);for(let y=GAME.HEIGHT-h+12;y<GAME.HEIGHT-15;y+=23)skyline.fillRect(x+8,y,3,8);
    skyline.lineStyle(1,0x69cbbd,.25);skyline.strokeRect(x,GAME.HEIGHT-h,65,h);
  }

  // Sun / moon, pinned to the camera.
  const sun = scene.add
    .graphics()
    .setScrollFactor(0)
    .setDepth(DEPTH.hills - 1);
  sun.fillStyle(0xffffff, 0.18);
  sun.fillCircle(GAME.WIDTH - 150, 110, 80);
  sun.fillStyle(0xffffff, 0.3);
  sun.fillCircle(GAME.WIDTH - 150, 110, 52);

  if (theme.backdrop === 'circuit') {
    createCircuitBackdrop(scene, theme, widthPx);
    return;
  }

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -80; x < farWidth + 200; x += 180) {
    far.fillEllipse(x, GAME.HEIGHT - 6, 340, 220);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  near.fillStyle(theme.hillNear, 1);
  for (let x = 40; x < nearWidth + 200; x += 240) {
    near.fillEllipse(x, GAME.HEIGHT + 18, 420, 210);
  }

  const cloudWidth = widthPx * 0.1 + GAME.WIDTH;
  const clouds = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  clouds.fillStyle(theme.cloud, 0.75);
  let seed = 3;
  for (let x = 0; x < cloudWidth + 300; x += 260) {
    const y = 70 + ((seed = (seed * 7 + 5) % 11) / 11) * 110;
    clouds.fillEllipse(x, y, 150, 34);
    clouds.fillEllipse(x + 50, y - 12, 100, 30);
  }
}

/** Server-rack skyline with blinking status LEDs and falling data streaks. */
function createCircuitBackdrop(scene: Phaser.Scene, theme: Theme, widthPx: number): void {
  let seed = 5;
  const rand = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;

  const farWidth = widthPx * 0.25 + GAME.WIDTH;
  const far = scene.add.graphics().setScrollFactor(0.25).setDepth(DEPTH.hills);
  far.fillStyle(theme.hillFar, 1);
  for (let x = -40; x < farWidth + 200; x += 70 + rand() * 50) {
    const h = 140 + rand() * 200;
    far.fillRect(x, GAME.HEIGHT - h, 56, h);
  }

  const nearWidth = widthPx * 0.45 + GAME.WIDTH;
  const near = scene.add
    .graphics()
    .setScrollFactor(0.45)
    .setDepth(DEPTH.hills + 1);
  for (let x = 0; x < nearWidth + 200; x += 110 + rand() * 60) {
    const h = 90 + rand() * 140;
    near.fillStyle(theme.hillNear, 1);
    near.fillRect(x, GAME.HEIGHT - h, 80, h);
    // status LEDs
    for (let y = GAME.HEIGHT - h + 12; y < GAME.HEIGHT - 10; y += 18) {
      near.fillStyle(rand() < 0.2 ? theme.accent : theme.cloud, rand() < 0.5 ? 0.55 : 0.2);
      near.fillRect(x + 10, y, 6, 3);
    }
  }

  // Data streaks: thin vertical lines that drift downward and wrap.
  const streaks = scene.add.graphics().setScrollFactor(0.1).setDepth(DEPTH.clouds);
  const cols = Array.from({ length: 26 }, () => ({
    x: rand() * (widthPx * 0.1 + GAME.WIDTH),
    y: rand() * GAME.HEIGHT,
    len: 20 + rand() * 50,
    speed: 30 + rand() * 70,
  }));
  const tick = (_t: number, delta: number) => {
    streaks.clear();
    streaks.fillStyle(theme.cloud, 0.22);
    for (const c of cols) {
      c.y += (c.speed * delta) / 1000;
      if (c.y > GAME.HEIGHT) c.y = -c.len;
      streaks.fillRect(c.x, c.y, 2, c.len);
    }
  };
  // Scene event listeners survive a restart, so remove this one on shutdown.
  scene.events.on('update', tick);
  scene.events.once('shutdown', () => scene.events.off('update', tick));
}
