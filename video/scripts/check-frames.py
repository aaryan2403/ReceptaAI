# Flags frames that drop to near-black between two lit neighbours (a dropped WebGL frame).
import subprocess, sys
path = sys.argv[1]
w, h = 96, 54
raw = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", path, "-vf", f"scale={w}:{h},format=gray", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
n = w * h
vals = [sum(raw[i * n:(i + 1) * n]) / n for i in range(len(raw) // n)]
bad = [i for i in range(1, len(vals) - 1) if min(vals[i - 1], vals[i + 1]) > 3 and vals[i] < 0.6 * min(vals[i - 1], vals[i + 1])]
print(f"{path}: {len(vals)} frames, suspicious: {bad}")
sys.exit(1 if bad else 0)
