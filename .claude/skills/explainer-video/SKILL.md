---
name: explainer-video
description: Make a narrated video from an explainer, a vertical Short (YouTube Shorts, Reels) or a landscape video with chapters - a hook and script from the explainer's own copy, a storyboard, an AI voice, a draft, a frame check, the final render and its other languages.
---

# Explainer video

`e2e/tools/video.ts` renders a storyboard into a video: it opens the explainer on the dev server, steps the page clock one frame at a time, moves the camera and the scrubber as each shot says and mixes the voice. The timing and the framing come from the storyboard alone, not from how fast the machine draws.

```
QA_PORT=<port> node e2e/tools/video.ts <folder>/<format>.<lang>.json <folder>/<format>.<lang>.mp4 [--draft]
```

It needs the dev server (`npx vite --port <port>`, the built site has no director hook), `ffmpeg`, a Mac (Chromium draws on the GPU through Metal) and, for the `elevenlabs` voice, `ELEVENLABS_API_KEY`. Storyboards and renders stay outside the repository, in `../planning/video/<slug>/`. Next to the video the tool writes `.srt` subtitles, a `.sheet.png` contact sheet and a `voice/` folder of takes. `--draft` renders half size at 30 fps.

It makes two formats. Agree which one with the user first.

| Format      | Frame       | What it shows                                                                     | Length                               |
| ----------- | ----------- | --------------------------------------------------------------------------------- | ------------------------------------ |
| `short`     | 1080 × 1920 | The scene, a status chip, captions burned in word by word                         | 25 to 45 seconds, six to eight shots |
| `landscape` | 1920 × 1080 | The scene with the gauge, no captions; a `.chapters.txt` list for the description | As long as the chapters it covers    |

A take is made once per line and voice and then reused. A changed line or voice is spoken again and costs credits, so settle the script before the first render and ask before making voice samples.

## Steps

1. **Angle.** Pick one surprising claim the explainer's copy already makes and agree it with the user in one line. It becomes the first spoken line and the title on the first shot. A Short stays on that one claim. A landscape video opens with it and then walks the explainer's chapters in order.
2. **Read.** From the package take only what the storyboard needs: the preset ids and what each shows (`src/state/presets.ts`), the timeline's phases and their ranges, the store actions, the readout ids, and the chapter copy in `locales/en.json` for the facts.
3. **Script.** Write the English lines first, one per shot. See "Script rules".
4. **Storyboard.** Write `../planning/video/<slug>/<format>.en.json`, one shot per line. See "Storyboard". Start from `templates/storyboard.json`: replace every `<...>`, repeat the middle shot for each step, and treat the camera numbers as starting points. It is set up as a Short. For a landscape video change `format` and put a `chapter` on the first shot of each chapter.
5. **Draft.** Render with `--draft` and open the contact sheet once. Check that the subject is not cut by the frame, that something moves in every shot and that the titles read against the scene. In a Short, check also that the subject sits above the chip, that the chip shows what the voice says at that moment and that every caption fits. In a landscape video, check that the gauge does not cover the subject.
6. **Final.** Render without `--draft` and give the user the path. You cannot hear the voice: the user judges it, and the pronunciation in other languages.
7. **Languages.** After the user approves the English, copy the storyboard to `<format>.<lang>.json` and change `language`, the voice, every `say` and every `title`. The page follows the language, so the part labels and the chip are translated already. Each language is its own upload, since the voice, the labels and a Short's captions are part of the video.
8. **Upload text.** For each language give a title that carries the hook, a two-line description and the link to the explainer page in that language. For a landscape video add the chapter list to the description and upload the `.srt` as subtitles.

## Script rules

- Every claim and number comes from the explainer's copy, never from memory.
- The first line is the hook and stands alone. The last line pays it off.
- One idea per line, at most about 100 characters, everyday words. Say what the picture shows at that moment.
- No em or en dashes as punctuation. The captions and the subtitles show the line as written.
- In other languages: use the terms of that language's locale file, the form of address of the About page (Ukrainian "ви", German "Sie"), and spell numbers out in words so the voice reads them in the right case.

## Storyboard

Top level:

| Field      | Meaning                                                                                       |
| ---------- | --------------------------------------------------------------------------------------------- |
| `slug`     | The explainer                                                                                 |
| `format`   | `short` or `landscape`; `landscape` by default                                                |
| `language` | A site language code; `en` by default                                                         |
| `readout`  | Short only: a gauge readout id; the chip then shows the phase name and that value             |
| `voice`    | `{ "provider": "elevenlabs", "voiceId", "model", "languageCode" }` or `{ "provider": "say" }` |
| `shots`    | The shots in order                                                                            |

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

Every shot starts from its preset's own view, so a `view` lasts for that shot only. A `highlight` stays until the preset changes: the next shot on the same preset needs its own. What `calls` change stays for the rest of the video. A shot that plays carries on from where the shot before left the timeline, and the first one starts at zero.

`rise` moves the aim up by that share of the camera distance, which moves the subject down in the frame. In a Short a preset frames its subject into the upper part, with the chip under it, the captions under the chip, and the bottom strip clear for the app's own title and buttons. In a landscape video the page looks as it does on a desktop screen. The measurements are in `FORMATS` in `e2e/tools/video/storyboard.ts`.
