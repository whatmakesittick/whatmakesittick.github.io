---
name: explainer-video
description: Make a narrated video from an explainer, a vertical Short (YouTube Shorts, Reels) or a landscape video with chapters - a hook and script from the explainer's own copy, a storyboard, an AI voice, a draft, a frame check, the final render, one music track and its other languages.
---

# Explainer video

`e2e/tools/video.ts` renders a storyboard into a video: it opens the explainer on the dev server, steps the page clock one frame at a time, moves the camera and the scrubber as each shot says and mixes the voice. The timing and the framing come from the storyboard alone, not from how fast the machine draws.

```
QA_PORT=<port> node e2e/tools/video.ts <folder>/<format>.<lang>.json <folder>/<format>.<lang>.mp4 [--draft]
```

It needs the dev server (`npx vite --port <port>`, the built site has no director hook), `ffmpeg` 5.1 or newer, Playwright's Chromium and a voice, see "Voice". If Playwright does not find its browser, set `QA_BROWSER` to the path of a Chromium that is installed, or run `npx playwright install chromium`. Storyboards and renders stay outside the repository, in `../planning/<slug>/video/`. Next to the video the tool writes `.srt` subtitles, a `.sheet.png` contact sheet and a `voice/` folder of takes. `--draft` renders half size at 30 fps.

A Mac draws on its GPU, any other machine in software, at the page's full quality too. A frame then takes 0.1 to 0.4 s and a final Short 10 to 20 minutes, so run it in the background and read the progress lines.

It makes two formats. Agree which one with the user first.

| Format      | Frame       | What it shows                                                                     | Length                                 |
| ----------- | ----------- | --------------------------------------------------------------------------------- | -------------------------------------- |
| `short`     | 1080 × 1920 | The scene, a status chip, captions burned in word by word                         | 45 to 58 seconds, nine to twelve shots |
| `landscape` | 1920 × 1080 | The scene with the gauge, no captions; a `.chapters.txt` list for the description | As long as the chapters it covers      |

A take is made once per line and voice and then reused. A changed line or voice is spoken again and costs credits, so settle the script before the first render and ask before making voice samples.

## Steps

1. **Angle.** Pick one surprising claim the explainer's copy already makes and agree it with the user in one line. It becomes the first spoken line and the title on the first shot. Choose the opening with it, see "Hook". A Short stays on that one claim. A landscape video opens with it and then walks the explainer's chapters in order.
2. **Read.** From the package take only what the storyboard needs: the preset ids and what each shows (`src/state/presets.ts`), the timeline's phases, their ranges and the moments of its key events, the store actions, the readout ids, and the chapter copy in `locales/en.json` for the facts.
3. **Script.** Write the English lines first, one per shot. See "Script rules".
4. **Views.** Try the views before you write the storyboard. Render a test storyboard with `--draft`: one silent shot of `"seconds": 0.6` per view, with a title that names it and `"phase": [p - 1, p]` for the moment `p` it shows. Tile it, one frame per shot: `ffmpeg -i t.mp4 -vf "select='eq(mod(n\,18)\,14)',scale=300:-1,tile=7x2" -frames:v 1 -fps_mode passthrough views.png`. Do the same for the start and the end camera of each planned shot.
5. **Storyboard.** Write `../planning/<slug>/video/<format>.en.json`, one shot per line. See "Camera" and "Storyboard". Start from `templates/storyboard.json`: replace every `<...>`, repeat the middle shot for each step, and treat the camera numbers as starting points. It is set up as a Short with the `say` voice: change `voice` if this machine has no `say`. For a landscape video change `format` and put a `chapter` on the first shot of each chapter.
6. **Draft.** Render with `--draft` and go through the draft checks. Repeat until they pass.
7. **Voice.** Set the real `voice` and render the draft again. Then time the picture to the words: the word times are in `voice/*.json`, the shot times in the `.srt`. Set each shot's `phase` so its event lands on its word, and render again.
8. **Final.** Render without `--draft`. Cut off the lead shot (`ffmpeg -ss 1 -i in.mp4 -c:v libx264 -crf 15 -pix_fmt yuv420p -c:a aac -movflags +faststart out.mp4`) and shift the `.srt` by the same second. Go through the final checks and give the user the video file. Keep the storyboard and `voice/` with it, the paid takes are in there. You cannot hear the voice: the user judges it, and the pronunciation in other languages.
9. **Music.** Only if the user wants it, and only once they approve the final: the track is cut to its shot times. Plan it well, make one track, mix it in and give the user the video. Make another track only when they ask for it after they have listened. See "Music".
10. **Languages.** After the user approves the English, copy the storyboard to `<format>.<lang>.json` and change `language`, the voice, every `say` and every `title`. The page follows the language, so the part labels and the chip are translated already. Each language is its own upload, since the voice, the labels and a Short's captions are part of the video. The music track is reused, not made again: give each shot at least its English length in `seconds` and shorten a line that runs longer, so the cuts stay where the track expects them.
11. **Upload text.** For each language give a title that carries the hook, a two-line description and the link to the explainer page in that language. For a landscape video add the chapter list to the description and upload the `.srt` as subtitles. With a music track, add the line `Music: Eleven Music`.

## Hook

A viewer decides in the first two seconds. By then the picture and the first line must both put something at stake: a thing about to happen, a thing that looks wrong, or a question the viewer wants answered. A calm view of the subject is not a hook, whatever the line over it says.

Choose the opening that suits the story, and vary it from one video to the next:

- **Cold open.** Start at the story's tensest moment, then cut back to the beginning and tell how it came to that.
- **Mid-action.** Start the timeline where the subject already moves, and leave out the quiet start.
- **Question.** Ask it over the view that makes the viewer wonder, with the puzzling part in the frame.
- **Number.** Open on a figure with a human scale, over the picture of what it measures.

## Script rules

- Every claim and number comes from the explainer's copy, never from memory.
- The hook stands alone. The answer comes in the last third. Until then each line adds a short surprise that sharpens the question.
- Speak to the viewer and give a human scale.
- One idea per line, at most about 100 characters, everyday words. Say what the picture shows at that moment.
- No em or en dashes as punctuation. The captions and the subtitles show the line as written.
- A Short takes about 600 characters, up to 700 for a fast voice.
- In other languages: use the terms of that language's locale file, the form of address of the About page (Ukrainian "ви", German "Sie"), and spell numbers out in words so the voice reads them in the right case.

## Camera

Make clear what the subject is first, and move between views instead of cutting.

- Start with a silent `lead` shot of one second on the hook's first frame. A render takes 0.3 s to settle, and the lead is cut off the final.
- Open on a view in which a new viewer can tell what the subject is, usually the whole subject with labels on. Close-ups of parts come later.
- Use three or four views in a Short. A shot that changes the view gets a `move` of about 2 seconds: the camera glides from the last pose, also across presets.
- A shot that stays in the view starts at the camera values the last shot ended on.
- Let the timeline run on from shot to shot. A `phase` that jumps makes the readout count backwards or a moving subject vanish. A cold open is the exception: cut back to the beginning after it, and cut past its moment when the story reaches it again. Give those two shots no `move`.
- Near a fast subject, passing objects flash through a close shot. Put the camera closer than they are.
- If the story allows, glide back to the opening pose at the end, so the Short loops.

## Storyboard

Top level:

| Field      | Meaning                                                                           |
| ---------- | --------------------------------------------------------------------------------- |
| `slug`     | The explainer                                                                     |
| `format`   | `short` or `landscape`; `landscape` by default                                    |
| `language` | A site language code; `en` by default                                             |
| `readout`  | Short only: a gauge readout id; the chip then shows the phase name and that value |
| `voice`    | See "Voice"                                                                       |
| `shots`    | The shots in order                                                                |

A shot:

| Field                | Meaning                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `id`                 | Unique name                                                                                                                          |
| `say`                | The spoken line; the shot lasts as long as the line                                                                                  |
| `seconds`            | A length for a silent shot, or a longer one for a spoken shot                                                                        |
| `title`              | Text at the top for the whole shot                                                                                                   |
| `preset`             | A chapter preset: camera view, highlight, labels, view toggles                                                                       |
| `move`               | Seconds to glide in from the last shot's camera; without it the shot cuts                                                            |
| `phase`, `phaseEase` | `[from, to]`: pauses playback and scrubs the timeline across the shot; `"phaseEase": "inOut"` starts and ends the scrub slowly       |
| `speed`              | Plays at this speed instead; use `phase` or `speed`, not both                                                                        |
| `camera`             | `orbit` and `tilt` in degrees (a `tilt` below zero lowers the camera), `zoom` (above 1 is closer), `rise`; each a number or `[a, b]` |
| `calls`              | Store actions to run first, `[["setLayout", "inline4"]]`                                                                             |
| `view`, `highlight`  | View toggles and highlighted parts that differ from the preset; `"view": { "labels": false }` turns the labels off                   |
| `chapter`            | Landscape only: starts a chapter in the `.chapters.txt` list                                                                         |

Every shot starts from its preset's own view, so a `view` lasts for that shot only. A `highlight` stays until the preset changes: the next shot on the same preset needs its own. What `calls` change stays for the rest of the video, unless a preset sets the same control: then repeat the call on each shot. A shot that plays carries on from where the shot before left the timeline, and the first one starts at zero.

`rise` moves the aim up by that share of the camera distance, which moves the subject down in the frame. At zoom 4 even 0.01 moves it 5 % of the frame, so leave it at 0 there. In a Short a preset frames its subject into the upper part, between the title (the top 13 %) and the chip (at about 0.65 of the height), with the captions under the chip and the bottom strip clear for the app's own title and buttons. In a landscape video the page looks as it does on a desktop screen. The measurements are in `FORMATS` in `e2e/tools/video/storyboard.ts`.

## Voice

Draft with a free voice, `say` or `piper`. Both guess the word times from the length of the words, `elevenlabs` returns the real ones.

| `voice`                                                            | Needs                                                            |
| ------------------------------------------------------------------ | ---------------------------------------------------------------- |
| `{ "provider": "say", "name", "rate" }`                            | A Mac; the default                                               |
| `{ "provider": "piper", "model": "<path to the .onnx>", "speed" }` | Any system with the `piper` command on the `PATH`                |
| `{ "provider": "elevenlabs", "voiceId", "model", "languageCode" }` | `ELEVENLABS_API_KEY`, unless a proxy adds the key to the request |

For `piper`, install the package, download a voice and put the command on the `PATH` of each render:

```
python3 -m venv ../planning/piper && ../planning/piper/bin/pip install piper-tts
../planning/piper/bin/python -m piper_tts.download_voices en_GB-cori-medium --data-dir ../planning/piper
PATH="../planning/piper/bin:$PATH" QA_PORT=<port> node e2e/tools/video.ts ...
```

`download_voices` without a name lists the voices; there is one for every site language. Each has its own licence, so read its `MODEL_CARD` on huggingface.co/rhasspy/piper-voices before a video with it is published.

Voices used so far on `eleven_v3`: George `JBFqnCBsd6RMkjVDRZzb`, Alice `Xb7hH8MSUJpSbSDYk0k2`. Set `languageCode` for every language but English. If the network goes through a proxy, start the render with `NODE_USE_ENV_PROXY=1`, or the request goes around it.

## Music

One track has to be enough, so the work goes into the plan. Send one request. Another one, whether a variant, a sample or a new version of one part, waits until the user has listened to the video with the first track and asks for it. Only a request that ends in an error may be sent again.

The track comes from ElevenLabs, with the key set up as for the voice. A minute costs about 400 credits. Before the request, check that enough are left (`character_limit` minus `character_count`): `curl -sS -H "xi-api-key: $ELEVENLABS_API_KEY" https://api.elevenlabs.io/v1/user/subscription`.

### Plan

Copy `templates/music.json` to `../planning/<slug>/video/music/plan.json` and replace every `<...>`. Repeat the middle chunk for each part of the story.

- One chunk per part of the story, 3 seconds or longer, so join short shots. A chunk starts on the cut where its part starts. A shot starts 0.12 s before its line in the `.srt`, 0.3 s in a landscape video.
- The first chunk gets 2 s more than its part and the last one 6 s more. The model starts softly and ends early, and the mix cuts both ends off.
- The first chunk sets the sound of the whole track. Decide the genre, the mood, the instruments, the tempo and the key there. Write all styles in English and name no artist or song.
- Choose instruments a phone can play, such as plucked strings, marimba, violins and light percussion. Bass and drones may support them, but alone they are silent on a phone.
- No lead melody, it competes with the voice.
- Each later chunk says what keeps playing and what changes, so the music turns where the picture turns. Put a big hit at the very end of a chunk. It lands about half a second late, which `<start>` in the mix corrects.
- For a quiet part ask for fewer instruments that stay clearly audible. "Near silence" comes out too quiet to hear.
- End on the full arrangement. A fade or a reverb tail leaves the last seconds empty.

Before you send it, check that the durations add up to the video plus 8 s and that every chunk starts on its cut.

### Request

If `music/track.mp3` exists, use it. Otherwise:

```
curl -sS --fail-with-body -D music/track.headers -o music/track.mp3 -H "xi-api-key: $ELEVENLABS_API_KEY" -H "Content-Type: application/json" -d @music/plan.json https://api.elevenlabs.io/v1/music
```

After an error `track.mp3` holds the message: read it and delete the file. Keep `plan.json` and `track.headers` with the track. With the `song-id` from the headers a later plan can keep the good parts: a chunk `{ "song_id": "...", "range": { "start_ms": 0, "end_ms": 9000 } }` repeats that stretch unchanged.

### Track checks

You cannot hear the track, so measure what a phone plays of it, the sound above 250 Hz:

```
ffmpeg -hide_banner -nostats -i music/track.mp3 -af ebur128 -f null - 2>&1 | grep "I:" | tail -1
ffmpeg -hide_banner -nostats -i music/track.mp3 -af highpass=f=250,ebur128 -f null - 2>&1 | grep "I:" | tail -1
ffmpeg -hide_banner -nostats -i music/track.mp3 -af highpass=f=250,silencedetect=n=-30dB:d=0.4 -f null - 2>&1 | grep silence_
ffmpeg -y -loglevel error -i music/track.mp3 -filter_complex "aformat=channel_layouts=mono,highpass=f=250,showwavespic=s=1200x200:scale=sqrt" music/wave.png
```

- The second loudness is at most 3 LU below the first. A bigger drop means mostly bass.
- No silence between the first 2 s and the end of the video, unless the plan has a break there.
- The wave rises, drops and hits where the plan says. Where it is almost flat, the music is too quiet to hear under a voice.

Repair what you can in the mix. A track that fails and can't be repaired is still mixed in and shown to the user.

### Mix

The picture is copied, so this needs no new render. `<voice gain>` is -14.2 minus the loudness of the video and `<music gain>` is -18.2 minus the loudness of the track, both from the first check command. `<start>` is where the video begins in the track, about 2.5: set it so that the most important hit lands on its cut. To see the hit up close, add `-ss` and `-t` before `-i` in the wave command. `<fade>` is the length of the video minus 0.3.

```
ffmpeg -i in.mp4 -i music/track.mp3 -filter_complex "[0:a]volume=<voice gain>dB,aformat=channel_layouts=stereo,asplit[voice][key];[1:a]atrim=start=<start>,asetpts=PTS-STARTPTS,volume=<music gain>dB,afade=t=out:st=<fade>:d=0.3[music];[music][key]sidechaincompress=threshold=0.03:ratio=1.6:attack=20:release=400[bed];[voice][bed]amix=inputs=2:duration=first:normalize=0,alimiter=limit=0.8:level=0[mix]" -map 0:v -map "[mix]" -c:v copy -c:a aac -b:a 192k -movflags +faststart out.mp4
```

The music then sits about 12 dB under the voice and rises in the pauses. Repairs go into the `[music]` chain, before `afade`:

- A part that is too quiet: `volume=6dB:enable='between(t,28,36)'`, in seconds of the video.
- An ending that comes too late: cut a stretch out of a steady part with two `atrim` and join them with `acrossfade=d=0.06`.

Check that the result measures -14 LUFS, give or take 1, and is as long as the video. Then ask the user to listen on a phone, and tell them which checks failed, what you repaired and what another track would cost. If they ask for one, change only what they name in the plan.

## Checks

Draft, on the contact sheet (`.sheet.png`):

- The first two seconds work without sound: something happens or is about to.
- The subject is not cut by the frame, something moves in every shot and the titles read against the scene.
- Short: the subject sits above the chip, the chip shows what the voice says at that moment and every caption fits.
- Landscape: the gauge does not cover the subject.
- No glide passes through scenery. Look at each one at 10 fps: `ffmpeg -ss <start> -t <move> -i v -vf "fps=10,scale=216:-1,tile=10x3" -frames:v 1 glide.png`.

Final, since the 30 fps draft can miss a one-frame fault:

- The whole video at 2 fps: `ffmpeg -i v -vf "fps=2,scale=216:-1,tile=14x4" -fps_mode passthrough scan%d.png`. Small tiles can show ghost copies of fast parts: check a full-size frame before you change anything.
- The last 0.6 s: `ffmpeg -sseof -0.6 -i v -vf "fps=10,scale=216:-1,tile=6x1" -frames:v 1 end.png`.
- Two or three frames at full size.
- Short: the chip on the first frame of every shot. It updates one frame late and can show the old value.

To replace a bad frame `N` with its neighbour `M`: `ffmpeg -i v -i v -filter_complex "[0:v][1:v]freezeframes=first=N:last=N:replace=M" -c:v libx264 -crf 15 -pix_fmt yuv420p -c:a copy out.mp4`.
