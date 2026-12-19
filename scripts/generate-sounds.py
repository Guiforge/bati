#!/usr/bin/env python3
"""Build the session sounds: three packs of five cues, as Ogg Vorbis in the module's res/raw.

    git clone --branch v1.0.0 https://github.com/wyzowl/sfx-kit   # any folder; CC0-1.0
    git clone https://github.com/sgossner/VCSL                    # any folder; CC0-1.0, read at c1ea7bcc3c
    python3 scripts/generate-sounds.py <path to sfx-kit> <path to VCSL>

`wood` is a score in this file, played on the recorded marimba of the Versilian Community Sample
Library, with one wooden tap from SFX Kit by Wyzowl: alone it is the tick, and it sits under every
other cue, which is what makes the five one set. `soft` is finished sounds from SFX Kit: cut and
levelled, never retuned or layered. `beeps` is a formula in this file, at the loudness it always had.
Needs numpy, soundfile, librosa and ffmpeg.

One grammar in every pack, so a hero can change pack without learning it again: `go` rises or is
the high note after the ticks, `done` falls, `switch` is a double, `end` is the reward.
"""

import subprocess
import sys
from pathlib import Path

import librosa
import numpy as np
import soundfile as sf

RATE = 44100
OUT = Path(__file__).resolve().parents[1] / "modules" / "bati-beeps" / "android" / "src" / "main" / "res" / "raw"

# Loudest 50 ms, in dB, after the phone filter below. A SoundPool cannot play above full scale, so
# this is as loud as a cue gets over the hero's music before the limiter is heard.
WOOD, SOFT = -12.5, -15.0

TAP = "impacts/impact-light-firm"
# cue: file in sfx-kit/sounds.
SOFT_KIT = {
    "tick": "tones/tone-step-1",
    "go": "notifications/notification-success-soft",
    "done": "notifications/notification-error-soft",
    "switch": "notifications/notification-alert-soft",
    "end": "logo-stings/sting-warm-long",
}

# The marimba bars `wood` is played on: measured Hz, name in the library's file (an octave low).
BARS = {349.2: "F3", 524.5: "C4", 783.1: "G4", 987.8: "B4"}
C4, G4, B4, C5, E5, G5, C6 = 261.6, 392.0, 493.9, 523.3, 659.3, 784.0, 1046.5


def phone(x: np.ndarray) -> np.ndarray:
    """What a phone speaker leaves: little under 600 Hz or above 9 kHz."""
    spectrum = np.fft.rfft(x, len(x) + RATE)
    f = np.maximum(np.fft.rfftfreq(len(x) + RATE, 1 / RATE), 1)
    weight = 1 / np.sqrt(1 + (600 / f) ** 4) / np.sqrt(1 + (f / 9000) ** 4)
    return np.fft.irfft(spectrum * weight)[: len(x)]


def level(x: np.ndarray) -> float:
    n = int(0.05 * RATE)
    c = np.cumsum(np.r_[0, np.r_[phone(x), np.zeros(n)] ** 2])
    return 10 * np.log10((c[n:] - c[:-n]).max() / n)


def finish(x: np.ndarray, target: float) -> np.ndarray:
    """To `target`. Only what passes 0.6 is rounded, towards 0.95: the attack of a wood knock."""
    gain = target - level(x)
    for _ in range(12):
        y = x * 10 ** (gain / 20)
        a = np.abs(y)
        y = np.where(a > 0.6, np.sign(y) * (0.6 + 0.35 * np.tanh((a - 0.6) / 0.35)), y)
        # At most 6 dB of rounding, or a dry knock turns into a thud.
        gain = min(gain + target - level(y), 20 * np.log10(1.9 / np.abs(x).max()))
    return y


def recorded(kit: Path, name: str) -> np.ndarray:
    x, rate = sf.read(kit / "sounds" / f"{name}.wav", always_2d=True)
    x = x.mean(axis=1)
    x = librosa.resample(x, orig_sr=rate, target_sr=RATE)
    # 1 ms before the first sound: a cue that starts late reads as a cue that missed its second.
    x = x[max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * 0.01)) - RATE // 1000) :].copy()
    n = int(0.005 * RATE)
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x


def marimba(vcsl: Path, freq: float, ms: int, gain: float, hard: bool) -> np.ndarray:
    """One recorded bar, the nearest to `freq`, played a little faster or slower to reach it."""
    bar = min(BARS, key=lambda hz: abs(np.log2(hz / freq)))
    name = f"Marimba_hit_Outrigger_{BARS[bar]}_{'loud' if hard else 'med'}_01.wav"
    x, rate = sf.read(vcsl / "Idiophones" / "Struck Idiophones" / "Marimba" / name, always_2d=True)
    x = x.mean(axis=1)
    start = max(0, int(np.argmax(np.abs(x) > np.abs(x).max() * 0.05)) - int(0.002 * rate))
    x = librosa.resample(x[start : start + 3 * rate], orig_sr=rate * freq / bar, target_sr=RATE)
    x = x[: int(ms * RATE / 1000)].copy()
    n = int(len(x) * 0.45)
    x[-n:] *= np.cos(np.linspace(0, np.pi / 2, n)) ** 2
    return x * 10 ** ((gain - level(x)) / 20)


def wood(kit: Path, vcsl: Path) -> dict[str, np.ndarray]:
    """The five cues in C: the start climbs to the chord, the finish rolls down the same one."""
    knock = recorded(kit, TAP)

    def tap(at: int, gain: float) -> tuple[int, np.ndarray]:
        return at, knock * 10 ** ((gain - level(knock)) / 20)

    def note(at: int, freq: float, ms: int, gain: float, hard: bool) -> tuple[int, np.ndarray]:
        return at, marimba(vcsl, freq, ms, gain, hard)

    def chord(at: int, freqs: tuple[float, ...], ms: int, gain: float, hard: bool, roll: int) -> list[tuple[int, np.ndarray]]:
        # Uneven by a few ms and a little in strength: hands, not a machine.
        return [
            note(at + i * roll + (i * 7) % 5, f, ms - i * roll, gain - 0.8 * (i % 2), hard)
            for i, f in enumerate(freqs)
        ]

    def mix(*parts: tuple[int, np.ndarray]) -> np.ndarray:
        out = np.zeros(max(int(at * RATE / 1000) + len(x) for at, x in parts))
        for at, x in parts:
            i = int(at * RATE / 1000)
            out[i : i + len(x)] += x
        return out

    return {
        "tick": knock,
        "go": mix(*chord(0, (G4, B4), 150, -5, False, 9), *chord(165, (C5, E5, G5), 520, 0, True, 10), tap(0, -5), tap(165, -3)),
        "switch": mix(note(0, E5, 200, -1, True), tap(0, -2), note(190, G4, 300, 0, True), tap(190, -2)),
        "done": mix(*chord(0, (G5, E5, C5, G4), 780, 0, False, 26), tap(0, -4)),
        "end": mix(
            note(0, G4, 260, -4, False), note(128, C5, 260, -3, False), note(258, E5, 260, -2.5, False),
            note(385, G5, 330, -1, True), note(640, E5, 260, -3, False),
            *chord(815, (C4, G4, C5, E5, G5, C6), 1150, -3, True, 14),
            tap(0, -7), tap(385, -5), tap(815, -4),
        ),
    }


def beeps(*notes: tuple[int, float, int, int]) -> np.ndarray:
    """(start ms, Hz, held ms, fade ms): the sines Bati shipped until 3.1, with rounded edges."""
    out = np.zeros(int(RATE * max(at + held + fade for at, _, held, fade in notes) / 1000) + 1)
    for at, freq, held, fade in notes:
        y = 0.5 * np.sin(2 * np.pi * freq * np.arange(int(RATE * (held + fade) / 1000)) / RATE)
        attack, release = int(0.006 * RATE), int(RATE * fade / 1000)
        y[:attack] *= np.sin(np.linspace(0, np.pi / 2, attack)) ** 2
        y[-release:] *= np.cos(np.linspace(0, np.pi / 2, release)) ** 2
        i = int(RATE * at / 1000)
        out[i : i + len(y)] += y
    return out


BEEPS = {
    "tick": beeps((0, 880, 55, 40)),
    "go": beeps((0, 1320, 170, 150)),
    "switch": beeps((0, 1320, 75, 35), (160, 1320, 75, 35)),
    "done": beeps((0, 1320, 90, 40), (150, 880, 170, 200)),
    "end": beeps((0, 880, 100, 40), (150, 1108.7, 100, 40), (300, 1320, 260, 400)),
}


def write(name: str, y: np.ndarray) -> None:
    path = OUT / f"beep_{name}.ogg"
    pcm = (np.clip(y, -1, 1) * 32767).astype("<i2").tobytes()
    raw = ["-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-"]
    vorbis = ["-c:a", "libvorbis", "-q:a", "6", "-map_metadata", "-1", "-bitexact", "-flags:a", "+bitexact"]
    subprocess.run(["ffmpeg", "-y", "-v", "error", *raw, *vorbis, str(path)], input=pcm, check=True)
    print(f"{path.name:22} {len(y) / RATE:.2f} s  level {level(y):6.1f} dB  peak {np.abs(y).max():.2f}  {path.stat().st_size} bytes")


def main() -> None:
    if len(sys.argv) != 3:
        sys.exit(__doc__)
    kit, vcsl = Path(sys.argv[1]), Path(sys.argv[2])
    OUT.mkdir(parents=True, exist_ok=True)
    for cue, y in wood(kit, vcsl).items():
        write(f"wood_{cue}", finish(y, WOOD))
    for cue, name in SOFT_KIT.items():
        write(f"soft_{cue}", finish(recorded(kit, name), SOFT))
    for cue, y in BEEPS.items():
        write(f"beeps_{cue}", y)


if __name__ == "__main__":
    main()
