"""Builds public/audio from the CC0 source recordings listed in AUDIO_CREDITS.md.

Usage: python tools/audio/build_audio.py <source-dir> [music|ambience|voice|sfx|choice-sfx ...]
<source-dir> holds raw/<opengameart-slug>/... and raw/fs/<freesound-id>.ogg.
Requires numpy, scipy, soundfile, pyloudnorm and imageio-ffmpeg.
"""
import glob, json, os, subprocess, sys, tempfile
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import pyloudnorm as pyln
import soundfile as sf
from imageio_ffmpeg import get_ffmpeg_exe
from scipy import signal

SR = 44100
FFMPEG = get_ffmpeg_exe()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT = os.path.join(ROOT, 'public', 'audio')
SRC = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else '.'

# ---------------------------------------------------------------- io

def path(pattern):
    hits = glob.glob(os.path.join(SRC, 'raw', pattern))
    if not hits:
        raise FileNotFoundError(pattern)
    return hits[0]

def load(pattern, mono=False, sr=SR):
    p = path(pattern)
    raw = subprocess.run([FFMPEG, '-v', 'error', '-i', p, '-f', 'f32le', '-ac', '1' if mono else '2', '-ar', str(sr), '-'],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, dtype=np.float32).reshape(-1, 1 if mono else 2).astype(np.float64)

def fs(sid, mono=False, sr=SR):
    return load(f'fs/{sid}.ogg', mono, sr)

def encode(x, name, quality, sr=SR):
    out = os.path.join(OUT, name + '.ogg')
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = os.path.join(tmp, 'a.wav')
        sf.write(wav, x.astype(np.float32), sr, subtype='FLOAT')
        subprocess.run([FFMPEG, '-v', 'error', '-y', '-i', wav, '-map_metadata', '-1', '-c:a', 'libvorbis', '-q:a', str(quality), out], check=True)
    return out

# ---------------------------------------------------------------- dsp

def filt(x, kind, freq, order=2, sr=SR):
    sos = signal.butter(order, freq, btype=kind, fs=sr, output='sos')
    return signal.sosfilt(sos, x, axis=0)

def loudness(x, sr=SR):
    meter = pyln.Meter(sr)
    if len(x) < sr * 0.5:
        x = np.concatenate([x, np.zeros((int(sr * 0.5) - len(x), x.shape[1]))])
    return meter.integrated_loudness(x)

def momentary(x, sr=SR):
    """Loudest 200 ms window, K-weighted, for short effects."""
    k = filt(x, 'highpass', 60, sr=sr)
    w = int(sr * 0.2)
    if len(k) < w:
        k = np.concatenate([k, np.zeros((w - len(k), k.shape[1]))])
    e = (k ** 2).mean(axis=1)
    c = np.concatenate([[0], np.cumsum(e)])
    win = (c[w:] - c[:-w]) / w
    return 10 * np.log10(win.max() + 1e-12)

def limit(x, ceiling=0.89, sr=SR):
    """Look-ahead peak limiter."""
    peak = np.abs(x).max(axis=1)
    if peak.max() <= ceiling:
        return x
    need = np.minimum(1.0, ceiling / np.maximum(peak, 1e-9))
    look = int(sr * 0.005)
    from scipy.ndimage import minimum_filter1d, uniform_filter1d
    g = minimum_filter1d(need, size=look * 4 + 1)
    g = uniform_filter1d(g, size=look * 2 + 1)
    g = np.minimum(g, need)
    return x * g[:, None]

def normalize(x, target, sr=SR, ceiling=0.84, short=False):
    level = momentary(x, sr) if short else loudness(x, sr)
    y = x * 10 ** ((target - level) / 20)
    return limit(y, ceiling, sr)

def trim(x, thresh=-48, sr=SR):
    env = np.abs(x).max(axis=1)
    top = env.max()
    idx = np.where(env > top * 10 ** (thresh / 20))[0]
    if not len(idx):
        return x
    a = max(0, idx[0] - int(sr * 0.003))
    b = min(len(x), idx[-1] + int(sr * 0.02))
    return x[a:b]

def fade(x, fin=0.005, fout=0.05, sr=SR):
    x = x.copy()
    i, o = min(len(x), int(sr * fin)), min(len(x), int(sr * fout))
    if i:
        x[:i] *= np.linspace(0, 1, i)[:, None]
    if o:
        x[-o:] *= (np.linspace(1, 0, o) ** 1.5)[:, None]
    return x

def cut(x, start, length, sr=SR):
    return x[int(start * sr):int((start + length) * sr)]

def stereo(x):
    return x if x.shape[1] == 2 else np.repeat(x, 2, axis=1)

def mono(x):
    return x.mean(axis=1, keepdims=True)

def mix(*parts, sr=SR):
    """parts: (audio, offset_seconds, gain)"""
    ch = max(p[0].shape[1] for p in parts)
    n = max(int(p[1] * sr) + len(p[0]) for p in parts)
    out = np.zeros((n, ch))
    for a, off, g in parts:
        if a.shape[1] != ch:
            a = stereo(a)
        s = int(off * sr)
        out[s:s + len(a)] += a * g
    return out

def level(x, target=-20):
    return x * 10 ** ((target - momentary(x)) / 20)

def loopify(x, overlap, sr=SR):
    o = int(overlap * sr)
    t = np.linspace(0, np.pi / 2, o)[:, None]
    body = x[:-o].copy()
    body[:o] = x[:o] * np.sin(t) + x[-o:] * np.cos(t)
    return body

def steadiest(x, length, sr=SR):
    """Start of the window with the most even loudness."""
    hop = int(sr * 0.5)
    frames = len(x) // hop
    e = np.array([10 * np.log10((x[i * hop:(i + 1) * hop] ** 2).mean() + 1e-12) for i in range(frames)])
    w = int(length * 2)
    if frames <= w + 2:
        return 0.0
    med = np.median(e)
    best, at = 1e9, 1
    for i in range(1, frames - w - 1):
        seg = e[i:i + w]
        score = seg.std() + max(0, seg.max() - med - 6) + abs(seg.mean() - med) * 0.5
        if score < best:
            best, at = score, i
    return at * 0.5

def tame(x, sr=SR, ratio=3.0):
    """Gentle compression so ambience has no sudden spikes."""
    env = np.abs(x).max(axis=1)
    from scipy.ndimage import maximum_filter1d, uniform_filter1d
    env = uniform_filter1d(maximum_filter1d(env, int(sr * 0.02)), int(sr * 0.1))
    ref = np.percentile(env, 90) + 1e-9
    over = np.maximum(env / ref, 1.0)
    g = over ** (1 / ratio - 1)
    return x * g[:, None]

# ---------------------------------------------------------------- synth

rng = np.random.default_rng(7)

def hz(m):
    return 440.0 * 2 ** ((m - 69) / 12)

def t_(d):
    return np.arange(int(d * SR)) / SR

def env_ad(n, a, decay):
    t = np.arange(n) / SR
    return np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / decay)

def epiano(m, d=1.2, vel=1.0):
    f, t = hz(m), t_(d)
    idx = 1.6 * np.exp(-t / 0.12) * vel
    y = np.sin(2 * np.pi * f * t + idx * np.sin(2 * np.pi * f * t))
    y += 0.12 * np.sin(2 * np.pi * f * 2 * t) * np.exp(-t / 0.3)
    y += 0.04 * np.sin(2 * np.pi * f * 7 * t) * np.exp(-t / 0.03)
    return y * env_ad(len(t), 0.004, d * 0.35) * vel

def marimba(m, d=0.6, vel=1.0):
    f, t = hz(m), t_(d)
    y = np.sin(2 * np.pi * f * t) * env_ad(len(t), 0.002, d * 0.3)
    y += 0.35 * np.sin(2 * np.pi * f * 3.93 * t) * env_ad(len(t), 0.001, 0.04)
    y += 0.1 * np.sin(2 * np.pi * f * 9.2 * t) * env_ad(len(t), 0.001, 0.012)
    return y * vel

def bell(m, d=1.6, vel=1.0):
    f, t = hz(m), t_(d)
    y = np.zeros_like(t)
    for r, a, k in ((1, 1, 0.45), (2.0, 0.4, 0.3), (2.76, 0.25, 0.2), (5.4, 0.1, 0.08)):
        y += a * np.sin(2 * np.pi * f * r * t) * env_ad(len(t), 0.002, d * k)
    return y * vel

def pluck(m, d=0.8, vel=1.0):
    f, t = hz(m), t_(d)
    y = np.zeros_like(t)
    for h in range(1, 8):
        if f * h > 12000:
            break
        y += (1 / h ** 1.3) * np.sin(2 * np.pi * f * h * t) * env_ad(len(t), 0.003, d * 0.35 / h ** 0.6)
    return y * vel

def pad(m, d=1.5, vel=1.0, a=0.25, bright=6):
    f, t = hz(m), t_(d)
    y = np.zeros_like(t)
    for det in (-0.07, 0.0, 0.07):
        ff = hz(m + det)
        for h in range(1, bright + 1):
            y += (1 / h ** 1.5) * np.sin(2 * np.pi * ff * h * t + rng.uniform(0, 6.28))
    e = np.minimum(1, t / a) * np.minimum(1, (d - t) / (d * 0.5))
    return y * e * vel * 0.4

def brass(m, d=0.8, vel=1.0, a=0.05):
    f, t = hz(m), t_(d)
    y = np.zeros_like(t)
    swell = np.minimum(1, t / (a * 2))
    for h in range(1, 10):
        y += (1 / h) * np.sin(2 * np.pi * f * h * t) * (swell ** (h * 0.4))
    e = np.minimum(1, t / a) * np.minimum(1, (d - t) / (d * 0.4))
    return y * e * vel * 0.5

def slide(m0, m1, d=0.4, vel=1.0, vib=0.0):
    t = t_(d)
    m = np.linspace(m0, m1, len(t)) + vib * np.sin(2 * np.pi * 6 * t)
    ph = 2 * np.pi * np.cumsum(440 * 2 ** ((m - 69) / 12)) / SR
    y = np.sin(ph) + 0.4 * np.sin(2 * ph) + 0.2 * np.sin(3 * ph)
    e = np.minimum(1, t / 0.02) * np.minimum(1, (d - t) / (d * 0.35))
    return y * e * vel

def noise(d):
    return rng.standard_normal(int(d * SR))

def whoosh(d=0.6, f0=300, f1=3000, vel=1.0):
    n = noise(d)
    out = np.zeros_like(n)
    blocks = 24
    L = len(n) // blocks
    for i in range(blocks):
        fc = f0 * (f1 / f0) ** (i / (blocks - 1))
        sos = signal.butter(2, [fc * 0.6, min(fc * 1.6, 20000)], btype='bandpass', fs=SR, output='sos')
        seg = signal.sosfilt(sos, n[max(0, i * L - 512):min(len(n), (i + 1) * L + 512)])
        w = np.hanning(len(seg))
        s = max(0, i * L - 512)
        out[s:s + len(seg)] += seg * w
    t = np.arange(len(out)) / len(out)
    return out * np.sin(np.pi * t) ** 1.5 * vel

def thump(d=0.6, f0=110, f1=45, vel=1.0):
    t = t_(d)
    f = f1 + (f0 - f1) * np.exp(-t / 0.06)
    return np.sin(2 * np.pi * np.cumsum(f) / SR) * env_ad(len(t), 0.002, d * 0.3) * vel

def tick(vel=1.0):
    n = noise(0.03)
    sos = signal.butter(2, [1500, 5000], btype='bandpass', fs=SR, output='sos')
    return signal.sosfilt(sos, n) * env_ad(len(n), 0.0005, 0.006) * vel

def beep(f, d=0.12, vel=1.0):
    t = t_(d)
    e = np.minimum(1, t / 0.005) * np.minimum(1, (d - t) / 0.03)
    return (np.sin(2 * np.pi * f * t) + 0.15 * np.sin(4 * np.pi * f * t)) * e * vel

def seq(notes, tail=0.0):
    """notes: (time, mono_array[, pan])"""
    n = max(int(nt[0] * SR) + len(nt[1]) for nt in notes) + int(tail * SR)
    out = np.zeros((n, 2))
    for nt in notes:
        s, a = int(nt[0] * SR), nt[1]
        p = nt[2] if len(nt) > 2 else 0.0
        out[s:s + len(a), 0] += a * np.sqrt(0.5 * (1 - p))
        out[s:s + len(a), 1] += a * np.sqrt(0.5 * (1 + p))
    return out

_IR = None
def verb(x, wet=0.22):
    global _IR
    if _IR is None:
        t = t_(1.0)
        ir = rng.standard_normal((len(t), 2)) * np.exp(-t / 0.2)[:, None]
        ir = filt(ir, 'lowpass', 5000)
        ir[:int(0.012 * SR)] = 0
        _IR = ir / np.sqrt((ir ** 2).sum(axis=0))
    x = stereo(x)
    w = np.stack([signal.fftconvolve(x[:, c], _IR[:, c]) for c in range(2)], axis=1)
    out = np.zeros_like(w)
    out[:len(x)] += x
    out += w * wet
    return out

def chord(inst, notes, at, d=1.2, vel=0.6, spread=0.0):
    return [(at + i * spread, inst(m, d, vel), (i / max(1, len(notes) - 1) - 0.5) * 0.6) for i, m in enumerate(notes)]

def arp(inst, notes, at, step, d=0.8, vel=0.8):
    return [(at + i * step, inst(m, d, vel), (i % 2 - 0.5) * 0.4) for i, m in enumerate(notes)]

# ---------------------------------------------------------------- music

MUSIC = {
    'beginning': ('title-screens-beginnings-collection/*Beginning 5*', 0),
    'horizon': ('fouler-lhorizon/*.mp3', 0),
    'balance': ('balance-0/*.mp3', 0),
    'sunflower-field': ('champ-de-tournesol/*.mp3', 0),
    'grass-underfoot': ('de-lherbe-sous-les-pieds/*.mp3', 0),
    'poor-but-happy': ('happy-lo-fi-lofi-collection/*Poor, But Happy*', 0),
    'laundry-on-the-wire': ('lo-fi-and-chill-collection/*Laundry On The Wire*', 0),
    'keeping-cool': ('lo-fi-and-chill-collection/*Keeping Cool*', 0),
    'two-hour-delay': ('lo-fi-and-chill-collection/*2 Hour Delay*', 0),
    'another-august': ('another-august/*.mp3', 0),
    'make-funk': ('funk-collection/*Make Funk*', 0),
    'bouncing': ('happy-pop-electronic-collection/*Bouncing*', 0),
    'mocha-frapp': ('mocha-frapp/*.mp3', 0),
    'urban-theme': ('urban-theme/*.ogg', 1),
    'happy-dance': ('happy-pop-electronic-collection/*Happy Dance*', 0),
    'funky-house': ('funky-house/*.mp3', 0),
    'city-loop': ('city-loop-0/*.mp3', 0),
    'ladada-guitar': ('ladada-guitar/*.mp3', 0),
    'just-you-and-me': ('just-you-and-me-guitar/*.mp3', 0),
    'all-into-harmony': ('all-into-harmony/*.mp3', 0),
    'sadness': ('sadness/*.ogg', 1),
    'dreaming-of-you': ('dreaming-of-you/*.mp3', 0),
    'yesterday': ('sad-lo-fi-lofi-collectioni/*Yesterday*', 0),
    'old-friends': ('friends-2068/*.mp3', 0),
    'end-of-the-trip': ('end-of-the-trip/*.mp3', 0),
    'victory': ('victory-0/*.mp3', 0),
    'emotional-orchestra': ('emotional-orchestra/*.mp3', 0),
    'blue-skies': ('happy-lo-fi-lofi-collection/*Blue Skies*', 0),
    'windows-down': ('lo-fi-and-chill-collection/*Windows Down*', 0),
    'down-the-river': ('down-the-river/*.mp3', 0),
    'wintery-loop': ('wintery-loop/*.wav', 1),
    'snowfall': ('snowfall/*.ogg', 1),
    'first-snow': ('lo-fi-and-chill-collection/*First Snow*', 0),
}
MUSIC_MAX = 150

def build_music(item):
    name, (pattern, loop) = item
    x = load(pattern)
    if loop:
        # Filter with wrap-around so the loop seam stays continuous.
        pad_n = SR
        y = filt(np.concatenate([x[-pad_n:], x]), 'highpass', 35)[pad_n:]
    else:
        y = trim(filt(x, 'highpass', 35), -50)
        if len(y) > MUSIC_MAX * SR:
            y = fade(y[:MUSIC_MAX * SR], 0.01, 6)
        else:
            y = fade(y, 0.01, 1.0)
    y = normalize(y, -18, ceiling=0.8)
    encode(y, f'music/{name}', 3)
    return name

# ---------------------------------------------------------------- ambience

ASR = 32000
AMBIENCE = {
    'classroom': ('fs/258094.ogg', 80, 7000),
    'library': ('fs/408514.ogg', 90, 6000),
    'dorm': ('fs/641306.ogg', 90, 5000),
    'rain': ('fs/648529.ogg', 120, 9000),
    'campus': ('fs/243008.ogg', 100, 9000),
    'wind': ('fs/397091.ogg', 80, 5000),
    'night': ('fs/522298.ogg', 150, 9000),
    'party': ('fs/207994.ogg', 100, 7000),
    'cafeteria': ('fs/28204.ogg', 100, 7000),
    'cafe': ('fs/380201.ogg', 100, 7000),
    'crowd': ('fs/432331.ogg', 100, 7000),
    'street': ('high-traffic-road-sounds/*.ogg', 90, 6000),
    'office': ('fs/541117.ogg', 90, 7000),
    'clinic': ('fs/256630.ogg', 90, 6000),
}

def build_ambience(item):
    name, (pattern, lo, hi) = item
    x = load(pattern, sr=ASR)
    x = filt(filt(x, 'highpass', lo, sr=ASR), 'lowpass', hi, sr=ASR)
    L, O = 24, 3
    start = steadiest(x, L + O, ASR)
    y = cut(x, start, L + O, ASR)
    if name == 'campus':
        # A little distant student chatter over the quad.
        c = filt(filt(fs(366097, sr=ASR), 'highpass', 150, sr=ASR), 'lowpass', 4000, sr=ASR)
        c = cut(c, steadiest(c, L + O, ASR), L + O, ASR)
        y = y / (np.sqrt((y ** 2).mean()) + 1e-9) + 0.45 * c / (np.sqrt((c ** 2).mean()) + 1e-9)
    if name == 'dorm':
        # Faint hallway murmur through the wall.
        c = filt(filt(fs(138118, sr=ASR), 'highpass', 150, sr=ASR), 'lowpass', 700, 4, sr=ASR)
        c = cut(c, steadiest(c, L + O, ASR), L + O, ASR)
        y = y / (np.sqrt((y ** 2).mean()) + 1e-9) + 0.5 * c / (np.sqrt((c ** 2).mean()) + 1e-9)
    y = tame(y, ASR)
    y = loopify(y, O, ASR)
    y = normalize(y, -24, ASR, ceiling=0.6)
    encode(y, f'ambience/{name}', 2, ASR)
    return name

# ---------------------------------------------------------------- voice

VOICES = {
    'surprise-high': 509883, 'surprise-low': 436108,
    'laugh-high': 344001, 'laugh-low': 166141,
    'hesitate-high': 170768, 'hesitate-low': 170779,
    'excited-high': 572603, 'excited-low': 801291,
    'disappointed-high': 377736, 'disappointed-low': 275055,
}

def build_voice(item):
    name, sid = item
    x = fs(sid, mono=True)
    x = filt(filt(x, 'highpass', 110), 'lowpass', 11000)
    from scipy.ndimage import uniform_filter1d
    env = np.sqrt(np.maximum(uniform_filter1d(x[:, 0] ** 2, int(SR * 0.02)), 0))
    idx = np.where(env > env.max() * 0.08)[0]
    x = x[max(0, idx[0] - int(SR * 0.03)):idx[-1] + int(SR * 0.08)]
    x = fade(x[:int(1.5 * SR)], 0.015, 0.12)
    x = normalize(x, -20, short=True, ceiling=0.7)
    encode(x, f'voice/{name}', 4)
    return name

# ---------------------------------------------------------------- sfx

UI = 'interface-sounds/kenney_interfaceSounds/Audio/'
RPG = '50-rpg-sound-effects/RPGsounds_Kenney/OGG/'
KB = 'keyboard-soundpack-1-typing-and-single-keystrokes/unicae_games_keyboard_soundpack_1_0/'
PAPER = 'various-paper-sound-effects/sounds_6/WAV/'
BOOK = 'book-flip-sounds/BookFlip_SFX/'

def sfx_set():
    S = {}
    m = lambda p: trim(load(p, mono=True))

    S['click-1'] = (m(UI + 'toggle_001.ogg'), -25)
    S['click-2'] = (m(UI + 'toggle_002.ogg'), -25)
    S['choice'] = (m(UI + 'select_003.ogg'), -22)
    S['menu-open'] = (m(UI + 'maximize_003.ogg'), -23)
    S['menu-close'] = (m(UI + 'minimize_003.ogg'), -23)

    S['notify'] = (verb(seq([(0, bell(84, 0.7, 0.8)), (0.11, bell(91, 0.9, 0.7))]), 0.15), -21)
    S['message-in'] = (verb(seq([(0, marimba(79, 0.35)), (0.08, marimba(84, 0.45, 0.9))]), 0.12), -21)
    S['message-out'] = (verb(seq([(0, whoosh(0.18, 800, 4000, 0.5)), (0.06, marimba(86, 0.3, 0.7))]), 0.1), -22)
    ring = []
    for k in range(2):
        ring += arp(marimba, [76, 83, 80, 83], k * 0.9, 0.12, 0.4, 0.8)
    S['call'] = (verb(seq(ring), 0.15), -21)
    S['call-out'] = (seq([(0, beep(440, 0.5, 0.5) + beep(480, 0.5, 0.5)), (0.8, beep(440, 0.5, 0.5) + beep(480, 0.5, 0.5))]), -24)

    S['achievement'] = (verb(seq(arp(bell, [72, 76, 79, 84], 0, 0.08, 1.0, 0.6) + chord(epiano, [60, 67, 72, 76], 0.32, 1.6, 0.5))), -19)

    S['typing'] = (fade(cut(trim(load(KB + 'Human Typing/human_vel-003.wav', True)), 0.3, 1.3), 0.01, 0.25), -23)
    S['typing-fast'] = (fade(cut(trim(load(KB + 'Generated Typing/generated-006_faster.wav', True)), 0.5, 1.3), 0.01, 0.25), -23)
    S['writing'] = (fade(filt(m('pencil-sounds/pencil/flac/pencil_write.flac'), 'highpass', 200), 0.01, 0.15), -23)
    S['paper-1'] = (m(BOOK + 'BookFlip2.wav'), -23)
    S['paper-2'] = (m(BOOK + 'BookFlip4.wav'), -23)
    S['book-open'] = (mix((level(m(RPG + 'bookOpen.ogg')), 0, 1), (level(m(BOOK + 'BookFlip2.wav')), 0.18, 0.6)), -22)
    S['exam'] = (mix((level(m(PAPER + 'Paper Sound - 1.wav')), 0, 1), (level(m(PAPER + 'Paper Sound - 3.wav')), 0.35, 0.9),
                     (level(m(PAPER + 'Paper Sound - 2.wav')), 0.8, 0.7)), -22)

    roll = [(i * 0.07, tick(0.3 + i * 0.08)) for i in range(7)]
    S['grade-reveal'] = (verb(seq(roll + [(0.5, bell(79, 1.0, 0.6)), (0.5, epiano(67, 1.0, 0.5)), (0.5, epiano(74, 1.0, 0.4))])), -20)
    S['grade-good'] = (verb(seq(arp(marimba, [67, 72, 76, 79], 0, 0.07, 0.5) + chord(epiano, [60, 64, 67, 72], 0.28, 1.3, 0.45) + [(0.3, bell(91, 1.0, 0.25))])), -20)
    S['grade-bad'] = (verb(seq(arp(pluck, [64, 63, 62], 0, 0.16, 0.5, 0.8) + chord(epiano, [50, 53, 56], 0.48, 1.3, 0.5))), -20)

    # Absence: a muffled classroom bell heard from outside, then a door closing.
    bell_far = filt(verb(seq([(0, bell(76, 1.2, 0.7)), (0.35, bell(72, 1.4, 0.6))]), 0.4), 'lowpass', 1400)
    S['absence'] = (mix((level(bell_far), 0, 0.8), (level(m(RPG + 'doorClose_2.ogg')), 0.7, 0.8)), -22)

    laugh = trim(load('group-giggling/*.ogg', True))
    S['laugh'] = (fade(filt(laugh, 'highpass', 150)[:int(1.8 * SR)], 0.02, 0.5), -23)
    S['door'] = (fade(trim(fs(15419, True))[:int(1.4 * SR)], 0.005, 0.2), -22)
    steps = [m(RPG + f'footstep0{i}.ogg') for i in (1, 3, 5)]
    S['footsteps'] = (mix(*[(level(s), i * 0.32, 1 - i * 0.15) for i, s in enumerate(steps)]), -23)
    S['glass'] = (fade(trim(fs(426596, True))[:int(1.2 * SR)], 0.002, 0.3), -23)
    cheer = fade(filt(trim(fs(353923)), 'highpass', 150)[:int(1.8 * SR)], 0.05, 0.7)
    S['party-in'] = (mix((level(cheer), 0.15, 1), (level(seq([(0, whoosh(0.5, 200, 2500))])), 0, 0.4)), -21)

    S['bond'] = (verb(seq(arp(epiano, [65, 69, 72, 76], 0, 0.09, 1.2, 0.6) + chord(pad, [53, 60, 64], 0.1, 1.4, 0.5))), -20)
    S['awkward'] = (verb(seq([(0, pluck(67, 0.3)), (0.28, pluck(66, 0.35, 0.8)), (0.7, pluck(66, 0.2, 0.4))]), 0.12), -21)
    S['rejection'] = (verb(seq([(0, epiano(69, 0.6, 0.7)), (0.22, epiano(65, 0.7, 0.7)), (0.44, epiano(62, 1.2, 0.7)), (0.44, epiano(50, 1.2, 0.4))])), -20)
    S['rift'] = (verb(seq(chord(pad, [50, 53, 57], 0, 1.8, 0.7) + [(0, epiano(74, 1.0, 0.5)), (0.35, epiano(70, 1.0, 0.5)), (0.7, epiano(69, 1.4, 0.5))]), 0.3), -20)
    S['reconcile'] = (verb(seq(chord(epiano, [57, 60, 64], 0, 0.8, 0.45) + chord(epiano, [60, 64, 67, 72], 0.4, 1.5, 0.45, 0.03) + [(0.55, bell(84, 1.0, 0.25))])), -20)

    S['news'] = (verb(seq([(0, epiano(72, 0.5, 0.7)), (0.12, epiano(72, 0.5, 0.6)), (0.3, epiano(78, 1.2, 0.7)), (0.3, pad(54, 1.2, 0.6, 0.05)), (0.3, pad(61, 1.2, 0.5, 0.05))])), -20)

    applause = load('applause-in-a-large-hall-or-church/*.wav')
    applause = fade(cut(applause, steadiest(applause, 3.5), 3.5), 0.3, 1.5)
    fanfare = verb(seq(chord(brass, [60, 64, 67], 0, 0.25, 0.6) + chord(brass, [60, 64, 67], 0.3, 0.25, 0.6) + chord(brass, [65, 69, 72], 0.6, 0.4, 0.6)
                       + chord(brass, [60, 67, 72, 76], 1.05, 1.6, 0.6) + [(1.05, bell(84, 1.6, 0.4))]), 0.3)
    S['graduation'] = (mix((level(fanfare), 0, 1), (level(applause), 0.9, 0.55)), -18)

    S['job-offer'] = (verb(seq(arp(pluck, [60, 64, 67], 0, 0.1, 0.5) + chord(brass, [60, 64, 67, 72], 0.32, 1.0, 0.5) + [(0.32, bell(88, 1.2, 0.3))])), -19)
    coins = level(m(RPG + 'handleCoins.ogg'))
    S['money-gain'] = (mix((coins, 0, 0.8), (level(verb(seq([(0, bell(88, 0.6, 0.6)), (0.08, bell(93, 0.9, 0.6))]), 0.12)), 0.05, 0.8)), -20)
    S['money-loss'] = (mix((level(m(RPG + 'handleCoins2.ogg')), 0, 0.6), (level(verb(seq([(0, marimba(72, 0.4)), (0.12, marimba(67, 0.4)), (0.24, marimba(60, 0.6))]))), 0.05, 0.9)), -20)

    crash = fade(filt(trim(fs(237375)), 'highpass', 60)[:int(2.0 * SR)], 0.002, 0.8)
    S['accident'] = (mix((level(crash), 0, 1), (level(seq([(0, thump(0.8, 90, 40))])), 0, 0.5)), -19)

    monitor = seq([(0, beep(880, 0.1, 0.5)), (0.75, beep(880, 0.1, 0.5)), (1.5, beep(880, 0.1, 0.4))])
    S['hospital'] = (mix((level(verb(monitor, 0.3)), 0, 0.8), (level(fade(filt(load('heartbeat-sounds/*.wav'), 'highpass', 50), 0.01, 0.3)), 0, 0.5)), -22)

    S['milestone'] = (verb(seq([(0, whoosh(0.6, 300, 4000, 0.3))] + chord(pad, [48, 55, 60, 64, 67], 0.4, 2.2, 0.6)
                               + arp(bell, [72, 76, 79, 84, 88], 0.45, 0.09, 1.4, 0.45) + chord(brass, [60, 64, 67, 72], 0.9, 1.4, 0.4)), 0.3), -18)

    S['positive-1'] = (verb(seq(arp(marimba, [72, 76, 79], 0, 0.07, 0.5, 0.8)), 0.15), -21)
    S['positive-2'] = (verb(seq(arp(pluck, [74, 78, 81], 0, 0.07, 0.6, 0.8)), 0.15), -21)
    S['negative-1'] = (verb(seq(arp(marimba, [67, 63, 60], 0, 0.1, 0.5, 0.8)), 0.15), -21)
    S['negative-2'] = (verb(seq(arp(pluck, [65, 61], 0, 0.14, 0.7, 0.8) + [(0.14, epiano(53, 0.8, 0.4))]), 0.15), -21)
    S['unexpected'] = (verb(seq([(0, slide(60, 72, 0.18, 0.5)), (0.18, marimba(78, 0.5)), (0.18, marimba(84, 0.5, 0.6))])), -20)
    S['dramatic'] = (verb(seq([(0, thump(1.0, 100, 42, 0.8))] + chord(brass, [45, 52, 57, 60], 0, 1.4, 0.6) + chord(pad, [45, 52, 57], 0.05, 1.8, 0.6)), 0.3), -19)
    S['comic-fail'] = (verb(seq([(0, slide(67, 66, 0.22, 0.5)), (0.24, slide(66, 65, 0.22, 0.5)), (0.48, slide(65, 58, 0.7, 0.5, 0.4))]), 0.12), -21)
    S['rare'] = (verb(seq(arp(bell, [84, 88, 91, 95, 96], 0, 0.06, 1.0, 0.4) + chord(pad, [60, 67, 71, 74], 0, 1.5, 0.5)), 0.3), -20)
    return S

def choice_sfx_set():
    """Short effects tied to choices and their results."""
    S = {}
    m = lambda p: trim(load(p, mono=True))
    clip = lambda x, d, fin=0.01, fout=0.4: fade(x[:int(d * SR)], fin, fout)

    keys = fade(cut(trim(load(KB + 'Generated Typing/generated-005_fast.wav', True)), 0.2, 1.2), 0.01, 0.3)
    pencil = filt(m('pencil-sounds/pencil/flac/pencil_write.flac'), 'highpass', 250)
    S['study-rush'] = (mix((level(keys), 0, 0.8), (level(clip(pencil, 0.9, 0.01, 0.2)), 0.25, 0.7), (level(m(BOOK + 'BookFlip4.wav')), 1.0, 0.5)), -23)

    sigh = clip(filt(trim(fs(215380, True)), 'highpass', 120), 1.4, 0.02, 0.5)
    S['exhale'] = (mix((level(sigh), 0, 1), (level(verb(seq(chord(pad, [48, 55], 0, 1.3, 0.5, 0.3)))), 0.1, 0.25)), -24)

    small = clip(filt(trim(fs(462362)), 'highpass', 150), 1.6, 0.05, 0.7)
    woo = clip(filt(trim(fs(557125, True)), 'highpass', 150), 1.0, 0.01, 0.3)
    S['cheer'] = (mix((level(small), 0, 0.9), (level(woo), 0.05, 0.6),
                      (level(verb(seq(arp(marimba, [72, 76, 79, 84], 0, 0.06, 0.5)))), 0, 0.5)), -21)

    S['award'] = (verb(seq(chord(brass, [62, 66, 69], 0, 0.2, 0.5) + chord(brass, [62, 66, 69, 74], 0.25, 1.0, 0.5)
                           + arp(bell, [86, 90, 93], 0.3, 0.07, 0.9, 0.3))), -20)

    S['invite'] = (verb(seq([(0, pluck(74, 0.5)), (0.1, pluck(78, 0.5)), (0.2, pluck(81, 0.8)), (0.2, epiano(66, 0.9, 0.4))]), 0.15), -21)
    buzz = clip(filt(trim(fs(175416, True)), 'highpass', 80), 0.5, 0.01, 0.15)
    S['interview-invite'] = (mix((level(buzz), 0, 0.5), (level(verb(seq([(0, bell(79, 0.6, 0.7)), (0.1, bell(83, 0.6, 0.7)), (0.2, bell(86, 1.0, 0.7)), (0.2, epiano(67, 1.0, 0.4))]), 0.15)), 0.2, 1)), -21)

    S['career-reject'] = (verb(seq([(0, marimba(69, 0.4, 0.8)), (0.18, marimba(68, 0.4, 0.7))] + chord(epiano, [53, 57, 60], 0.4, 1.1, 0.45) + [(0.4, pluck(65, 0.6, 0.6))])), -21)

    coin = clip(trim(fs(162192, True)), 0.8, 0.005, 0.3)
    S['big-spend'] = (mix((level(coin), 0, 0.7), (level(verb(seq([(0, slide(72, 55, 0.5, 0.4)), (0.45, thump(0.5, 100, 50, 0.6))] + chord(epiano, [45, 52], 0.45, 0.9, 0.5)))), 0.1, 0.9)), -20)

    S['discovery'] = (verb(seq([(0, whoosh(0.4, 500, 5000, 0.3))] + arp(bell, [76, 83, 88], 0.25, 0.1, 1.0, 0.5) + chord(pad, [64, 71, 76], 0.25, 1.1, 0.5)), 0.25), -21)

    S['handshake'] = (mix((level(m(PAPER + 'Paper Sound - 2.wav')), 0, 0.7), (level(verb(seq([(0, marimba(67, 0.4, 0.7)), (0.12, marimba(72, 0.6, 0.7))]), 0.12)), 0.15, 0.8)), -22)

    hall = load('applause-in-a-large-hall-or-church/*.wav')
    S['applause'] = (mix((level(fade(cut(hall, steadiest(hall, 3.0) + 1.0, 2.6), 0.25, 1.2)), 0, 1), (level(small), 0.1, 0.5)), -20)

    S['ending-cue'] = (verb(seq(chord(pad, [48, 55, 60, 64], 0, 2.6, 0.6) + arp(epiano, [72, 76, 79, 84], 0.1, 0.18, 1.6, 0.5)
                                + chord(brass, [60, 64, 67, 72], 0.85, 1.6, 0.35) + [(0.85, bell(96, 1.4, 0.2))]), 0.3), -19)
    return S

def build_sfx(table=None):
    for name, (x, target) in (table or sfx_set()).items():
        x = filt(x, 'highpass', 45)
        x = trim(x, -44)
        x = fade(x, 0.002, min(0.25, len(x) / SR * 0.3))
        x = normalize(x, target, short=True, ceiling=0.75)
        encode(x, f'sfx/{name}', 4)
        print('sfx', name, f'{len(x) / SR:.2f}s', flush=True)

def report():
    rows = {}
    for p in sorted(glob.glob(os.path.join(OUT, '*', '*.ogg'))):
        x, sr = sf.read(p, always_2d=True)
        kind = os.path.basename(os.path.dirname(p))
        lv = loudness(x, sr) if kind in ('music', 'ambience') else momentary(x, sr)
        rows[os.path.relpath(p, OUT).replace('\\', '/')] = dict(sec=round(len(x) / sr, 2), kb=round(os.path.getsize(p) / 1024),
                                                                 level=round(float(lv), 1), peak=round(float(20 * np.log10(np.abs(x).max() + 1e-9)), 1))
    json.dump(rows, open(os.path.join(SRC, 'report.json'), 'w'), indent=1)

if __name__ == '__main__':
    kinds = sys.argv[2:] or ['music', 'ambience', 'voice', 'sfx']
    with ProcessPoolExecutor(6) as ex:
        for kind, fn, table in (('music', build_music, MUSIC), ('ambience', build_ambience, AMBIENCE), ('voice', build_voice, VOICES)):
            if kind in kinds:
                for n in ex.map(fn, table.items()):
                    print(kind, n, flush=True)
    for kind in kinds:
        if kind in MUSIC:
            print('music', build_music((kind, MUSIC[kind])), flush=True)
    if 'sfx' in kinds:
        build_sfx()
    if 'sfx' in kinds or 'choice-sfx' in kinds:
        build_sfx(choice_sfx_set())
    report()
