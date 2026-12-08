# Put your audio here

The base game is **silent on purpose**. Sound is
[challenge 11](../docs/CHALLENGES.md#challenge-11--give-it-a-voice), an opt-in.

Suggested files:

| Key     | File        | When                |
| ------- | ----------- | ------------------- |
| `jump`  | `jump.wav`  | player jumps        |
| `coin`  | `coin.wav`  | coin collected      |
| `stomp` | `stomp.wav` | enemy stomped       |
| `music` | `music.ogg` | looping level theme |

Load them in `src/scenes/BootScene.ts` → `PreloadScene.preload()`:

```ts
this.load.audio('jump', 'audio/jump.wav');
this.load.audio('music', 'audio/music.ogg');
```

Keep files small, and guard playback so deleting this folder never breaks the
game:

```ts
if (scene.sound.get(key)) scene.sound.play(key, { volume: 0.6 });
```

Only use audio you can license. Record the source and license in
`docs/ASSETS.md` or a `CREDITS.md`.

## Signal Link expansion background music

Put your preferred music file here with exactly this name:

- `public/audio/bgm.mp3` — looping background track for normal stages.
- `public/audio/boss.mp3` — optional separate track for The Core; falls back to `bgm.mp3`.

The tracks are not bundled. If neither file is present, the built-in synth motif remains active. Music starts after gameplay keyboard/pointer interaction (browser autoplay restrictions), loops, and uses 26% volume. Press `V` to toggle all gameplay audio. Use music you own or have permission to use and add the artist/license to the main README. If using a different format, update `src/expansion/music.ts` (filenames and paths). Rebuild after replacing files for a deployed copy.
