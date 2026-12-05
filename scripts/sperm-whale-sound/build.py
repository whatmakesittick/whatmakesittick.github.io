import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

SAMPLE_RATE = 22050
BAND = "highpass=f=400,lowpass=f=10000"
CLICKS_SOURCE = "Sperm_Whale_Normal_Clicks.ogg"
CODA_SOURCE = "Sperm_Whale_Rapid_Clicks_and_Coda.ogg"
BUZZ_SOURCE = "Sperm_Whale_Creak_2.ogg"
CLICK_TIMES_S = [5.145, 16.530, 16.875, 35.896]
CLICK_LEVELS_DB = [-3.0, -5.0, -4.0, -6.0]
CODA_TIMES_S = [51.42, 51.60, 51.78, 51.97, 52.17]
BUZZ_RANGE_S = (4.4, 9.6)
SLICE_S = 0.30
SLICE_LEAD_S = 0.06
ONSET_SEARCH_S = 0.03
CODA_LEAD_S = 0.12
CODA_TAIL_S = 0.35
CODA_FLOOR = 0.12
CODA_FADE_S = 0.08
CODA_LEVEL_DB = -4.0
BUZZ_FADE_S = 0.25
BUZZ_LEVEL_DB = -5.0
BUZZ_BITRATE = "96k"
BUZZ_RATE = 44100


def decode(path):
    command = ["ffmpeg", "-loglevel", "error", "-i", str(path), "-ac", "1", "-ar", str(SAMPLE_RATE)]
    command += ["-af", BAND, "-f", "f32le", "-"]
    raw = subprocess.run(command, check=True, capture_output=True).stdout
    return np.frombuffer(raw, dtype=np.float32).astype(np.float64)


def onset(signal, time_s):
    start = int((time_s - ONSET_SEARCH_S) * SAMPLE_RATE)
    end = int((time_s + ONSET_SEARCH_S) * SAMPLE_RATE)
    return start + int(np.argmax(np.abs(signal[start:end])))


def click_gain(offset_s, attack_s, hold_s, decay_s):
    rising = np.exp((offset_s + attack_s[0]) / attack_s[1])
    falling = np.exp(-(offset_s - hold_s) / decay_s)
    return np.where(offset_s < -attack_s[0], rising, np.where(offset_s < hold_s, 1.0, falling))


def normalised(signal, level_db):
    return signal * (10 ** (level_db / 20) / np.abs(signal).max())


def click_slice(signal, time_s, level_db):
    peak = onset(signal, time_s)
    count = int(SLICE_S * SAMPLE_RATE)
    start = peak - int(SLICE_LEAD_S * SAMPLE_RATE)
    offset_s = np.arange(count) / SAMPLE_RATE - SLICE_LEAD_S
    gain = click_gain(offset_s, (0.004, 0.002), 0.02, 0.035)
    return normalised(signal[start : start + count] * gain, level_db)


def faded(signal, fade_s):
    count = int(fade_s * SAMPLE_RATE)
    envelope = np.ones(len(signal))
    envelope[:count] = np.linspace(0, 1, count)
    envelope[-count:] = np.linspace(1, 0, count)
    return signal * envelope


def coda(signal):
    start_s = CODA_TIMES_S[0] - CODA_LEAD_S
    start = int(start_s * SAMPLE_RATE)
    end = int((CODA_TIMES_S[-1] + CODA_TAIL_S) * SAMPLE_RATE)
    segment = signal[start:end]
    time_s = np.arange(len(segment)) / SAMPLE_RATE + start_s
    gain = np.full(len(segment), CODA_FLOOR)
    for click_s in CODA_TIMES_S:
        offset_s = time_s - onset(signal, click_s) / SAMPLE_RATE
        gain = np.maximum(gain, click_gain(offset_s, (0.004, 0.003), 0.025, 0.04))
    return normalised(faded(segment * gain, CODA_FADE_S), CODA_LEVEL_DB)


def buzz(signal):
    start, end = (int(edge * SAMPLE_RATE) for edge in BUZZ_RANGE_S)
    return normalised(faded(signal[start:end], BUZZ_FADE_S), BUZZ_LEVEL_DB)


def save_wav(path, signal):
    with wave.open(str(path), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(SAMPLE_RATE)
        file.writeframes((np.clip(signal, -1, 1) * 32767).astype("<i2").tobytes())


def save_mp3(path, signal):
    wav = path.with_suffix(".wav")
    save_wav(wav, signal)
    command = ["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-ac", "1"]
    command += ["-ar", str(BUZZ_RATE), "-b:a", BUZZ_BITRATE, str(path)]
    subprocess.run(command, check=True)
    wav.unlink()


def main():
    source, out = Path(sys.argv[1]), Path(sys.argv[2])
    clicks = decode(source / CLICKS_SOURCE)
    slices = [click_slice(clicks, t, level) for t, level in zip(CLICK_TIMES_S, CLICK_LEVELS_DB)]
    save_wav(out / "clicks.wav", np.concatenate(slices))
    save_wav(out / "coda.wav", coda(decode(source / CODA_SOURCE)))
    save_mp3(out / "buzz.mp3", buzz(decode(source / BUZZ_SOURCE)))


main()
