# Todo: Decodify — Corrupted Sector

Verification commands: `npm test` (unit), `npm run validate` (levels), `npm run check` (everything),
`npm run dev` and play (manual). See `tasks/plan.md` for the design decisions and dependency graph.

---

## Phase 1: Foundation

### T1: Engine fixes so the existing game is fair and correct

**Description:** Fix the starter bugs the README lists that touch core run state. `R`, pause and
the goal are ignored while dying or during the game-over delay. Restarting no longer keeps
coins and score collected in the failed attempt. The level best saves only this level's score.
The goal used is the first one in the JSON. The player cannot leave the map sideways. The HUD
hides under the pause overlay, and a jump pressed while paused does not fire on resume. The
game auto-pauses on window blur. Entity factories are wrapped so a bad JSON object logs a
warning instead of crashing.

**Acceptance criteria:**
- [ ] Pressing `R` or `Esc` during the death animation does nothing; 0 lives always reaches game over
- [ ] Die after collecting 3 coins: coins and score in the HUD return to their values at level start
- [ ] Walking into either map edge stops the player; blur pauses the game

**Verification:**
- [ ] `npm test` passes (add a `GameState` snapshot/restore test)
- [ ] `npm run check` passes
- [ ] Manual: try each item above in 1-1

**Dependencies:** None
**Files:** `src/scenes/GameScene.ts`, `src/systems/GameState.ts`, `src/systems/LevelManager.ts`, `src/core/Registry.ts`, `src/scenes/PauseScene.ts`
**Scope:** M

### T2: Glitch theme with circuit-board tileset

**Description:** Add the `glitch` theme (dark navy, cyan and magenta accent) and an optional
`Theme.tiles` key so `LevelManager` draws circuit tiles instead of grass and dirt for that theme.
All textures are procedural in `textures.ts`.

**Acceptance criteria:**
- [ ] A level with `"theme": "glitch"` shows circuit tiles and a glitch sky
- [ ] World 1 looks exactly as before

**Verification:**
- [ ] `npm run typecheck`
- [ ] Manual: temporarily set 1-1 to `glitch`, look, then revert

**Dependencies:** None
**Files:** `src/types.ts`, `src/config/theme.ts`, `src/core/textures.ts`, `src/systems/LevelManager.ts`
**Scope:** S

### Checkpoint A
- [ ] `npm run check` passes
- [ ] 1-1 and 1-2 play start to finish with a clean console
- [ ] Commit

---

## Phase 2: World 2 core mechanics

### T3: Glitch block entity

**Description:** `glitch.block` is a solid block that phases on a timer (`period`, `offset`,
`onFraction`, `warnMs`). It jitters and flickers during the warning window and never turns
solid while overlapping the player. The timing maths is a pure function in `src/utils/glitch.ts`.
Add a scratch level section in a draft 2-1 to try it.

**Acceptance criteria:**
- [ ] Block is solid in its on-phase, passable in its off-phase, and the warning is visible before it vanishes
- [ ] Standing where the block would reappear delays it until the player leaves
- [ ] Blocks with different `offset` values make a readable sequence

**Verification:**
- [ ] `npm test` (new `tests/unit/glitch.test.ts`: phase at t, warn window, wraparound)
- [ ] Manual: stand on a block until it vanishes; stand inside the gap until it returns

**Dependencies:** T2 (visuals)
**Files:** `src/utils/glitch.ts`, `src/entities/GlitchBlock.ts`, `src/content/index.ts`, `src/scenes/GameScene.ts` (group + collider), `tests/unit/glitch.test.ts`
**Scope:** M

### T4: Data shards + firewall

**Description:** A `shard` pickup and a `firewall` wall that blocks the exit until every shard in
the level is collected. The HUD shows `◆ n/N`. When the last shard is collected, the firewall
dissolves with a shake and a flash.

**Acceptance criteria:**
- [ ] With shards remaining, the firewall blocks the player; HUD count updates on each pickup
- [ ] The last shard removes the firewall with feedback; the goal is then reachable
- [ ] A level with no shards shows no counter and no firewall

**Verification:**
- [ ] `npm run validate` (validator warns when a firewall exists but there are 0 shards)
- [ ] Manual: draft 2-1, collect shards in any order

**Dependencies:** T2
**Files:** `src/entities/Shard.ts`, `src/entities/Firewall.ts`, `src/content/index.ts`, `src/scenes/GameScene.ts`, `src/scenes/HudScene.ts`, `src/types.ts`
**Scope:** M

### T5: Checkpoint beacon

**Description:** Touching a `checkpoint` lights it and records a run snapshot: spawn point, coins,
shards, score and collected pickup ids. A death restarts the level at the beacon with that
snapshot, and pickups collected before it stay gone. `R` restarts from the checkpoint; the
pause-menu `R` is a full restart.

**Acceptance criteria:**
- [ ] After a beacon and a death, the player respawns at the beacon with the counts they had when touching it
- [ ] Coins collected before the beacon do not reappear; coins after it do
- [ ] Pause → `R` resets to level start and clears the checkpoint

**Verification:**
- [ ] `npm test` (snapshot/restore and collected-id test in `GameState`)
- [ ] Manual: beacon, coin, die, check the counts

**Dependencies:** T1
**Files:** `src/entities/Checkpoint.ts`, `src/systems/GameState.ts`, `src/scenes/GameScene.ts`, `src/systems/LevelManager.ts`, `src/content/index.ts`
**Scope:** M

### T6: Glitchling enemy

**Description:** `enemy.glitch` extends `Enemy`. It patrols, then flickers and teleports up to
`blink` tiles ahead, landing only on solid floor with empty space above it. It leaves a fading
afterimage and can be stomped.

**Acceptance criteria:**
- [ ] Never ends inside a wall or above a pit
- [ ] The flicker warning plays at least about 400 ms before each blink
- [ ] Stomp kills it; side contact hurts

**Verification:**
- [ ] Manual: watch 5+ blinks near a ledge and a wall
- [ ] `npm run check`

**Dependencies:** T2
**Files:** `src/entities/enemies/Glitchling.ts`, `src/content/index.ts`, `src/core/textures.ts`
**Scope:** S

### T7: World 2 levels + level select paging

**Description:** Author 2-1 Bitstream (glitch blocks first over a shallow dip, then over pits;
first shards, firewall and Glitchling; Patch NPC), 2-2 Firewall (vertical climb, 3 shards, a
secret six-block chain to a hidden shard) and 2-3 Kernel Panic (92 tiles wide, paired swap
bridges, spring to a high bridge, a moving platform over spikes, a final bridge that collapses
from one end to the other, 2 checkpoints, Debugger NPC). Add World 2 to `worlds.ts`. Level
Select pages worlds (Up/Down), stops stacking cards on re-entry, shows `U` unlock visibly, and
explains what a locked level needs. Add a checkpoint to 1-1, and beacons and flickering-block
foreshadowing in 1-1 and 1-2.

**Acceptance criteria:**
- [ ] All 5 levels pass `npm run validate` and can be completed
- [ ] Level Select shows both worlds by paging; re-entering does not duplicate cards
- [ ] Each new mechanic is introduced safely before it can kill the player

**Verification:**
- [ ] `npm run validate`, `npm run check`
- [ ] Manual: full playthrough 1-1 → 2-3 by someone who did not build the levels

**Dependencies:** T3, T4, T5, T6
**Files:** `src/levels/world2/2-1.json`, `2-2.json`, `2-3.json`, `src/levels/worlds.ts`, `src/scenes/LevelSelectScene.ts`, `src/levels/world1/1-1.json`, `1-2.json`
**Scope:** L (mostly data; split per level if it runs long)

### Checkpoint B: review before continuing
- [ ] All five levels finishable; validator clean; console clean
- [ ] Commit and push
- [ ] **Decide with the team:** time left for Phase 4? If under about 1.5 h, do Phase 3 then T16 and cut AI from the README

---

## Phase 3: Polish

### T8: Synthesised audio + mute

**Description:** `src/systems/Sfx.ts` uses a lazily created AudioContext and has recipes for
jump, land, coin, shard, stomp, hurt, death, spring, checkpoint, firewall open, glitch warn,
blink, level clear, game over, menu move/select and NPC chatter. `M` toggles mute anywhere and the
setting is saved. Hook calls into the existing interaction points.

**Acceptance criteria:**
- [ ] Every event above makes a sound; nothing plays before the first user input
- [ ] `M` mutes, shows `MUTED` in the HUD, and survives a reload
- [ ] If AudioContext is unavailable, the game plays silently with no errors

**Verification:**
- [ ] Manual: play 2-1 with sound; reload while muted
- [ ] `npm run check`

**Dependencies:** T3–T6 (for hook points)
**Files:** `src/systems/Sfx.ts`, `src/systems/SaveManager.ts`, `src/scenes/GameScene.ts`, `src/scenes/HudScene.ts`, `src/main.ts`
**Scope:** M

### T9: HUD timer, deaths, best times

**Description:** The HUD shows a level timer that keeps counting across deaths, a death counter
and the shard count. The result screen shows time, coins, shards, score and deaths, plus "NEW
BEST TIME!". Best time is saved per level and shown on Level Select. The game-over screen's
Enter key does what the highlighted button says. `GameState` records the last death cause
(pit, spike, enemy, glitch) and the position, for T13 and T14.

**Acceptance criteria:**
- [ ] Timer does not reset on death; does reset on full restart
- [ ] Beating a time saves it and shows on Level Select
- [ ] Game-over Enter does what the highlighted button says

**Verification:**
- [ ] `npm test` (`saveManager` best-time test)
- [ ] Manual: two runs of 1-1, the faster one is saved

**Dependencies:** T1, T5
**Files:** `src/systems/GameState.ts`, `src/systems/SaveManager.ts`, `src/scenes/HudScene.ts`, `src/scenes/ResultScene.ts`, `src/scenes/LevelSelectScene.ts`
**Scope:** M

### T10: Game-feel juice

**Description:** A hit-stop of about 60 ms on stomp and shard pickup, landing dust, a red and
cyan split-image flash on hurt, a death burst and a camera that looks ahead in the running
direction. Also fix: springs give the full launch (not capped by max fall speed or cut by
releasing jump), stomp detection when walking off a ledge onto an enemy, moving-platform descent
jitter, and walkers jittering on one-way platforms and stacking.

**Acceptance criteria:**
- [ ] Each effect is visible and none hides the player for more than a frame or two
- [ ] Spring launches to the same height whether jump is held or not
- [ ] Riding a platform downward is smooth

**Verification:**
- [ ] Manual: 1-2 springs and lift; 2-1 stomps
- [ ] `npm run check`

**Dependencies:** None (best after T8 so sound and visuals land together)
**Files:** `src/scenes/GameScene.ts`, `src/entities/Player.ts`, `src/entities/enemies/Walker.ts`, `src/config/physics.ts`
**Scope:** M

### T11: Title screen + toasts + NPC pacing

**Description:** Title in the glitch theme with a red/cyan glitching DECODIFY logo (the name stays
**Decodify**). The level hint shows only on the first attempt and not after deaths. A new
toast replaces the old one cleanly. NPC lines advance slowly enough to read.

**Acceptance criteria:**
- [ ] Title reads "DECODIFY" with a visible glitch effect
- [ ] Hint not replayed after a death; toasts never cut each other short
- [ ] NPC line stays at least 2.5 s

**Verification:**
- [ ] `npm run check` (identity check must stay green)
- [ ] Manual: title, die twice in 1-1, talk to Patch

**Dependencies:** T2
**Files:** `src/scenes/BootScene.ts`, `src/scenes/HudScene.ts`, `src/entities/Npc.ts`
**Scope:** S

### Checkpoint C
- [ ] Full playthrough with sound, clean console, `npm run check` passes
- [ ] Commit and push. **The game can be submitted from this point.**

---

## Phase 4: AI bonus

### T12: AI status probe + indicator

**Description:** `src/ai/status.ts` fetches `/llm-status?base=…` on boot and every 20 s and
exposes `aiOnline()`. Any failed AI call marks it offline until the next probe. Title and HUD
show `● AI live` / `○ AI offline`. Lower the gameplay call timeout to 8–12 s (gameplay calls
only).

**Acceptance criteria:**
- [ ] Gateway off: indicator shows offline, zero console errors or 502s
- [ ] Starting the gateway mid-game flips the indicator within about 20 s

**Verification:**
- [ ] Manual: DevTools console and network tab with the gateway off, then on
- [ ] `npm run check` (secret scan green)

**Dependencies:** None
**Files:** `src/ai/status.ts`, `src/ai/client.ts`, `src/scenes/BootScene.ts`, `src/scenes/HudScene.ts`
**Scope:** S

### T13: Live NPC dialogue

**Description:** `src/ai/dialogue.ts`: NPCs with `"ai": "patch" | "debugger"` show their
authored lines (plus a line chosen from the last death cause) at once. If AI is online, a
request goes out with run context (deaths on this level, last cause, shards, time); when the
reply arrives and passes a length check, the lines are replaced through `Npc.setLines`. The
replies are cached per level and death count, and the name gets a cyan `◆`.

**Acceptance criteria:**
- [ ] Offline: authored and situational lines, no waiting
- [ ] Online: lines mention the run's real stats; `◆` shown
- [ ] A reply that is too long or empty is ignored

**Verification:**
- [ ] Manual: both modes
- [ ] `npm test` (unit-test the reply sanitiser)

**Dependencies:** T12, T9
**Files:** `src/ai/dialogue.ts`, `src/content/index.ts`, `src/entities/Npc.ts`, level JSONs
**Scope:** M

### T14: Adaptive death hints

**Description:** `src/ai/hints.ts`: after 2 deaths near the same spot, show the authored tip for
that level and cause at once. If AI is online, send an ASCII slice of the map around the death
(enemies, glitch blocks and shards marked) and replace the tip with the reply, prefixed
`◆ Debugger:`.

**Acceptance criteria:**
- [ ] Two deaths in the same pit show a tip; a third does not spam
- [ ] Offline tip matches the cause of death
- [ ] Online tip refers to that spot

**Verification:**
- [ ] `npm test` (map-slice function)
- [ ] Manual: die twice in 2-1's first pit, both modes

**Dependencies:** T12, T9
**Files:** `src/ai/hints.ts`, `src/scenes/GameScene.ts`, `tests/unit/hints.test.ts`
**Scope:** S

### T15a: Segment catalogue + seeded offline generator

**Description:** `src/utils/segments.ts` holds 12 hand-built, equal-height chunks: flat, gap,
glitch bridge, spring, enemy run, shard alcove, and so on. `src/utils/sectorGen.ts` joins
start + N segments + firewall and goal into a `LevelDef`, with a difficulty ramp chosen by a
seeded RNG.

**Acceptance criteria:**
- [ ] The same seed always builds the same level
- [ ] 200 seeds all pass `validateLevel`

**Verification:**
- [ ] `npm test` (`tests/unit/sectorGen.test.ts`, 200 seeds)

**Dependencies:** T3, T4, T6 (entity types used in segments)
**Files:** `src/utils/segments.ts`, `src/utils/sectorGen.ts`, `tests/unit/sectorGen.test.ts`
**Scope:** M

### T15b: AI sector designer + `G` key

**Description:** `src/ai/levelGen.ts`: `G` on Level Select starts the seeded level at once while,
if AI is online, the model returns JSON (`name`, `hint`, `intro` lines, `segments[]` taken from
the catalogue ids). Check it against a schema, retry once, then stitch and `validateLevel`. On
any failure keep the seeded level. Register it with `registerLevel` and play it.

**Acceptance criteria:**
- [ ] Offline: `G` gives a playable, finishable level within 1 s
- [ ] Online: the level has an AI name and intro; bad JSON falls back silently
- [ ] Playing a generated level never changes saved progress of real levels

**Verification:**
- [ ] `npm test` (schema checker rejects unknown segment ids and bad types)
- [ ] Manual: `G` five times in each mode

**Dependencies:** T15a, T12
**Files:** `src/ai/levelGen.ts`, `src/scenes/LevelSelectScene.ts`
**Scope:** M

### Checkpoint D
- [ ] Gateway off: boots, all levels finish, `G` works, console clean
- [ ] Gateway on: dialogue, hints and level generation each show `◆`
- [ ] Commit and push

---

## Phase 5: Ship

### T16: README matches the build + final checks

**Description:** Remove or rewrite every README claim that did not ship. Update the e2e smoke
test for World 2. Run `npm run check` and `npm run test:e2e`. Write a demo video outline of 2–5
minutes: hook, World 2 mechanics, juice and audio, AI on and off side by side, engine fixes.

**Acceptance criteria:**
- [ ] Every README feature can be seen in the game
- [ ] `npm run check` and `npm run test:e2e` pass
- [ ] Title, tab, README heading and `package.json` all still say Decodify

**Verification:**
- [ ] Commands above; read the README with the game open

**Dependencies:** All shipped tasks
**Files:** `README.md`, `tests/e2e/smoke.spec.ts`, `tasks/video.md`
**Scope:** S
