# Recording the narration of an explainer

`node e2e/tools/narrate.ts <slug> <language>` reads an explainer aloud and writes the audio and its track into
`explainers/<slug>/public/narration/`. "Narration" in `ARCHITECTURE.md` says what the page does with them.

## Set up

The tool needs `ffmpeg` on the path and a voice.

English uses Kokoro 82M, an open model under the Apache 2.0 licence that runs on a laptop without a graphics card, with
the voice `af_heart`:

```
python3 -m venv ~/.narrate
~/.narrate/bin/pip install kokoro-onnx soundfile
```

Download `model.onnx` from `https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX-timestamped/tree/main/onnx` and
`voices-v1.0.bin` from the `model-files-v1.0` release of `https://github.com/thewh1teagle/kokoro-onnx`, then point the
tool at them:

| Variable         | Value                                               |
| ---------------- | --------------------------------------------------- |
| `KOKORO_MODEL`   | the path of `model.onnx`                            |
| `KOKORO_VOICES`  | the path of `voices-v1.0.bin`                       |
| `NARRATE_PYTHON` | `~/.narrate/bin/python`                             |
| `NARRATE_CACHE`  | optional: where the takes are kept between two runs |

## Record

```
node e2e/tools/narrate.ts starlink en
```

Every sentence is one take, kept in the cache under the hash of its voice and its spoken text. A second run records only
the sentences that changed, so a fix to one paragraph takes seconds. The audio of a chapter carries a hash of its sound in
its name, so a browser never plays an old file against a new track.

## Check

Run `npx vitest run e2e/tools/narrate` after recording. It fails when a track and the page disagree.

A voice can misread a number, a unit or a name, and nothing but listening finds that. Listen to the chapters, or let a
speech recogniser write down every sentence and compare it with the text. Where the voice is wrong, add a rule for the
language in `spoken.ts` when the same thing will come up again, or write the sentence out in
`explainers/<slug>/narration/<language>.json`, and record again.

## Another language or voice

`voices.ts` names the voice of each language. A new language needs an entry there, rules in `spoken.ts` for what its voice
cannot read, and most likely its numbers written out by hand, since few voices decline them correctly.
