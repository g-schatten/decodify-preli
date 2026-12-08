# Decodify — demo walkthrough (approximately 4 minutes)

Record the actual game and terminal, with narration. Do not claim a test passed unless you have run it locally.

**0:00–0:20 — Hook**
“Decodify is a platformer where the world is the puzzle. Instead of adding only more obstacles, we made the environment programmable.” Show the title and six sectors. Press U on Level Select to unlock all stages.

**0:20–1:10 — Rewire**
Launch Level 1. At the first terminal, press E to power the elevator, then E again to power the bridge. Show the active signal line, one-power-output constraint and physical change. Cross the bridge, activate the checkpoint and open the gate.

**1:10–1:45 — Echo and phase**
Use Level 3: stand on the plate, Q to record, wait, Q to deploy, then leave the clone on the plate. Move past the gate. Use Level 4: F to materialize the phase bridge, then change phase to deactivate the laser. Demonstrate the phase feedback and a robot hack with X.

**1:45–2:15 — Core and replay**
Show Level 5 and the three subsystems. Reroute power, avoid the visible attack warning, reach the core. Show result grade, memories and time. On a completed unassisted level, G toggles the saved ghost.

**2:15–3:10 — Architecture and tests**
Show `model.ts`, `ProtocolSystem.ts`, and the six JSON maps. Explain that collision states are driven by bounded device rules. Show the output of `npm run check` only after running it. Briefly show the custom test cases.

**3:10–3:45 — AI and fallback**
With a configured OpenAI-compatible endpoint, complete Level 5 and show the online director decision on the result screen. Enter Level 6. Use J to request a preference, then K to apply a completed plan. Explain that the generated room only changes allowed slots and is validated. Stop the endpoint, request another challenge, and show that the Offline configuration is immediately available and gameplay is uninterrupted. Do not present a local heuristic as an online LLM response.

**3:45–4:00 — Closing**
“Decodify keeps the original engine but adds a new identity: circuit puzzles, cooperative echoes, phase physics, a programmable boss and replayable challenges.”

## Signal Link expansion demo segment (swap into the existing video, keep total 2–5 min)

Show two independent windows on Echo Chamber: create/join the room with O, hold a plate in one window while the other crosses, and rewire a shared bank. Show T for the four skill branches and unlock Overclock; open I for loot and gear. In Signal Lost, show amber enemy windup, red attack, blue EMP stun, and a hacked robot. Highlight the optional Signal Contract, scanner and one archive. Disconnect the co-op server and show solo recovery, then demonstrate the existing AI director offline fallback. Do not claim full authoritative multiplayer or live LLM if not demonstrated.
