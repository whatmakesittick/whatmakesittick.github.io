# Sperm whale sounds

`explainers/sperm-whale/public/sound/` holds three short clips cut from recordings by the U.S. National Oceanic and
Atmospheric Administration, which are in the public domain as works of the U.S. federal government.

| Clip         | Source file on Wikimedia Commons        | What was done                                                          |
| ------------ | --------------------------------------- | ---------------------------------------------------------------------- |
| `clicks.wav` | `Sperm_Whale_Normal_Clicks.ogg`         | four single clicks, each in a 0.30 s slice, the hiss around them faded |
| `coda.wav`   | `Sperm_Whale_Rapid_Clicks_and_Coda.ogg` | one five-click coda, the hiss between the clicks lowered               |
| `buzz.mp3`   | `Sperm_Whale_Creak_2.ogg`               | 5.2 s of one creak with a fade at both ends                            |

All three were band-limited to 400 Hz to 10 kHz and levelled. The page plays one click for each ring that leaves the
whale's head, so the rhythm is the model's, not the recording's.

To rebuild, download the three source files from `https://commons.wikimedia.org/wiki/File:<name>` into one folder and
run, with `ffmpeg` on the path and `numpy` installed:

```
python3 scripts/sperm-whale-sound/build.py <source folder> explainers/sperm-whale/public/sound
```
