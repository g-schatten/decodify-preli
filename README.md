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
| Mute / unmute sound | `M` (anywhere, remembered) |
| Level Select | Left / Right pick a level, Up / Down switch world, Enter play |
| Decompile a new sector (Level Select) | `G` (AI-designed when the gateway is up, seeded offline otherwise) |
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
| **2-2** | **Firewall** *(new)* | A tall vertical climb. Three shards are spread up the shaft, guarded by Glitchlings. A hidden route of six glitch blocks that vanish one after another leads to a secret shard. |
| **2-3** | **Kernel Panic** *(new)* | The 92-tile finale. Bridges whose blocks swap in pairs, a spring up to a high glitch bridge, a moving platform over a bed of spikes, a final bridge that disappears from one end to the other, two checkpoints, and the Debugger at the end. |

All levels are plain JSON in `src/levels/` and pass `npm run validate`.

## New mechanics

All of these are data-driven entities registered in `src/content/index.ts` and placed from level JSON:

- **Glitch Block** (`glitch.block`, `src/entities/GlitchBlock.ts`): a solid block that phases in and out on a timer (`period`, `offset`, `onFraction`, `warnMs`). It jitters and flickers before it vanishes, so the timing is always readable. It never rematerialises inside the player. The timing math is pure and unit-tested (`src/utils/glitch.ts`).
- **Data Shards + Firewall** (`shard`, `firewall`): a firewall seals the exit until every shard in the level is collected. The HUD shows `◆ 2/3`, and the wall dissolves with a shake, a flash and a sound.
- **Checkpoint beacon** (`checkpoint`): saves your respawn point together with the coins, shards and score you had at that moment, so dying never makes you redo collected pickups and restarting can't be used to farm score.
- **Glitchling enemy** (`enemy.glitch`, `src/entities/enemies/Glitchling.ts`): patrols, then charges with a flicker and **teleports** up to `blink` tiles ahead. It only lands on solid floor and leaves an afterimage. Stompable.
- **Decompiled sectors**: endless extra levels from `G` on Level Select (see AI features below).
- **Circuit-board tileset** for the glitch theme (`Theme.tiles`), so World 2 looks different from World 1.

## Polish

- **Synthesised audio** (`src/systems/Sfx.ts`): every sound is generated with WebAudio oscillators and noise, so there are no audio files. It covers jumps, landings, coins, shards, stomps, getting hurt, death, springs, checkpoints, the firewall opening, warnings before a glitch block vanishes, Glitchling teleports, jingles for level complete and game over, menus and NPC chatter. `M` mutes. The game falls back to silence if audio is unavailable.
- **Game feel:** a brief freeze on stomps and shard pickups, landing dust, a red and cyan split-image flash on hits, death bursts, a camera that looks ahead as you run, and screen shake and flashes.
- **HUD:** a level timer that keeps counting across deaths, a death counter, the shard counter and a `MUTED` indicator.
- **Result screen:** time, coins, shards, score, deaths, and the best time saved for each level ("NEW BEST TIME!"). Level Select shows best times.
- **Title screen:** glitch theme with a red and cyan glitching DECODIFY logo.

## Engine fixes to the starter

Bugs found in the starter and fixed:

- Level Select cards stacked every time you came back to it, and pressing `U` didn't visibly unlock anything. Worlds are now paged and locked levels explain what to finish first.
- Springs were capped by the fall-speed limit and cut short when you released jump. They now give their full launch.
- `R`, pause or the goal could still trigger while dying or during the game-over delay, which let you keep playing with 0 lives.
- Restarting kept the coins and score you'd collected while the coins respawned (score farming), and the level best saved the whole run's score.
- The level manager kept the *last* goal while the validator assumed the first.
- The HUD was drawn on top of the pause overlay, and a jump pressed while paused fired on resume.
- The player could walk off the left or right edge of the map.
- Walkers jittered on one-way platforms and stacked into each other instead of turning.
- Stomp detection hurt you when you walked off a ledge onto an enemy.
- Riding a moving platform downward jittered.
- The level hint replayed after every death, and a new toast was cut short by the previous toast's timer.
- On game over, Enter went to Level Select while "Try again" was highlighted.
- NPC lines changed too fast to read.
- The game now auto-pauses when the window loses focus. Entity factories are guarded so a bad JSON object can't crash level loading.

## AI features and offline fallback

Three runtime AI features. Each starts with a deterministic, authored fallback and only *upgrades* it when the model answers, so the game boots, plays and can be finished with the gateway switched off. No model call is ever awaited inside the game loop.

| Feature | Online (gateway up) | Offline / bad reply |
| :--- | :--- | :--- |
| **Live NPC dialogue** (`src/ai/dialogue.ts`). Patch and the Debugger (`"ai": "patch" / "debugger"` in level JSON) | Lines written for *your* run: deaths on this level, what killed you, shards, time. The NPC's name gets a cyan `◆`. Cached per level and number of deaths. | The level's authored lines, plus a situational line picked from your last death cause. |
| **Adaptive hints** (`src/ai/hints.ts`) | After 2 deaths in the same spot, the model gets an ASCII slice of the map around where you died (enemies, glitch blocks, shards marked) and gives one tip for that exact spot. The toast starts with `◆ Debugger:`. | An authored tip for that level and cause of death (pit, spike, enemy or glitch). |
| **Decompile a Sector** (`src/ai/levelGen.ts`, `G` on Level Select) | The model acts as the *designer*: it returns JSON with a name, hint, Patch's intro lines and an ordered list of segments from a catalogue of 12 hand-built, tested chunks. The JSON is checked against a schema, retried once if bad, then stitched and checked with `validateLevel`. | A seeded offline generator picks the segments with a difficulty ramp. Unit tests build 200 seeds and require every one to pass validation. |

Why segments instead of raw tiles? A model asked for raw tile maps often returns rows of different lengths, unreachable shards or impossible jumps. Letting it choose *design* (sequence, pacing, theme, writing) while the code guarantees the geometry gives variety without broken levels.

**Gateway status.** On boot the game checks the gateway through a tiny dev-server endpoint (`/llm-status`, added in `vite.config.ts`). It always answers HTTP 200 with `{online}`, so an offline gateway produces **no console errors**. The title screen and the HUD show `● AI live` or `○ AI offline`. While offline, features use their fallback at once instead of waiting for a timeout, and the gateway is checked again every 20 s, so starting it mid-game is picked up. Gameplay calls time out after 8–12 s, and any failure switches to offline.

**Setup.** Copy `.env.example` to `.env.local` and set `FREELLMAPI_URL`, `VITE_AI_API_KEY` and `VITE_AI_MODEL` (see [docs/AI.md](docs/AI.md)). No keys live in `src/`, and `.env.local` is gitignored. A static production build has no `/llm` proxy, so AI is simply off there and the game plays fully offline.

## Credits

- Base: the Decodify starter kit by Forkship (Phaser 3, TypeScript, Vite).
- All art is procedural canvas drawing (`src/core/textures.ts`). The circuit tiles, glitch blocks, shards, firewall, checkpoint and Glitchling are new.
- All audio is synthesised at runtime (`src/systems/Sfx.ts`). No third-party sound or music assets.
- Level design, mechanics and polish by our team, with help from AI coding assistants (Claude Code).

## Project map

```text
src/
  ai/                     client (timeouts, JSON/line parsing), status probe,
                          live dialogue, adaptive hints, sector generator
  config/                 game size, physics tuning, themes (meadow, dusk, glitch)
  content/index.ts        entity registrations used by level JSON
  core/                   event bus, registry, procedural textures, background
  entities/               Player, enemies (Walker, Glitchling), GlitchBlock, DataShard,
                          Firewall, Checkpoint, Coin, Spring, MovingPlatform, Npc, Goal
  levels/                 worlds.ts, world1/*.json, world2/*.json
  scenes/                 Boot/Title, LevelSelect, Game, HUD, Pause, Result
  systems/                GameState, LevelManager, SaveManager, InputManager, Sfx
  utils/                  math, glitch timing, time formatting, level validation
tests/unit/               Vitest: game state, glitch timing, save, registry, validation, format,
                          AI parsing, hint logic, generator validity (200 seeds)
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
