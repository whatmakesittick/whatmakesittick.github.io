import json
import os
import sys

import numpy as np
import soundfile as sf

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


def kokoro(job):
    from kokoro_onnx import Kokoro

    model = Kokoro(os.environ["KOKORO_MODEL"], os.environ["KOKORO_VOICES"])
    for line in job["lines"]:
        result = model.create(
            line["text"], voice=job["name"], speed=job["speed"], lang=job["language"]
        )
        yield line["file"], result[0], result[1]


def supertonic(job):
    from supertonic import TTS

    model = TTS(auto_download=True)
    style = model.get_voice_style(voice_name=job["name"])
    for line in job["lines"]:
        audio, _ = model.synthesize(
            line["text"],
            voice_style=style,
            lang=job["language"],
            total_steps=job["steps"],
            speed=job["speed"],
        )
        yield line["file"], audio[0], model.sample_rate


PROVIDERS = {"kokoro": kokoro, "supertonic": supertonic}


def main():
    job = json.load(sys.stdin)
    for file, audio, rate in PROVIDERS[job["provider"]](job):
        sf.write(file, trim(audio, rate), rate, subtype="PCM_16")
        print(file, flush=True)


main()
