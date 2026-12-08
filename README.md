# Decodify: Corrupted Sector

A 2D Phaser 3 + TypeScript platformer built for the **Decode December Online Preliminary Hackathon**, on top of the Decodify starter kit.

You play a debugger sent into a game build that is being eaten by corruption. World 1 is the clean build, where your guide **Patch** teaches the basics and starts noticing blocks that flicker when they shouldn't. World 2, the **Corrupted Sector**, is where the bugs live: floors that phase in and out of existence, enemies that teleport, and firewalls that only break once you decode every data shard in the level.

## Quickstart

Requires **Node 22.12+**.

```bash
npm install
npm run dev
```

On Windows PowerShell use `npm.cmd` if script execution is blocked. Open the printed URL, press Enter twice and play. **Judges: press `U` on Level Select to unlock every level.**

## Controls

| Action | Keys |
| :--- | :--- |
| Move | `A` / `D` or Left / Right |
| Jump (hold for higher) | `Space`, `W`, `Z`, or Up |
| Restart (from last checkpoint) | `R` |
| Pause | `Esc` or `P` |
| Pause menu | `Esc`/`P` resume, `R` full restart, `Q` quit to Level Select |
| Level Select | Left / Right pick a level, Up / Down switch world, Enter play |
| Unlock all levels (Level Select) | `U` |
| Tuning panel | `~` (backtick) |
| Erase saved progress | `R` twice on the title screen |

Touch devices get on-screen controls automatically.

## Levels

| Level | Name | What it is about |
| :--- | :--- | :--- |
| 1-1 | First Steps | Movement, jumping and stomping. Patch is introduced; a pair of flickering blocks over the exit hints at what's coming. Now has a checkpoint. |
| 1-2 | The Toolkit | Springs, a moving lift and save beacons. Patch warns that the corruption is spreading. |
| **2-1** | **Bitstream** *(new)* | Teaches glitch blocks safely (the first gap is a shallow dip, not a pit), then over real pits. First data shards and firewall, and the first Glitchling. |
| **2-2** | **Firewall** *(new)* | A tall vertical climb. Three shards are spread up the shaft, guarded by Glitchlings. A hidden route of six glitch blocks that vanish one after another leads to a hidden coin cache. |
| **2-3** | **Kernel Panic** *(new)* | The 92-tile finale. Bridges whose blocks swap in pairs, a spring up to a high glitch bridge, a moving platform over a bed of spikes, a final bridge that disappears from one end to the other, two checkpoints, and the Debugger at the end. |

All levels are plain JSON in `src/levels/` and pass `npm run validate`.

## New mechanics

All of these are data-driven entities registered in `src/content/index.ts` and placed from level JSON:

- **Glitch Block** (`glitch.block`, `src/entities/GlitchBlock.ts`): a solid block that phases in and out on a timer (`period`, `offset`, `onFraction`, `warnMs`). It jitters and flickers before it vanishes, so the timing is always readable. It never rematerialises inside the player. The timing math is pure and unit-tested (`src/utils/glitch.ts`).
- **Data Shards + Firewall** (`shard`, `firewall`): a firewall seals the exit until every shard in the level is collected. The HUD shows `◆ 2/3`, and the wall dissolves with a shake and a flash.
- **Checkpoint beacon** (`checkpoint`): saves your respawn point together with the coins, shards and score you had at that moment, so dying never makes you redo collected pickups and restarting can't be used to farm score.
- **Glitchling enemy** (`enemy.glitch`, `src/entities/enemies/Glitchling.ts`): patrols, then charges with a flicker and **teleports** up to `blink` tiles ahead. It only lands on solid floor and leaves an afterimage. Stompable.
- **Circuit-board tileset** for the glitch theme (`Theme.tiles`), so World 2 looks different from World 1.

## Look and feel

- **Glitch theme** for World 2: circuit-board tiles, a server-rack skyline with blinking LEDs and falling data streaks.
- All new art (glitch blocks, shards, firewall, checkpoint beacon, Glitchling) is procedural canvas drawing, so there are no new asset files.
- Particle bursts, screen shake and flashes on shard pickups, the firewall opening, checkpoints and level clear.

## Engine fixes to the starter

Bugs found in the starter and fixed:

- Level Select cards stacked every time you came back to it, and pressing `U` didn't visibly unlock anything. Worlds are now paged and locked levels explain what to finish first.
- `R`, pause or the goal could still trigger while dying or during the game-over delay, which let you keep playing with 0 lives.
- Restarting kept the coins and score you'd collected while the coins respawned (score farming), and the level best saved the whole run's score.
- The level manager kept the *last* goal while the validator assumed the first.
- The HUD was drawn on top of the pause overlay, and a jump pressed while paused fired on resume.
- The player could walk off the left or right edge of the map.
- Walkers jittered on one-way platforms instead of patrolling them.
- The game now auto-pauses when the window loses focus. Entity factories are guarded so a bad JSON object can't crash level loading.

## AI status

No runtime AI feature ships in this build, so the game is fully offline. `vite.config.ts` adds a `/llm-status` dev endpoint that reports whether the gateway is reachable, always with HTTP 200 so an offline gateway produces no console errors. It is groundwork for NPC dialogue and level generation (see `tasks/plan.md`, Phase 4).

## Credits

- Base: the Decodify starter kit by Forkship (Phaser 3, TypeScript, Vite).
- All art is procedural canvas drawing (`src/core/textures.ts`). The circuit tiles, glitch blocks, shards, firewall, checkpoint and Glitchling are new.
- Level design, mechanics and polish by our team, with help from AI coding assistants (Claude Code).

## Project map

```text
src/
  ai/client.ts            optional OpenAI-compatible client (not used yet)
  config/                 game size, physics tuning, themes (meadow, dusk, glitch)
  content/index.ts        entity registrations used by level JSON
  core/                   event bus, registry, procedural textures, background
  entities/               Player, enemies (Walker, Glitchling), GlitchBlock, Shard,
                          Firewall, Checkpoint, Coin, Spring, MovingPlatform, Npc, Goal
  levels/                 worlds.ts, world1/*.json, world2/*.json
  scenes/                 Boot/Title, LevelSelect, Game, HUD, Pause, Result
  systems/                GameState, LevelManager, SaveManager, InputManager
  utils/                  math, glitch timing, level validation
tests/unit/               Vitest: game state + checkpoints, glitch timing, save, registry,
                          level validation
```

## Scripts

| Command | What it does |
| :--- | :--- |
| `npm run dev` | Start the Vite dev server |
| `npm run check` | Decodify identity check, secret scan, `validate`, `typecheck`, `test`, `build` |
| `npm run validate` | Validate every level JSON |
| `npm test` | Run the unit tests |
| `npm run build` | Type-check and build into `dist/` |
| `npm run test:e2e` | Playwright smoke test (`npx playwright install chromium` once) |

`npm run check` passes on this build.
