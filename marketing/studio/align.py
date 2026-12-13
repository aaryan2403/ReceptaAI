#!/usr/bin/env python3
"""Find where each line of a two-voice dialog starts, from one multi-speaker TTS file.

The caller and Recepta use voices with different pitch, and lines strictly alternate speakers.
1. Frame the audio (30 ms), mark speech by energy, estimate pitch by autocorrelation.
2. Silence gaps between speech are boundary candidates.
3. Dynamic programming picks n-1 gaps so that each segment's pitch best matches its speaker,
   with a small penalty for straying from the text-length estimate.
Usage: align.py <wav> <scenario.json>  -> prints JSON {"starts": [...], "duration": s, "method": "pitch-dp"}
"""
import json, sys, wave
import numpy as np

wav_path, scen_path = sys.argv[1], sys.argv[2]
scen = json.load(open(scen_path))
lines = scen["dialog"]
n = len(lines)

with wave.open(wav_path) as w:
    sr = w.getframerate()
    x = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32) / 32768
dur = len(x) / sr
hop = int(sr * 0.03)
frames = [x[i:i + hop * 2] for i in range(0, len(x) - hop * 2, hop)]
times = np.array([i * hop / sr for i in range(len(frames))])
energy = np.array([np.sqrt(np.mean(f ** 2)) for f in frames])
speech = energy > max(0.01, np.percentile(energy, 30) * 1.5)

def pitch(f):
    f = f - f.mean()
    if np.max(np.abs(f)) < 1e-3:
        return 0.0
    ac = np.correlate(f, f, mode="full")[len(f) - 1:]
    lo, hi = int(sr / 400), int(sr / 70)
    seg = ac[lo:hi]
    k = int(np.argmax(seg)) + lo
    return sr / k if ac[k] > 0.3 * ac[0] else 0.0

p = np.array([pitch(f) if s else 0.0 for f, s in zip(frames, speech)])
voiced = p > 0
# Two pitch clusters (1-D k-means).
vals = p[voiced]
c = np.percentile(vals, [25, 75])
for _ in range(20):
    lab = np.abs(vals[:, None] - c[None, :]).argmin(1)
    c = np.array([vals[lab == k].mean() if np.any(lab == k) else c[k] for k in range(2)])
low_is_caller = True  # default voices: Puck (caller, lower) / Kore (Recepta, higher)
first = lines[0]["speaker"]
# +1 if the frame looks like the first speaker, -1 if like the second, 0 unvoiced
first_is_low = (first == "Caller") == low_is_caller
lowness = np.where(voiced, np.where(np.abs(p - c.min()) < np.abs(p - c.max()), 1, -1), 0)
score_first = lowness if first_is_low else -lowness
cum = np.concatenate([[0], np.cumsum(score_first)])

# Silence gaps (runs of non-speech >= 0.15 s) as candidates; boundary = end of gap.
gaps = []
i = 0
while i < len(speech):
    if not speech[i]:
        j = i
        while j < len(speech) and not speech[j]:
            j += 1
        if (j - i) * hop / sr >= 0.15 and i > 0 and j < len(speech):
            gaps.append((i, j))
        i = j
    else:
        i += 1
m = len(gaps)
lens = np.array([len(l["text"]) + 8 for l in lines], float)
expected = np.cumsum(lens)[:-1] / lens.sum() * dur

def seg_score(a, b, k):  # frames a..b assigned to line k
    s = cum[b] - cum[a]
    return s if k % 2 == 0 else -s

if m < n - 1:
    starts = [0.0] + list(expected)
    method = "proportional"
else:
    INF = -1e18
    D = np.full((n - 1, m), INF); P = np.full((n - 1, m), -1, int)
    for j in range(m):
        D[0, j] = seg_score(0, gaps[j][0], 0) - 3 * abs(times[gaps[j][1]] - expected[0])
    for k in range(1, n - 1):
        for j in range(k, m):
            for q in range(k - 1, j):
                v = D[k - 1, q] + seg_score(gaps[q][1], gaps[j][0], k) - 3 * abs(times[gaps[j][1]] - expected[k])
                if v > D[k, j]:
                    D[k, j] = v; P[k, j] = q
    best_j = int(np.argmax([D[n - 2, j] + seg_score(gaps[j][1], len(frames), n - 1) if D[n - 2, j] > INF else INF for j in range(m)]))
    pick = [best_j]
    for k in range(n - 2, 0, -1):
        pick.insert(0, int(P[k, pick[0]]))
    starts = [0.0] + [max(0.0, times[gaps[j][1]] - 0.05) for j in pick]
    method = "pitch-dp"

print(json.dumps({"duration": round(dur, 3), "method": method, "starts": [round(float(s), 3) for s in starts],
                  "pitch_centres": [round(float(v), 1) for v in sorted(c)]}))
