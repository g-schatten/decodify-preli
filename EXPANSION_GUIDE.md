# Decodify — Signal Link expansion

The previous six-stage Signal Campaign remains the foundation. This expansion adds a cooperative room server, persistent role-based progression, RPG inventory, tactical opponents and optional challenge contracts. No new npm dependencies are required.

## Start solo or co-op

Node 22.12+ is required. Install with `npm ci` (or `npm.cmd ci` on Windows).

### Solo development

```sh
npm run dev
```

No co-op server, music files, or AI endpoint is required. Play normally.

### Two-player development (same computer)

Terminal 1:

```sh
npm run coop
```

Terminal 2:

```sh
npm run dev
```

Open two independent browser windows (use a private window for one if you want independent RPG saves). On both windows, press Enter, U at level select, and choose the same campaign stage (1–5). Press O to open Online co-op. Player A creates a room and shares the eight-character code; Player B joins it. Resume both games. Player A is cyan/normal on their own screen, and their partner is gold. Press Y to ping. In Echo Chamber, have one person stand on the plate (or leave their echo) while the other crosses the gate. Both players can reroute banks, phase shift, hack and disable shared enemies. Level clear is individual and both can move onward after clearing; a room is scoped to one stage and must be recreated after advancement. Bonus Stage 6 stays single-player because its seeded layout can differ between clients.

### LAN or public internet deployment

Build once and run the included HTTP server (serves the built static app and same-origin co-op API):

```sh
npm run build
npm run coop
```

Default address is `http://localhost:8787`. For LAN play, use the host PC's LAN IPv4 address (on Windows, run `ipconfig`) and port 8787 from both devices; permit the port through your firewall for the local network. For remote players on different networks, deploy this repository to a Node-capable host (build command `npm ci && npm run build`, start command `npm run coop`), use the host-provided `PORT`, and have both players visit its same HTTPS URL. The server binds `0.0.0.0`. Use one process, not multiple replicas: rooms live in memory. A static-only host does not run the backend. No public server has been deployed as part of this delivery. Dev Vite proxies `/coop` to port 8787; set `COOP_SERVER_URL` in `.env.local` if using a different local backend.

The optional existing LLM feature uses its own configured gateway. The standalone co-op server does not proxy `/llm`; for production AI, configure an appropriate separate HTTPS gateway or reverse proxy. Never publish private API keys in browser environment variables.

## Networking scope and reliability

- Two players per stage-specific private room, random room code and per-player session tokens.
- 10 Hz HTTP snapshots, one request in flight per client, peer interpolation, shared bank cycling and phase, remote echo coordinates and pings, shared enemy defeat/hack/EMP flags.
- The server serializes bank operations, validates level/terminal/enemy indices and position bounds, applies operation sequence acknowledgements to prevent duplicate execution, and limits room capacity. It is not an authoritative physics engine or cheat-proof service; each browser simulates movement, enemy movement, checkpoints, lives, coins and individual progress. Remote presence and echo plates use networked positions. Lifts are simulated locally, so their positions are not synchronized. No PvP, matchmaking, persistent accounts, or automatic party transition between stages.
- Rooms expire if abandoned (approximately 25 seconds); disconnected peers are hidden sooner. On two consecutive request failures, each client continues solo with its last applied circuit/phase/enemy state and its own echo. A pending operation that was never acknowledged may need to be repeated. Solo play is default.
- Casual prototype: use HTTPS on public deployment, a single process, and proper rate limiting/authentication if expanding into a production service.

## Skill tree (T)

12 skills, four branches, two initial skill points; one point per 100 earned XP. First-time stage clears, memories, robot salvage, contracts and Easter eggs grant persistent XP/salvage. Prerequisite nodes must be unlocked before later nodes; every branch is optional and required routes remain based on the starter movement abilities.

| Branch | Tier 1 (1 SP) | Tier 2 (1 SP) | Tier 3 (2 SP) |
|---|---|---|---|
| Runner | Overclock: +12% run speed | Edge Walker: +90ms grace and jump buffer | Pulse Dash: Shift, 2.5s cooldown |
| Engineer | Long Signal: longer terminal/hack range | Root Access: 14s robot hack | Blackout: C, 4s nearby stun, 12s cooldown |
| Chronomancer | Deep Memory: 10s echo | Phase Armor: one second protection after shift | Recall: L, checkpoint teleport, 30s cooldown |
| Guardian | Failsafe: one hit shield per stage | Salvager: bonus robot loot | Recovery Loop: heal at first checkpoint reached while injured |

## Inventory & shop (I)

Collect salvage from first-time clears, memories, bots and contracts. The inventory supports stackable consumables and a single equipped gear module. One repair kit is provided initially. Equipment is not lost when restarting a stage, but consumed items remain consumed.

| Item | Effect | Salvage price |
|---|---|---:|
| Repair Kit | Restore one life, up to three | 3 |
| Shield Cell | Block one non-fall hit | 3 |
| EMP Charge | Stun nearby robots | 4 |
| Flux Boots | +8% jump velocity | 6 |
| Signal Lens | +50px terminal/hack range | 6 |
| Aegis Module | One additional non-fall shield | 6 |

The menus pause local gameplay and keep co-op networking running. RPG data is stored in browser localStorage separately from campaign saves (`decodify.expansion.v1`). To reset only RPG progress for testing, remove that storage key and reload. Separate browser profiles have separate RPG saves.

## Tactical opponent AI

Each robot has a bounded deterministic finite-state controller: patrol → track → windup → strike → recover. Gold windup warns of an attack, red indicates the active strike, and blue means stunned. No damage during windup or recovery from ordinary contact. Enemies detect the player's position and vertical proximity, anticipate movement when selecting charge direction, check nearby floor/walls and active gates, and respect bounded territory. The Sentinel is balanced; Guardian is slow and shielded; Mimic follows delayed player movement; Stalker is faster and phase-dependent; Drone hovers and can traverse gaps. The controller reduces speed and increases telegraph time after three local deaths. A hacked robot can disable other nearby robots. The Core's optional adaptive mode (`B`) chooses a lane at the beginning of each cycle from the player's position and telegraphs it before firing. This is local game AI, not a claim of per-frame LLM intelligence. The separate director still supports an optional online LLM and deterministic offline fallback.

## New innovations

- **Signal contracts:** the existing director's player profile chooses one optional side objective: Archive Hunter (memory), Silent Operator (no hints), Clean Signal (no deaths) or Rapid Relay (60s). Finishing an eligible contract for the first time grants 60 XP and 3 salvage. Assist runs do not qualify.
- **Resonance cache:** find a memory while an echo or a remote partner (or their echo) holds a plate. A one-time reward unlocks a shield cell and an archive entry. It has a solo-compatible solution.
- **Signal scan:** `;` reveals nearby memories and terminals for 3 seconds, with an 8-second cooldown.
- **Hidden archives:** recovered memory fragments, a resonance cache and a classic controller-sequence Easter egg unlock persistent lore and rewards. A secret memory in The Awakening gives a hint. View discoveries in inventory. They never block the main campaign.
- **Build synergy:** choose mobility, engineering, temporal manipulation or survivability; gear and consumables provide combinations with the existing rewiring/phase/echo systems. This adds meaningful replay depth without requiring a second RPG combat engine.

## Music (replace with your own selection)

Copy your chosen licensed track into `public/audio/bgm.mp3`. Optionally add `public/audio/boss.mp3`. Neither is bundled. The synth motif is the fallback. `V` toggles game audio; adjust volume and filenames in `src/expansion/music.ts`. Credit the artist and license in README. Rebuild for deployment.

## Verification

```sh
npm run test:coop
npm run test:expansion
npm run check
npm run test:e2e
```

The co-op server tests use real loopback HTTP with independent clients. Expansion tests exercise progression, item economy, enemy states, contracts and the actual co-op client. Browser tests include two independent browser contexts, pressure gate cooperation, remote rewiring and menu persistence. See `verification/expansion-results.txt` for the actual checks run here. Full Phaser dependency installation, full check, browser test execution and end-to-end human playthrough remain required before submission.
