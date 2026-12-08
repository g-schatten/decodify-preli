# Decodify

**Rewire the world. Restore the signal.**

**Play it live:** https://decodify-k7nz.onrender.com · Team **TeraFlops**

> Hosted on Render's free tier: the first load after it has been idle can take about 30 seconds.

Decodify is a puzzle-action platformer built on the official Decode December starter. Players manipulate a corrupted network rather than simply moving through a fixed world. Every sector introduces a different way to alter the environment: route power, record an echo, shift reality, hack enemies and disable the Core. A sixth, optional challenge uses a telemetry-driven director to select validated level variants.

## Signal Link expansion

Added two-player online co-op, a 12-node skill tree, persistent RPG inventory and equipment, tactical enemy AI, hidden archives, scan abilities, resonance rewards, and profile-based Signal Contracts. Press **T** for skills, **I** for inventory, and **O** for co-op inside a stage. See [EXPANSION_GUIDE.md](EXPANSION_GUIDE.md) for the complete feature guide, controls, deployment and co-op limitations. The included Node room server requires no new dependencies; solo play never requires it. To play together, run `npm run coop` alongside Vite, or run `npm run build` then `npm run coop` to serve the production game and API on one port. Choose the same stage 1–5 on both clients and share the room code. Stage 6 remains solo. For your own music, place a licensed MP3 at `public/audio/bgm.mp3` and optionally `public/audio/boss.mp3`; synth remains the fallback.

## Run locally

Requires Node.js 22.12+ and a modern browser.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. On Windows PowerShell, use `npm.cmd ci` and `npm.cmd run dev` if npm scripts are blocked. Press Enter twice to launch Level 1. Press `U` on level select to unlock all levels for judging.

```sh
npm run check
npm run test:e2e
```

For the browser tests, first run `npx playwright install chromium`. The full check verifies identity, secrets, level structure, TypeScript, unit tests and production build. For a narrower dependency-free logic check after installing TypeScript, use `node verification/verify-independent.cjs`.

## Campaign

| Sector | Gameplay |
|---|---|
| 1 — The Awakening | Learn power-bank routing, an optional moving lift and an energy bridge. |
| 2 — Signal Lost | Power a bridge, disable a laser, hack patrol robots and unlock a gate. |
| 3 — Echo Chamber | Record your movement, leave a looping echo on a pressure plate, then cross the gate. |
| 4 — Reality Breach | Shift between A/B phases to cross a phase bridge and deactivate incompatible hazards. |
| 5 — The Core | Disable three protected subsystems while avoiding telegraphed pulse attacks. |
| 6 — Unknown Protocol | Optional seeded challenge with assisted, exploration and precision variants. |

All six maps are represented as JSON data and checked for correct custom device references. The two starter levels have been substantially reworked, with four additional levels. Small pits, optional elevated routes, coins, hidden memory fragments, checkpoints and enemy encounters provide additional progression.

## Controls

| Key | Action |
|---|---|
| A/D or arrows | Move |
| Space/W/Up/Z | Jump (hold for higher jump) |
| E | Cycle the nearby terminal's available destinations |
| Q | Start/stop recording; replay an echo (6s, up to 10s with skill) |
| F | Switch phase in Reality Breach |
| X | Hack a robot within range for 8s (14s with skill) |
| H | Request a contextual hint; repeated hints reveal more |
| M | Toggle assist; prevents custom hazard damage and allows checkpoint recovery |
| G | Toggle your personal-best ghost, after completing an unassisted run |
| V | Toggle gameplay audio / optional MP3 |
| T | Skill tree |
| I | RPG inventory, equipment and shop |
| O | Create/join/leave a co-op room |
| Y | Ping partner |
| Shift | Pulse Dash (requires skill) |
| C | Blackout EMP (requires skill) |
| L | Recall (requires skill) |
| ; | Signal scan |
| B | Toggle adaptive Core pulse sequence in Level 5 |
| N | Cycle the seed in Level 6 |
| J | Enter a shared challenge code, seed or natural-language preference in Level 6 |
| K | Restart Level 6 using the latest available director plan |
| R | Restart the level |
| Esc/P | Pause (Q in pause menu exits to level select) |
| ~ | Original movement tuning panel |
| U | Unlock every registered level on level select (judge shortcut) |

New gameplay controls E/Q/F/X/H/M/T/I/O/scan also have clickable HUD actions. Starter touch movement remains available. Echo tutorial: stand directly on the plate, press Q, remain there for a moment, then press Q again. The loop holds the plate as you move away. At bank terminals with multiple choices, the first press may power a lift; press E again to choose the bridge or laser suppression. The HUD labels each bank and its active target.

## Mechanics and systems

- **Signal banks:** one selected output per bank, with live visual circuit connections. Powered bridges/elevators activate; powered gates/lasers disable.
- **Echo:** bounded movement samples replay in a non-colliding holographic copy that can hold a plate. Echo samples are independent of the personal-best ghost.
- **Phase:** mutually exclusive physics bodies with overlap protection to avoid materializing solid barriers around the player.
- **Robots:** Sentinel patrols, Guardian with linked shield, delayed-motion Mimic, phase-dependent Stalker, hovering Drone. Temporary hacks make robots friendly; they can disable nearby hostile robots.
- **Boss:** three independently gated subsystems and a telegraphed pulse cycle, plus an opt-in alternate pattern.
- **Checkpoint recovery:** custom hazards return the player to the last checkpoint without rebuilding the level, preserving solved circuits and collected fragments. Three lives are refreshed for the next stage. Assist runs do not set personal-best ghosts.
- **Replay:** per-level timer, deaths, rewires, jump estimates, collected memories, grade, saved achievements and personal-best movement ghost. Challenge codes include seed, profile and variant for repeatability.
- **Presentation:** generated circuit tiles, neon palette, digital skyline/parallax, contextual prompts, signal lines, particles, phase flashes, impact shake, run trails and synth motifs. Original starter movement and tuning remain intact.

## AI director and offline behavior

The game is offline by default. The director classifies play using aggregate telemetry (time, distance, deaths, rewires, hints, jumps and memories). It selects a profile and a bounded variant: assisted, exploration or precision. The optional challenge generator can change reserved platforms, optional enemies and memories, but it never changes the required bridge, gates, floor or exit. Both standard level validation and protocol-reference validation run before using the generated layout. This is structural validation, not a formal proof of reachability.

To enable the starter OpenAI-compatible client, copy `.env.example` to `.env.local`, configure your local server and model, and restart Vite. Never commit `.env.local` or hardcode credentials. A Vite client environment variable is visible in a browser bundle: use a local gateway or server-side proxy for private production credentials rather than deploying a secret in a static frontend.

```env
VITE_AI_ENABLED=true
VITE_AI_BASE_URL=/llm/v1
VITE_AI_API_KEY=
VITE_AI_MODEL=auto
FREELLMAPI_URL=http://localhost:3001
```

At completion, the director immediately selects an offline configuration and then optionally requests a schema-constrained JSON decision. A valid online response can update the next challenge; invalid responses, missing endpoint, network failures and timeouts leave the offline plan intact. The game loop never waits for an LLM. The bonus HUD identifies its applied plan as Offline, Online AI or Shared code. `J` requests a preference-based challenge, and `K` applies the newest completed plan; the active run is never changed mid-level. `H` immediately shows an offline contextual hint and can optionally request an allowlisted hint selection from the configured model. Stale mentor responses are discarded.

No live endpoint is required to finish the campaign. No external assets or runtime AI credentials are included. Optional user-supplied music is not bundled.

## Implementation map

| File | Responsibility |
|---|---|
| `src/protocol/model.ts` | Pure signal, phase, grading, fallback, schema and seed logic |
| `src/protocol/challenge.ts` | Deterministic bounded layout generation |
| `src/protocol/director.ts` | Async LLM client orchestration, offline policy and shared codes |
| `src/protocol/ProtocolSystem.ts` | Interactive entities, physics, replay, hazards, feedback and metrics |
| `src/levels/world1/1-*.json` | Six campaign/challenge maps and custom protocol definitions |
| `src/scenes/GameScene.ts` | Scene integration, collisions, checkpoints, progression |
| `tests/unit/protocol.test.ts` | Unit tests for signal rules, offline policy and generation |
| `tests/e2e/protocol.spec.ts` | Browser integration tests for unlock, rewiring, echo, phase and offline bonus |

## Credits

- Official Decodify starter, Decode December organizers: Phaser architecture, original sprites and movement, audio-independent starter utilities and documentation.
- Signal expansion: original programmatic tiles, backgrounds, geometric entities, interface, synth feedback, level designs and gameplay logic created for this implementation with AI coding assistance (permitted by the competition rules).
- Phaser 3, TypeScript, Vite and Vitest retain their respective upstream licenses.
- No downloaded third-party art, music, fonts, API keys or `.env.local` are included.

## Verification status

See `verification/independent-results.txt` for the checks actually run during implementation: six level schema/reference checks, five logic groups and fifteen seed/variant checks (26 groups total), plus TypeScript syntax/transpilation. The framework-free logic modules passed strict standalone TypeScript checking. The full npm install failed in the build environment with `EAI_AGAIN` for registry.npmjs.org, so the full Phaser typecheck, Vitest suite, production build and browser tests have not been executed here. Run the full check and play all six levels before submission. Live AI and offline-after-disconnect browser behavior also need a real endpoint/browser verification. The demo script is provided; no video has been recorded.

## Expansion verification

See `verification/expansion-results.txt` for the executed network and RPG/AI logic tests. The check gate now also runs `test:coop` and `test:expansion`. No public room server has been deployed and the full browser/build verification remains pending; the included source is not certified submission-ready.

## World 2: Corrupted Sector

A second world built by a different teammate, reached after the Signal Campaign (press `Up`/`Down` on Level Select to switch worlds, `U` unlocks everything).

| Level | Name | What it is about |
| :--- | :--- | :--- |
| 2-1 | Bitstream | Teaches glitch blocks over a shallow dip, then over real pits. First data shards, firewall and Glitchling. |
| 2-2 | Firewall | A vertical climb with three shards guarded by Glitchlings, and a chain of vanishing blocks to a hidden coin cache. |
| 2-3 | Kernel Panic | Paired swap bridges, a spring onto a high glitch bridge, a moving platform over spikes, a collapsing final bridge, two checkpoints and the Debugger. |

New data-driven entities (registered in `src/content/index.ts`):

- **Glitch block** (`glitch.block`): phases in and out on a timer, shakes before it vanishes and never reappears inside the player. Timing is pure and unit-tested (`src/utils/glitch.ts`).
- **Data shards + firewall** (`shard`, `firewall`): the firewall blocks the exit until every shard is collected; the HUD shows `◆ n/N`.
- **Checkpoint beacon** (`checkpoint`): respawn there with the coins, shards and score you had when you touched it.
- **Glitchling** (`enemy.glitch`): patrols, flickers, then teleports up to `blink` tiles ahead, only onto safe floor.

Engine fixes: input locked while dying, no score farming on retry, map edges are walls, pause overlay above the HUD, auto-pause on focus loss, enemies patrol one-way platforms.

## Deploy on Render

`render.yaml` is a ready Blueprint: one Node web service that builds the game and serves it together with the co-op API.

1. Push this repo to GitHub.
2. In Render, choose **New → Blueprint** and pick the repo. It reads `render.yaml`.
3. Build runs `npm ci --include=dev && npm run build`; start runs `npm run coop`, which listens on Render's `PORT`.

Co-op rooms live in server memory, so they reset when the service restarts or the free instance sleeps. Solo play never needs the server. Co-op covers stages 1–5: both players must reach the exit, then the room moves both of them to the next stage together.
