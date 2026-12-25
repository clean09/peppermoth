"""Synthesises the sound of a demo film from its cut list: every cut gets a hit, below runs a 150 BPM groove.
Usage: node -p "JSON.stringify(require('./demos/films.js').films.cuts)" | python demos/tools/music.py demos/out/cuts.wav
Needs numpy and scipy. No samples, everything is computed."""
import json, os, sys, wave
import numpy as np
from scipy.signal import butter, sosfilt

SR, BEAT, FPS = 44100, 60 / 150, 30
film = json.load(sys.stdin)
rng = np.random.default_rng(11)
frames = sum(c[0] for c in film["cuts"])
beats = frames / FPS / BEAT
N = int(frames / FPS * SR)
dry, bed = np.zeros((N, 2)), np.zeros((N, 2))
long_film = beats > 30


def filt(x, f, kind="low", order=4):
    return sosfilt(butter(order, np.clip(np.array(f) / (SR / 2), 1e-4, 0.99), kind, output="sos"), x, axis=0)


def add(bus, x, t, gain=1.0, pan=0.0):
    """Mixes x in at t seconds; tails wrap round to the start, so that the film loops."""
    if x.ndim == 1:
        x = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], 1) * 1.2
    i = int(round(t * SR))
    np.add.at(bus, (np.arange(i, i + len(x)) % N), x * gain)


def span(d):
    return np.arange(int(d * SR)) / SR


def fade(x, a=0.001, r=0.006):
    e = np.ones(len(x))
    a, r = max(1, int(a * SR)), int(r * SR)
    e[:a] = np.linspace(0, 1, a)
    e[-r:] = np.linspace(1, 0, r)
    return x * (e if x.ndim == 1 else e[:, None])


def noise(d):
    return rng.normal(size=int(d * SR))


def kick():
    t = span(0.3)
    x = np.sin(2 * np.pi * np.cumsum(47 + 210 * np.exp(-t * 40)) / SR) * np.exp(-t * 8.5) + 0.4 * noise(0.3) * np.exp(-t * 420)
    return fade(np.tanh(x * 2.6))


def hat(d=0.045, k=70):
    return fade(filt(noise(d), 8500, "high") * np.exp(-span(d) * k))


def clap():
    t = span(0.22)
    e = sum(np.where(t > o, np.exp(-(t - o) * 95), 0) for o in (0, 0.01, 0.021)) * 0.6 + np.where(t > 0.03, np.exp(-(t - 0.03) * 20), 0)
    return fade(np.tanh(filt(noise(0.22), [950, 7500], "band", 2) * e * 2.2))


def hz(n):
    return 440 * 2 ** ((n - 69) / 12)


def blip(n, d=0.09):
    """Short FM tone, a different metallic colour per note."""
    t = span(d)
    return fade(np.sin(2 * np.pi * hz(n) * t + (2 + n % 5) * np.exp(-t * 45) * np.sin(2 * np.pi * hz(n) * (1.41 + n % 3) * t)) * np.exp(-t * 34))


def bass(n, d, bite=5.0):
    t = span(d)
    p = 2 * np.pi * np.cumsum(hz(n) * (1 + 0.6 * np.exp(-t * 50))) / SR
    return fade((np.tanh(np.sin(p) * 2.8) * 0.8 + filt(np.tanh(bite * np.sin(2 * p + 2.2 * np.sin(p) * np.exp(-t * 6))), 1300) * 0.34) * np.exp(-t * 2.2), 0.003, 0.02)


def stab(notes, d, cut=4200):
    t = span(d)
    ch = [sum(2 * ((hz(n) * (1 + (k - 2) * 0.004 + s) * t + rng.random()) % 1) - 1 for n in notes for k in range(5)) for s in (0, 0.0016)]
    return fade(filt(np.stack(ch, 1) / len(notes) / 3.2, cut) * np.exp(-t * 7)[:, None], 0.002, 0.02)


def impact():
    t = span(1.4)
    return fade(np.tanh((np.sin(2 * np.pi * np.cumsum(33 + 80 * np.exp(-t * 7)) / SR) * np.exp(-t * 2.8) + filt(noise(1.4), 2600) * np.exp(-t * 5) * 0.6) * 1.7), 0.001, 0.2)


def riser(d):
    t = span(d)
    k = t / d
    n = noise(d)
    return fade((filt(n, [500, 1600], "band", 2) * (1 - k) + filt(n, [2600, 9500], "band", 2) * k + 0.2 * np.sin(2 * np.pi * np.cumsum(160 * 2 ** (k * 3.2)) / SR)) * k ** 2, 0.01, 0.004)


K, C, H = kick(), clap(), hat()
kicks = []
scale = [53, 56, 58, 60, 63, 65, 68, 70, 72]
roots = [29, 29, 32, 27]
quiet = [(0, 4), (30, 32)] if long_film else []          # the groove leaves these beats free
stop = beats - 4.5 if long_film else beats


def groove(b):
    return b < stop and not any(a <= b < z for a, z in quiet)


for b in range(int(beats)):
    root, s0 = roots[(b // 4) % 4], b * BEAT
    if not groove(b):
        continue
    for s, g in ((0, 1), (0.75, 0.55 if b % 4 == 3 else 0)):
        if g:
            kicks.append((s0 + s * BEAT, g))
            add(dry, K, s0 + s * BEAT, 0.95 * g)
    if b % 2:
        add(dry, C, s0, 0.62)
    for i in range(4):
        add(dry, H, s0 + i * BEAT / 4, (0.24, 0.12, 0.42, 0.15)[i], (-1) ** i * 0.4)
    add(dry, hat(0.14, 24), s0 + BEAT / 2, 0.16)
    for s, d, o in ((0.25, 0.22, 0), (0.5, 0.24, 12), (0.75, 0.22, 0)) if b % 2 else ((0.0, 0.4, 0), (0.5, 0.45, 0)):
        add(bed, bass(root + o, d * BEAT * 1.1), s0 + s * BEAT, 0.85)

at = 0
for i, (length, layout, *_rest) in enumerate(film["cuts"]):
    t, b = at / FPS, at / FPS / BEAT
    pan = (-1) ** i * 0.55
    note = scale[(i * 5) % len(scale)]
    if layout in ("word", "wall", "end"):
        add(dry, impact(), t, 0.75 if layout == "end" else 0.4)
        add(bed, stab([roots[int(b // 4) % 4] + o for o in (24, 31, 36, 39)], 0.5), t, 0.8)
    elif length >= 12:
        add(bed, stab([roots[int(b // 4) % 4] + o for o in (24, 27, 31, 36)], 0.28), t, 0.62)
        add(dry, blip(note + 12), t, 0.22, pan)
    else:
        add(dry, blip(note + 12, 0.07), t, 0.36, pan)
        add(dry, hat(0.05, 60), t, 0.3, -pan)
        if length <= 3:
            add(dry, C, t, 0.2 + 0.25 * (i % 2))
    if layout == "strips" or layout == "bars":
        for k in range(4):
            add(dry, blip(note + 24 - 3 * k, 0.05), t + k * BEAT / 4, 0.14, (k % 2) * 1.2 - 0.6)
    at += length

if long_film:
    add(dry, impact(), 0, 0.8)
    for k in range(48):                                    # dots shrink, the ticks get faster
        add(dry, blip(77 - k % 3 * 5, 0.03), 4 * BEAT * (1 - (1 - k / 48) ** 1.7), 0.05 + 0.2 * k / 48, rng.uniform(-0.7, 0.7))
    add(dry, riser(4 * BEAT), 0, 0.45)
    add(dry, riser(2 * BEAT), 30 * BEAT, 0.5)
    add(dry, riser(3 * BEAT), 42 * BEAT, 0.4)
    t = span(4 * BEAT)
    pad = np.stack([sum(2 * ((hz(n) * (1 + s + e) * t) % 1) - 1 for n in (41, 53, 56, 60, 67) for e in (-0.003, 0.003)) for s in (0, 0.0015)], 1) / 7
    add(dry, fade(filt(pad, 2400) * np.exp(-t * 1.6)[:, None], 0.002, 0.3), (beats - 4.5) * BEAT, 0.45)
    add(dry, bass(29, 3.5 * BEAT, 2.0), (beats - 4.5) * BEAT, 0.8)

duck = np.ones(N)
for t, g in kicks:
    i, n = int(t * SR), int(0.17 * SR)
    j = min(N, i + n)
    duck[i:j] = np.minimum(duck[i:j], (1 - g * 0.85 * (1 - np.linspace(0, 1, n) ** 1.4))[: j - i])
mix = np.tanh(filt(dry + bed * duck[:, None], 28, "high", 2) * 0.9)
mix *= 0.89 / np.abs(mix).max()
os.makedirs(os.path.dirname(os.path.abspath(sys.argv[1])), exist_ok=True)
with wave.open(sys.argv[1], "wb") as h:
    h.setnchannels(2); h.setsampwidth(2); h.setframerate(SR)
    h.writeframes((mix * 32767).astype("<i2").tobytes())
print(f"{sys.argv[1]}: {N / SR:.2f} s, rms {20 * np.log10(np.sqrt((mix ** 2).mean())):.1f} dB")
