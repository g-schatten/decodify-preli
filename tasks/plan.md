# Implementation Plan: Decodify — Corrupted Sector (finish + polish)

## Overview

The repo is the plain Forkship starter (World 1: 1-1, 1-2), plus a `/llm-status` probe in
`vite.config.ts`. `README.md` already describes the finished game: a World 2 "Corrupted Sector"
(levels 2-1 Bitstream, 2-2 Firewall, 2-3 Kernel Panic) with glitch blocks, data shards and a
firewall, checkpoints, a teleporting Glitchling enemy, synthesised audio, game-feel juice, HUD and
result-screen upgrades, a list of engine fixes, and three AI features that fall back to offline
behaviour. **README.md is the spec.** This plan builds what it promises, in the order that gives
the most score per hour. Anything that does not land in time is cut from the README.

Scoring weights drive the order: Gameplay 30, Technical 25 (zero console errors and
`npm run check` must pass), Creativity 25, Polish 20, plus up to +15 for AI.

## Architecture decisions

- **Everything new is a registered entity** (`src/content/index.ts`) placed from level JSON. The
  loader stays generic. This matches the starter's design and the "data-driven" judging line.
- **Pure logic lives in `src/utils/`** (glitch timing, level segments and the seeded generator)
  so Vitest can test it without Phaser. Every non-trivial rule gets one unit test.
- **Run state snapshot for checkpoints.** `GameState` gains `snapshot()`/`restore()`. A death
  restores the last checkpoint snapshot rather than keeping the coins collected since then. This
  fixes score farming and makes checkpoints work in one change.
- **Collected pickups survive a respawn.** `GameScene.create` receives `{ levelId, checkpoint }`.
  Coins and shards collected before the checkpoint are skipped on rebuild, using an id set that
  `GameState` keeps.
- **Audio is code, not files.** `src/systems/Sfx.ts` is one module of WebAudio oscillator and
  noise recipes. Other code calls `sfx.play('jump')`. If the AudioContext fails, it does
  nothing. Mute uses `M` and is saved in `SaveManager`.
- **The AI layer never blocks.** `src/ai/status.ts` polls `/llm-status` (always HTTP 200, so the
  console stays clean). Every AI feature first returns its authored fallback synchronously, then
  upgrades it when a reply arrives. No `await` in `update()`.
- **Generated levels come from segments, not raw tiles.** The model picks from a catalogue of
  hand-built, valid chunks. Code stitches them together and runs `validateLevel`, so geometry is
  always valid.

## Dependency graph

```
T1 engine fixes (GameState / GameScene / LevelManager)
 ├─ T5 checkpoint (needs snapshot + restart-with-data)
 └─ T9 HUD timer / deaths / result best time
T2 glitch theme + circuit tiles
 └─ T3 glitch block ──┐
     T4 shards + firewall ─┼─ T7 levels 2-1, 2-2, 2-3 + World 2 + level select paging
     T6 Glitchling ───┘
T8 Sfx (independent; hooks added to T3–T6 once it exists)
T10 juice (independent of T8)
T11 title + level select polish (needs T7 worlds)
T12 AI status probe + indicator
 ├─ T13 NPC dialogue        (needs T5/T9 run stats: deaths, cause)
 ├─ T14 adaptive hints      (needs death-cause tracking from T9)
 └─ T15a segment catalogue + seeded generator ── T15b AI designer + `G` key
T16 README reconcile + e2e + final check (last)
```

## Task list

### Phase 1: Foundation (engine correctness + new look)
- [x] T1: Engine fixes so the existing game is fair and correct
- [x] T2: Glitch theme with circuit-board tileset

### Checkpoint A
- [ ] `npm run check` passes; 1-1 and 1-2 still play start to finish; console clean

### Phase 2: World 2 core mechanics (highest gameplay and creativity value)
- [x] T3: Glitch block entity
- [x] T4: Data shards + firewall
- [x] T5: Checkpoint beacon
- [x] T6: Glitchling enemy
- [x] T7: World 2 levels (2-1, 2-2, 2-3) + level select paging

### Checkpoint B (stop and review here)
- [ ] All five levels complete without dying on purpose; `npm run validate` clean
- [ ] First-time player understands glitch blocks in 2-1 without reading anything
- [ ] Decide: is there time for Phase 4 (AI)? If not, skip to T16

### Phase 3: Polish
- [ ] T8: Synthesised audio + mute
- [ ] T9: HUD timer, deaths, best times on result screen and level select
- [ ] T10: Game-feel juice
- [ ] T11: Title screen glitch logo + pause menu wording

### Checkpoint C
- [ ] Full playthrough with sound; no console errors; `npm run check` passes

### Phase 4: AI bonus (each feature works on its own; stop after any one)
- [ ] T12: AI status probe + indicator
- [ ] T13: Live NPC dialogue
- [ ] T14: Adaptive death hints
- [ ] T15a: Segment catalogue + seeded offline sector generator
- [ ] T15b: AI sector designer + `G` on Level Select

### Checkpoint D
- [ ] Gateway off: game boots, all levels finish, `G` still makes a level, console clean
- [ ] Gateway on: each AI feature visibly upgrades (◆ marker)

### Phase 5: Ship
- [ ] T16: README matches the build, e2e smoke, final `npm run check`, demo video script

## Risks and mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| 5-hour clock; README promises more than fits | High | Phases ordered by score per hour. Checkpoint B decides on AI. T16 removes any README claim that did not ship. |
| Glitch block comes back solid inside the player and traps them | High | Before turning solid, check overlap with the player body; delay until clear. Unit-test the timing maths. |
| Checkpoint respawn duplicates or loses pickups | Med | Keep collected ids in `GameState`; skip spawning them on restart. Test snapshot/restore. |
| Glitchling teleports into a wall or over a pit | Med | Teleport only to tiles where `isSolidAt(below)` is true and the target is empty, otherwise shorten the jump. |
| AudioContext blocked before the first user gesture | Low | Create it lazily on the first key press; if that throws, `sfx` does nothing. |
| AI gateway slow or offline gives 502s in the console | Med | Probe through `/llm-status` only. After any failure, skip AI calls until the next 20 s probe. |
| Model returns bad JSON or an impossible level | Med | Check against a schema, retry once, then `validateLevel`; on any failure use the seeded generator. |
| Static build has no `/llm` proxy | Low | The probe returns offline and the game uses the authored content. The README says so. |

## Open questions

1. How much hackathon time is left? This decides whether Phase 4 runs and how much of it.
2. Is a teammate already building any of this (the README reads as if done)? If so, which tasks
   should we skip to avoid conflicts?
3. Is a FreeLLMAPI gateway or provider key available to test the AI features online?
