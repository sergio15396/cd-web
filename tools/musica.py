# Pista synthwave original generada por síntesis (sin muestras ni material ajeno): libre de derechos.
import numpy as np
from scipy.signal import butter, sosfilt, fftconvolve
SR = 44100
BPM = 100
BEAT = 60 / BPM
BAR = 4 * BEAT
BARS = 32
N = int(BARS * BAR * SR)
TAIL = int(4 * SR)
L = N + TAIL
rng = np.random.default_rng(7)

def mtof(m): return 440 * 2 ** ((m - 69) / 12)
def lp(x, f, o=2): return sosfilt(butter(o, f, 'low', fs=SR, output='sos'), x)
def hp(x, f, o=2): return sosfilt(butter(o, f, 'high', fs=SR, output='sos'), x)
def bp(x, a, b): return sosfilt(butter(2, [a, b], 'band', fs=SR, output='sos'), x)
def saw(f, n, ph=0.0):
    t = np.arange(n) / SR
    return 2 * ((t * f + ph) % 1) - 1
def pulse(f, n, w=0.35):
    t = np.arange(n) / SR
    return np.where((t * f) % 1 < w, 1.0, -1.0)
def env(n, a, d, s, r_len):
    e = np.ones(n) * s
    na, nd = int(a * SR), int(d * SR)
    na = min(na, n); e[:na] = np.linspace(0, 1, na, endpoint=False) if na else e[:na]
    nd = min(nd, n - na); e[na:na + nd] = np.linspace(1, s, nd) if nd else e[na:na+nd]
    nr = min(int(r_len * SR), n)
    if nr: e[-nr:] *= np.linspace(1, 0, nr)
    return e
def add(buf, start, sig):
    i = int(start * SR)
    if i >= len(buf): return
    sig = sig[: len(buf) - i]
    buf[i:i + len(sig)] += sig

CH = ['Am', 'F', 'C', 'G', 'Am', 'F', 'G', 'E']
PAD = {'Am': [57, 60, 64, 69], 'F': [57, 60, 65, 69], 'C': [55, 60, 64, 67], 'G': [55, 59, 62, 67], 'E': [56, 59, 64, 68]}
BASS = {'Am': 45, 'F': 41, 'C': 36, 'G': 43, 'E': 40}
MEL = [
    [(0, 1.5, 76), (1.5, .5, 74), (2, 1, 72), (3, 1, 69)],
    [(0, 1.5, 72), (1.5, .5, 74), (2, 2, 76)],
    [(0, 1, 79), (1, 1, 76), (2, 1.5, 74), (3.5, .5, 72)],
    [(0, 3, 74), (3, 1, 71)],
    [(0, 1.5, 76), (1.5, .5, 74), (2, 1, 72), (3, 1, 76)],
    [(0, 2, 81), (2, 1, 79), (3, 1, 77)],
    [(0, 1.5, 79), (1.5, .5, 76), (2, 2, 74)],
    [(0, 2, 76), (2, 1, 80), (3, 1, 83)],
]

padL, padR = np.zeros(L), np.zeros(L)
bass, arp, lead = np.zeros(L), np.zeros(L), np.zeros(L)
kick, snare, hats = np.zeros(L), np.zeros(L), np.zeros(L)
duck = np.ones(L)

for b in range(BARS):
    sec = b // 8            # 0 A, 1 B, 2 A2, 3 B2
    full = sec in (1, 3)
    c = CH[b % 8]
    t0 = b * BAR
    # Pad: sierras desafinadas, ataque lento
    n = int((BAR + 0.6) * SR)
    e = env(n, 0.45, 0.6, 0.8, 0.6)
    for k, m in enumerate(PAD[c]):
        f = mtof(m)
        add(padL, t0, saw(f * 2 ** (-7 / 1200), n, rng.random()) * e * 0.06)
        add(padR, t0, saw(f * 2 ** (7 / 1200), n, rng.random()) * e * 0.06)
    # Bajo: corcheas, raíz y octava
    for i in range(8):
        m = BASS[c] + (12 if i % 2 else 0)
        nn = int(BEAT / 2 * SR)
        e = env(nn, 0.004, 0.22, 0.25, 0.03)
        add(bass, t0 + i * BEAT / 2, (saw(mtof(m), nn) * 0.7 + pulse(mtof(m) / 2, nn, 0.5) * 0.3) * e * 0.32)
    # Arpegio: semicorcheas
    tones = PAD[c]
    pat = [0, 1, 2, 3, 1, 2, 3, 2]
    for i in range(16):
        m = tones[pat[i % 8]] + 12 + (12 if (sec == 2 and i % 8 == 3) else 0)
        nn = int(BEAT / 4 * SR * 1.6)
        e = env(nn, 0.003, 0.14, 0.0, 0.02)
        add(arp, t0 + i * BEAT / 4, pulse(mtof(m), nn, 0.3) * e * (0.08 if sec == 0 else 0.1))
    # Batería
    for q in range(4):
        tb = t0 + q * BEAT
        if full or q in (0, 2):
            nn = int(0.42 * SR); t = np.arange(nn) / SR
            f = 45 + 85 * np.exp(-t * 28)
            k_sig = np.sin(2 * np.pi * np.cumsum(f) / SR) * np.exp(-t * 7.5)
            add(kick, tb, k_sig * 0.85)
            i0 = int(tb * SR); dl = min(int(0.32 * SR), L - i0)
            if dl > 0: duck[i0:i0 + dl] = np.minimum(duck[i0:i0 + dl], 1 - 0.55 * np.exp(-np.arange(dl) / SR * 9))
        if q in (1, 3) and (full or sec == 2):
            nn = int(0.3 * SR); t = np.arange(nn) / SR
            s_sig = bp(rng.standard_normal(nn), 900, 7000) * np.exp(-t * 16) * 0.5 + np.sin(2 * np.pi * 185 * t) * np.exp(-t * 30) * 0.35
            add(snare, tb, s_sig * 0.55)
        for h in (0.5,) if not full else (0.0, 0.5):
            nn = int(0.06 * SR); t = np.arange(nn) / SR
            add(hats, tb + h * BEAT, hp(rng.standard_normal(nn), 8000) * np.exp(-t * 70) * (0.12 if h else 0.06))
    # Melodía principal en las secciones B
    if full:
        for st, du, m in MEL[b % 8]:
            nn = int((du * BEAT + 0.25) * SR); t = np.arange(nn) / SR
            vib = 1 + 0.004 * np.sin(2 * np.pi * 5.5 * t) * np.clip(t * 3, 0, 1)
            ph = np.cumsum(mtof(m) * vib) / SR
            sig = (2 * (ph % 1) - 1) * 0.55 + np.sin(2 * np.pi * ph) * 0.45
            add(lead, t0 + st * BEAT, sig * env(nn, 0.02, 0.2, 0.75, 0.22) * 0.13)

padL, padR = lp(padL, 1600) * duck, lp(padR, 1600) * duck
bass = lp(bass, 520) * (0.6 + 0.4 * duck)
arp = lp(arp, 3200)
lead = lp(lead, 2800)

def delay(x, sec, fb, mix):
    d = int(sec * SR); y = x.copy()
    for k in range(1, 6):
        y[d * k:] += x[:-d * k] * (fb ** k) if d * k < len(x) else 0
    return x * (1 - mix) + y * mix
arpL = delay(arp, BEAT * 0.75, 0.38, 0.5)
arpR = delay(arp, BEAT * 0.5, 0.38, 0.5)
leadL = delay(lead, BEAT * 0.75, 0.3, 0.35)
leadR = delay(lead, BEAT * 0.5, 0.3, 0.35)

# Reverberación por convolución con ruido que decae
nIR = int(2.6 * SR); tIR = np.arange(nIR) / SR
irL = rng.standard_normal(nIR) * np.exp(-tIR * 2.4); irR = rng.standard_normal(nIR) * np.exp(-tIR * 2.4)
irL, irR = lp(irL, 5000) / 30, lp(irR, 5000) / 30
send = padL * 0.5 + padR * 0.5 + arp * 0.6 + lead * 0.8 + snare * 0.6
revL = fftconvolve(send, irL)[:L]; revR = fftconvolve(send, irR)[:L]

drums = kick + snare + hats
left = padL + bass + arpL * 0.9 + arpR * 0.3 + leadL + drums + revL * 0.5
right = padR + bass + arpR * 0.9 + arpL * 0.3 + leadR + drums + revR * 0.5
mix = np.stack([left, right], 1)
mix[:TAIL] += mix[N:N + TAIL]   # la cola del final entra en el principio: bucle sin corte
mix = mix[:N]
mix = hp(mix.T, 30).T
mix = np.tanh(mix * 1.1)
mix /= np.abs(mix).max() / 0.89
from scipy.io import wavfile
wavfile.write('/tmp/cd-theme.wav', SR, (mix * 32767).astype(np.int16))
print('ok', N / SR)
