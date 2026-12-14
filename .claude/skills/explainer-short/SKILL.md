---
name: explainer-short
description: Make a narrated vertical Short (YouTube Shorts, Reels) from an explainer - a hook and script from the explainer's own copy, a storyboard, an AI voice, a draft, a frame check, the final render and its other languages.
---

# Explainer Short

`e2e/tools/video.ts` renders a storyboard into a video: it opens the explainer on the dev server, steps the page clock one frame at a time, moves the camera and the scrubber as each shot says, burns in the captions and mixes the voice. The timing and the framing come from the storyboard alone, not from how fast the machine draws.

```
QA_PORT=<port> node e2e/tools/video.ts <folder>/short.<lang>.json <folder>/short.<lang>.mp4 [--draft]
```

It needs the dev server (`npx vite --port <port>`, the built site has no director hook), `ffmpeg`, a Mac (Chromium draws on the GPU through Metal) and, for the `elevenlabs` voice, `ELEVENLABS_API_KEY`. Storyboards and renders stay outside the repository, in `../planning/video/<slug>/`. Next to the video the tool writes `.srt` subtitles, a `.sheet.png` contact sheet and a `voice/` folder of takes. `--draft` renders half size at 30 fps.

A take is made once per line and voice and then reused. A changed line or voice is spoken again and costs credits, so settle the script before the first render and ask before making voice samples.

## Steps

1. **Angle.** Pick one surprising claim the explainer's copy already makes and agree it with the user in one line. It becomes the first spoken line and the title on the first shot. A Short runs 25 to 45 seconds in six to eight shots.
2. **Read.** From the package take only what the storyboard needs: the preset ids and what each shows (`src/state/presets.ts`), the timeline's phases and their ranges, the store actions, the readout ids, and the chapter copy in `locales/en.json` for the facts.
3. **Script.** Write the English lines first, one per shot. See "Script rules".
4. **Storyboard.** Write `../planning/video/<slug>/short.en.json`, one shot per line. See "Storyboard". Start from `templates/short.json`: replace every `<...>`, repeat the middle shot for each step, and treat the camera numbers as starting points.
5. **Draft.** Render with `--draft` and open the contact sheet once. Check that the subject sits above the chip and is not cut by the frame, that something moves in every shot, that the chip shows what the voice says at that moment, that every caption fits, and that the titles read against the scene.
6. **Final.** Render without `--draft` and give the user the path. You cannot hear the voice: the user judges it, and the pronunciation in other languages.
7. **Languages.** After the user approves the English, copy the storyboard to `short.<lang>.json` and change `language`, the voice, every `say` and every `title`. The page follows the language, so the part labels and the chip are translated already. Each language is its own upload, since the captions are part of the picture.
8. **Upload text.** For each language give a title that carries the hook, a two-line description and the link to the explainer page in that language.

## Script rules

- Every claim and number comes from the explainer's copy, never from memory.
- The first line is the hook and stands alone. The last line pays it off.
- One idea per line, at most about 100 characters, everyday words. Say what the picture shows at that moment.
- No em or en dashes as punctuation. The captions show the line as written.
- In other languages: use the terms of that language's locale file, the form of address of the About page (Ukrainian "ви", German "Sie"), and spell numbers out in words so the voice reads them in the right case.

## Storyboard

Top level:

| Field      | Meaning                                                                                             |
| ---------- | --------------------------------------------------------------------------------------------------- |
| `slug`     | The explainer                                                                                       |
| `format`   | `short` (1080 × 1920, captions, chip) or `landscape` (1920 × 1080, gauge, no captions)              |
| `language` | A site language code; `en` by default                                                               |
| `readout`  | A gauge readout id; the chip then shows the phase name and that value instead of the phase position |
| `voice`    | `{ "provider": "elevenlabs", "voiceId", "model", "languageCode" }` or `{ "provider": "say" }`       |
| `shots`    | The shots in order                                                                                  |

The `say` voice is the Mac's own and free: use it to try a layout, then switch. Voices used so far on `eleven_v3`: George `JBFqnCBsd6RMkjVDRZzb`, Alice `Xb7hH8MSUJpSbSDYk0k2`. Set `languageCode` for every language but English.

A shot:

| Field                | Meaning                                                                                                                        |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `id`                 | Unique name                                                                                                                    |
| `say`                | The spoken line; the shot lasts as long as the line                                                                            |
| `seconds`            | A length for a silent shot, or a longer one for a spoken shot                                                                  |
| `title`              | Text at the top for the whole shot                                                                                             |
| `preset`             | A chapter preset: camera view, highlight, labels, view toggles                                                                 |
| `move`               | Seconds to glide in from the last shot's camera; without it the shot cuts                                                      |
| `phase`, `phaseEase` | `[from, to]`: pauses playback and scrubs the timeline across the shot; `"phaseEase": "inOut"` starts and ends the scrub slowly |
| `speed`              | Plays at this speed instead; use `phase` or `speed`, not both                                                                  |
| `camera`             | `orbit` and `tilt` in degrees, `zoom` (above 1 is closer), `rise`; each a number or `[a, b]`                                   |
| `calls`              | Store actions to run first, `[["setLayout", "inline4"]]`                                                                       |
| `view`, `highlight`  | View toggles and highlighted parts that differ from the preset                                                                 |
| `chapter`            | Landscape only: starts a chapter in the `.chapters.txt` list                                                                   |

`rise` moves the aim up by that share of the camera distance, which moves the subject down in the frame. A preset frames its subject into the upper part of a Short, with the chip under it, the captions under the chip, and the bottom strip clear for the app's own title and buttons. The measurements are in `FORMATS` in `e2e/tools/video/storyboard.ts`.
