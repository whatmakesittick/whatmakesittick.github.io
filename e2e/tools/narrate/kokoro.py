import json
import os
import sys

import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

SILENCE_DB = -45
LEAD_S = 0.02
TAIL_S = 0.06


def trim(audio, rate):
    loud = np.where(np.abs(audio) > 10 ** (SILENCE_DB / 20))[0]
    if len(loud) == 0:
        return audio
    start = max(0, loud[0] - int(LEAD_S * rate))
    end = min(len(audio), loud[-1] + int(TAIL_S * rate))
    return audio[start:end]


def main():
    job = json.load(sys.stdin)
    kokoro = Kokoro(os.environ["KOKORO_MODEL"], os.environ["KOKORO_VOICES"])
    for line in job["lines"]:
        result = kokoro.create(
            line["text"], voice=job["voice"], speed=job["speed"], lang=job["language"]
        )
        audio, rate = result[0], result[1]
        sf.write(line["file"], trim(audio, rate), rate, subtype="PCM_16")
        print(line["file"], flush=True)


main()
