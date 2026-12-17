"""Anime fight studio pipeline for Google Colab (free T4) + ComfyUI + Wan 2.2 TI2V-5B GGUF.

Everything here is character-agnostic: the fighters are whatever the user types
into the notebook form (and optional reference images they upload).

Stages
  1. reference art      -> single-frame Wan generations of each fighter (for review)
  2. keyframes          -> one start frame per storyboard shot (or the user's own image)
  3. shots              -> image-to-video per shot, auto-QC, re-roll defective ones
  4. sound effects      -> procedurally synthesised WAVs (no downloads, no licences)
  5. assembly           -> Remotion composition (camera moves, impact frames, dust,
                           lightning, speed lines, SFX) rendered to MP4
"""
from __future__ import annotations

import glob
import json
import math
import os
import shutil
import subprocess
import time
import urllib.error
import urllib.request
import uuid
import wave
from dataclasses import dataclass, field, asdict

import numpy as np
from PIL import Image

# ----------------------------------------------------------------------------
# Config
# ----------------------------------------------------------------------------
FPS = 24  # Wan 2.2 TI2V-5B native frame rate


@dataclass
class StudioConfig:
    fighter_a: str
    fighter_b: str
    technique_a: str = ""
    technique_b: str = ""
    setting: str = "a ruined stone courtyard at dusk, cracked ground, drifting dust, distant mountains"
    style: str = (
        "Japanese 2D anime, cel shading, clean bold lineart, hand-drawn TV anime key animation, "
        "dynamic sakuga action, vivid flat colors, painted anime background, 2D animation"
    )
    negative: str = (
        "close-up, face close-up, extreme close-up, portrait, headshot, talking, open mouth speaking, "
        "text, subtitles, watermark, logo, signature, 3D render, CGI, photorealistic, photo, live action, "
        "blurry, low quality, jpeg artifacts, deformed, extra limbs, extra fingers, fused bodies, "
        "static, still image, slideshow, frozen, duplicate characters, crowd"
    )
    width: int = 832
    height: int = 480
    frames_per_shot: int = 73  # must be 4n+1; 73 frames ~= 3.04 s at 24 fps
    steps: int = 20
    cfg: float = 5.0
    shift: float = 8.0
    sampler: str = "uni_pc"
    scheduler: str = "simple"
    seed: int = 1234
    max_retries: int = 2
    keyframe_candidates: int = 2
    shot_mode: str = "keyframe_per_shot"  # or "chain"
    unet: str = "Wan2.2-TI2V-5B-Q8_0.gguf"
    clip: str = "umt5_xxl_fp8_e4m3fn_scaled.safetensors"
    vae: str = "wan2.2_vae.safetensors"
    work_dir: str = "/content/studio_work"
    comfy_dir: str = "/content/ComfyUI"
    comfy_url: str = "http://127.0.0.1:8188"
    output_fps: int = FPS
    output_width: int = 1280
    output_height: int = 720

    def validate(self):
        if not self.fighter_a.strip() or not self.fighter_b.strip():
            raise ValueError("Fill in FIGHTER_A and FIGHTER_B descriptions in the settings cell first.")
        if (self.frames_per_shot - 1) % 4:
            raise ValueError("frames_per_shot must be 4n+1 (e.g. 49, 73, 97, 121)")
        if self.width % 32 or self.height % 32:
            raise ValueError("width/height must be multiples of 32")
        if self.shot_mode not in ("keyframe_per_shot", "chain"):
            raise ValueError("shot_mode must be keyframe_per_shot or chain")


# ----------------------------------------------------------------------------
# Storyboard / choreography (5 shots x ~3 s = 15 s). {A}/{B} are filled in from
# the user's fighter descriptions; {TA}/{TB} with their technique descriptions.
# Cues are in seconds relative to the shot start; `fx` drives Remotion effects.
# ----------------------------------------------------------------------------
STORYBOARD = [
    {
        "id": "shot1_standoff",
        "camera": "wide establishing shot from behind and slightly above the first fighter, slow push-in",
        "keyframe": "rear three-quarter wide shot, full body, both fighters facing each other across {SETTING}, "
                    "first fighter in the foreground seen from behind: {A}; second fighter in the distance facing camera: {B}",
        "motion": "both fighters drop into fighting stances, clothes and hair blowing in the wind, dust swirling between them, "
                  "slow cinematic camera push-in, tense standoff",
        "cues": [{"t": 0.0, "sfx": "wind", "vol": 0.7}, {"t": 2.2, "sfx": "whoosh", "vol": 0.6}],
        "fx": {"camera": "push", "dust": True, "impacts": [], "lightning": [], "speedlines": False},
    },
    {
        "id": "shot2_dash_dodge",
        "camera": "side-profile tracking shot, full body, camera pans with the action",
        "keyframe": "side view, full body, both fighters in profile mid-stance in {SETTING}; left: {A}; right: {B}",
        "motion": "the right fighter dashes forward and throws a fast straight punch, the left fighter slips sideways to dodge "
                  "and answers with a quick counter strike, fast fluid martial arts, motion blur smears, camera tracks sideways",
        "cues": [{"t": 0.25, "sfx": "whoosh", "vol": 0.8}, {"t": 1.1, "sfx": "whoosh", "vol": 0.7},
                 {"t": 1.9, "sfx": "impact", "vol": 1.0}],
        "fx": {"camera": "pan_left", "dust": True, "impacts": [1.9], "lightning": [], "speedlines": True},
    },
    {
        "id": "shot3_exchange_blocks",
        "camera": "low-angle wide shot, full body, slight handheld shake",
        "keyframe": "low angle wide shot, full body, both fighters trading blows in {SETTING}; {A} versus {B}",
        "motion": "rapid close-quarters exchange: punches blocked with forearms, a high kick blocked, both fighters pushing back, "
                  "sparks and dust bursting at each block, fluid continuous martial arts animation",
        "cues": [{"t": 0.45, "sfx": "block", "vol": 0.9}, {"t": 1.05, "sfx": "block", "vol": 0.9},
                 {"t": 1.75, "sfx": "impact", "vol": 1.0}, {"t": 2.3, "sfx": "whoosh", "vol": 0.6}],
        "fx": {"camera": "shake", "dust": True, "impacts": [0.45, 1.05, 1.75], "lightning": [], "speedlines": False},
    },
    {
        "id": "shot4_counter",
        "camera": "rear shot over the second fighter's back, full body, camera pulls back",
        "keyframe": "rear view behind the second fighter, full body, the first fighter attacking toward camera in {SETTING}; "
                    "first fighter: {A}; second fighter seen from behind: {B}",
        "motion": "the first fighter launches a counterattack flurry {TA}, the second fighter guards and is driven backwards, "
                  "feet sliding and carving a dust trail across the ground, camera pulls back with the impact",
        "cues": [{"t": 0.3, "sfx": "charge", "vol": 0.7}, {"t": 0.9, "sfx": "impact", "vol": 1.0},
                 {"t": 1.3, "sfx": "impact", "vol": 0.9}, {"t": 1.7, "sfx": "slide", "vol": 0.8}],
        "fx": {"camera": "pull", "dust": True, "impacts": [0.9, 1.3], "lightning": [1.0], "speedlines": True},
    },
    {
        "id": "shot5_clash",
        "camera": "extreme wide aerial shot pulling up and away, full body figures",
        "keyframe": "extreme wide high-angle shot, both small full-body figures leaping at each other above {SETTING}; "
                    "{A} versus {B}",
        "motion": "both fighters leap and collide in mid-air, the second fighter unleashes {TB}, a huge shockwave of energy and "
                  "crackling lightning bursts outward, debris and dust explode across the ground, camera pulls up and away",
        "cues": [{"t": 0.2, "sfx": "charge", "vol": 0.8}, {"t": 1.2, "sfx": "big_impact", "vol": 1.0},
                 {"t": 1.25, "sfx": "lightning", "vol": 0.9}, {"t": 1.4, "sfx": "rumble", "vol": 0.9}],
        "fx": {"camera": "pull_up", "dust": True, "impacts": [1.2], "lightning": [1.2, 1.5], "speedlines": True},
    },
]


def _fill(text: str, cfg: StudioConfig) -> str:
    return (text.replace("{A}", cfg.fighter_a.strip())
                .replace("{B}", cfg.fighter_b.strip())
                .replace("{TA}", ("using " + cfg.technique_a.strip()) if cfg.technique_a.strip() else "of strikes")
                .replace("{TB}", cfg.technique_b.strip() or "a powerful energy strike")
                .replace("{SETTING}", cfg.setting.strip()))


def shot_prompts(shot: dict, cfg: StudioConfig) -> tuple[str, str]:
    """(keyframe_prompt, video_prompt) for a storyboard shot."""
    key = f"{_fill(shot['keyframe'], cfg)}. {shot['camera']}. {cfg.style}"
    vid = f"{_fill(shot['motion'], cfg)}. {shot['camera']}. Characters: {_fill('{A}; {B}', cfg)}. {cfg.style}"
    return key, vid


def reference_prompt(desc: str, cfg: StudioConfig) -> str:
    return (f"anime character reference sheet, single character, full body standing pose, three-quarter view, head to toe "
            f"visible, plain light grey background, {desc.strip()}. {cfg.style}")


# ----------------------------------------------------------------------------
# ComfyUI workflow + client
# ----------------------------------------------------------------------------
def build_graph(cfg: StudioConfig, prompt: str, length: int, seed: int, prefix: str,
                start_image: str | None = None) -> dict:
    """API-format ComfyUI graph for Wan 2.2 TI2V-5B (GGUF). length=1 gives a still image."""
    g = {
        "1": {"class_type": "UnetLoaderGGUF", "inputs": {"unet_name": cfg.unet}},
        "2": {"class_type": "ModelSamplingSD3", "inputs": {"model": ["1", 0], "shift": cfg.shift}},
        "3": {"class_type": "CLIPLoader", "inputs": {"clip_name": cfg.clip, "type": "wan", "device": "default"}},
        "4": {"class_type": "VAELoader", "inputs": {"vae_name": cfg.vae}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["3", 0]}},
        "6": {"class_type": "CLIPTextEncode", "inputs": {"text": cfg.negative, "clip": ["3", 0]}},
        "8": {"class_type": "Wan22ImageToVideoLatent",
              "inputs": {"vae": ["4", 0], "width": cfg.width, "height": cfg.height, "length": length, "batch_size": 1}},
        "9": {"class_type": "KSampler",
              "inputs": {"model": ["2", 0], "seed": int(seed), "steps": cfg.steps, "cfg": cfg.cfg,
                         "sampler_name": cfg.sampler, "scheduler": cfg.scheduler, "positive": ["5", 0],
                         "negative": ["6", 0], "latent_image": ["8", 0], "denoise": 1.0}},
        "10": {"class_type": "VAEDecode", "inputs": {"samples": ["9", 0], "vae": ["4", 0]}},
        "11": {"class_type": "SaveImage", "inputs": {"images": ["10", 0], "filename_prefix": prefix}},
    }
    if start_image:
        g["7"] = {"class_type": "LoadImage", "inputs": {"image": start_image}}
        g["8"]["inputs"]["start_image"] = ["7", 0]
    return g


class ComfyError(RuntimeError):
    pass


class ComfyClient:
    def __init__(self, url: str, comfy_dir: str):
        self.url = url.rstrip("/")
        self.comfy_dir = comfy_dir
        self.client_id = uuid.uuid4().hex

    def _req(self, path, data=None, timeout=60):
        req = urllib.request.Request(self.url + path, data=json.dumps(data).encode() if data is not None else None,
                                     headers={"Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as r:
                return json.loads(r.read() or b"{}")
        except urllib.error.HTTPError as e:
            raise ComfyError(f"{path}: HTTP {e.code}: {e.read().decode(errors='replace')[:2000]}") from e

    def wait_ready(self, timeout=600):
        t0 = time.time()
        while time.time() - t0 < timeout:
            try:
                self._req("/system_stats", timeout=5)
                return True
            except Exception:
                time.sleep(3)
        raise ComfyError("ComfyUI did not start; see /content/comfyui.log")

    def put_input_image(self, path: str) -> str:
        name = f"studio_{uuid.uuid4().hex[:8]}_{os.path.basename(path)}"
        shutil.copy(path, os.path.join(self.comfy_dir, "input", name))
        return name

    def run(self, graph: dict, timeout=3600, poll=3.0, log=print) -> list[str]:
        """Queue a graph, wait for it, return absolute paths of saved images (in order)."""
        resp = self._req("/prompt", {"prompt": graph, "client_id": self.client_id})
        if resp.get("node_errors"):
            raise ComfyError(f"node errors: {resp['node_errors']}")
        pid = resp["prompt_id"]
        t0, last = time.time(), 0.0
        while True:
            hist = self._req(f"/history/{pid}")
            if pid in hist:
                h = hist[pid]
                st = h.get("status", {})
                if st.get("status_str") == "error":
                    msgs = [m for m in st.get("messages", []) if m[0] == "execution_error"]
                    raise ComfyError(f"execution error: {json.dumps(msgs)[:3000]}")
                files = []
                for node_out in h.get("outputs", {}).values():
                    for im in node_out.get("images", []):
                        files.append(os.path.join(self.comfy_dir, im.get("type", "output"),
                                                  im.get("subfolder", ""), im["filename"]))
                return sorted(files)
            if time.time() - t0 > timeout:
                raise ComfyError(f"timed out after {timeout}s")
            if time.time() - last > 60:
                log(f"   ... still generating ({int(time.time() - t0)}s)")
                last = time.time()
            time.sleep(poll)


# ----------------------------------------------------------------------------
# Quality control
# ----------------------------------------------------------------------------
def load_frames(paths: list[str], size=(208, 120)) -> np.ndarray:
    return np.stack([np.asarray(Image.open(p).convert("L").resize(size), dtype=np.float32) for p in paths])


def sharpness(path: str) -> float:
    a = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
    lap = a[1:-1, 1:-1] * 4 - a[:-2, 1:-1] - a[2:, 1:-1] - a[1:-1, :-2] - a[1:-1, 2:]
    return float(lap.var())


def qc_still(path: str) -> tuple[bool, str]:
    a = np.asarray(Image.open(path).convert("L"), dtype=np.float32)
    if a.mean() < 10 or a.mean() > 248:
        return False, f"blank frame (mean {a.mean():.1f})"
    if a.std() < 8:
        return False, f"flat/no content (std {a.std():.1f})"
    return True, "ok"


def qc_clip(paths: list[str], expected: int) -> tuple[bool, dict]:
    """Reject black/NaN output, frozen 'moving PNG' clips, and chaotic flicker."""
    rep = {"frames": len(paths)}
    if len(paths) < expected:
        return False, {**rep, "reason": f"only {len(paths)}/{expected} frames"}
    f = load_frames(paths)
    rep["mean"] = float(f.mean())
    rep["std"] = float(f.std(axis=(1, 2)).mean())
    d = np.abs(np.diff(f, axis=0)).mean(axis=(1, 2))
    rep["motion_mean"] = float(d.mean())
    rep["motion_max"] = float(d.max())
    # fraction of the frame that changes noticeably across the clip: low => only a tiny region moves
    changed = (np.abs(f[-1] - f[0]) > 12).mean()
    rep["changed_area"] = float(changed)
    dark = (f.mean(axis=(1, 2)) < 10).mean()
    if dark > 0.2 or rep["std"] < 6:
        return False, {**rep, "reason": "black/blank frames (fp16 overflow or bad decode)"}
    if rep["motion_mean"] < 1.2 or changed < 0.03:
        return False, {**rep, "reason": "almost no motion (looks like a still image)"}
    if rep["motion_mean"] > 38 or (d > 60).mean() > 0.25:
        return False, {**rep, "reason": "chaotic flicker / incoherent frames"}
    return True, {**rep, "reason": "ok"}


def contact_sheet(paths: list[str], out: str, n=8, thumb_w=256):
    pick = [paths[int(i)] for i in np.linspace(0, len(paths) - 1, min(n, len(paths)))]
    ims = [Image.open(p).convert("RGB") for p in pick]
    w = thumb_w
    h = int(ims[0].height * w / ims[0].width)
    cols = 4
    rows = math.ceil(len(ims) / cols)
    sheet = Image.new("RGB", (cols * w, rows * h), "black")
    for i, im in enumerate(ims):
        sheet.paste(im.resize((w, h)), ((i % cols) * w, (i // cols) * h))
    sheet.save(out)
    return out


def frames_to_mp4(paths: list[str], out: str, fps=FPS):
    tmp = out + "_frames"
    shutil.rmtree(tmp, ignore_errors=True)
    os.makedirs(tmp)
    for i, p in enumerate(paths):
        os.symlink(os.path.abspath(p), os.path.join(tmp, f"{i:05d}.png"))
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-framerate", str(fps), "-i", os.path.join(tmp, "%05d.png"),
                    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", "-g", "12",
                    "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2", out], check=True)
    shutil.rmtree(tmp)
    return out


# ----------------------------------------------------------------------------
# Production stages
# ----------------------------------------------------------------------------
class Studio:
    def __init__(self, cfg: StudioConfig, client: ComfyClient | None = None, log=print):
        cfg.validate()
        self.cfg = cfg
        self.log = log
        self.client = client or ComfyClient(cfg.comfy_url, cfg.comfy_dir)
        for sub in ("refs", "keyframes", "shots", "sheets", "sfx", "user"):
            os.makedirs(os.path.join(cfg.work_dir, sub), exist_ok=True)
        self.state_path = os.path.join(cfg.work_dir, "state.json")
        self.state = json.load(open(self.state_path)) if os.path.exists(self.state_path) else {}

    def _save_state(self):
        json.dump(self.state, open(self.state_path, "w"), indent=2)

    def _p(self, *parts):
        return os.path.join(self.cfg.work_dir, *parts)

    # --- stage 1: reference artwork -------------------------------------------------
    def make_references(self, force=False):
        out = {}
        for tag, desc in (("fighter_a", self.cfg.fighter_a), ("fighter_b", self.cfg.fighter_b)):
            dst = self._p("refs", f"{tag}.png")
            user = self._p("user", f"{tag}.png")
            if os.path.exists(user):
                shutil.copy(user, dst)
                self.log(f"[ref] {tag}: using your uploaded reference image")
            elif force or not os.path.exists(dst):
                self.log(f"[ref] {tag}: generating reference art")
                best = self._best_still(reference_prompt(desc, self.cfg), f"ref_{tag}", self.cfg.seed + (0 if tag == "fighter_a" else 1))
                shutil.copy(best, dst)
            out[tag] = dst
        return out

    def _best_still(self, prompt: str, prefix: str, seed: int) -> str:
        cands = []
        for k in range(max(1, self.cfg.keyframe_candidates) + self.cfg.max_retries):
            files = self.client.run(build_graph(self.cfg, prompt, 1, seed + 1000 * k, f"studio/{prefix}_{k}"), log=self.log)
            ok, why = qc_still(files[0])
            self.log(f"   candidate {k}: {why}, sharpness {sharpness(files[0]):.0f}")
            if ok:
                cands.append(files[0])
            if len(cands) >= max(1, self.cfg.keyframe_candidates):
                break
        if not cands:
            raise RuntimeError(f"could not produce a usable still for {prefix}")
        return max(cands, key=sharpness)

    # --- stage 2+3: keyframes and shots ---------------------------------------------
    def make_shot(self, idx: int, force=False) -> dict:
        shot = STORYBOARD[idx]
        sid = shot["id"]
        mp4 = self._p("shots", f"{sid}.mp4")
        if not force and self.state.get(sid, {}).get("ok") and os.path.exists(mp4):
            self.log(f"[{sid}] already done, skipping (pass force=True to redo)")
            return self.state[sid]
        key_prompt, vid_prompt = shot_prompts(shot, self.cfg)
        keyframe = self._p("keyframes", f"{sid}.png")
        user_key = self._p("user", f"{sid}.png")
        prev = self.state.get(STORYBOARD[idx - 1]["id"], {}) if idx else {}
        if os.path.exists(user_key):
            shutil.copy(user_key, keyframe)
            self.log(f"[{sid}] keyframe: your uploaded image")
        elif self.cfg.shot_mode == "chain" and prev.get("last_frame"):
            shutil.copy(prev["last_frame"], keyframe)
            self.log(f"[{sid}] keyframe: last frame of previous shot (chain mode)")
        elif force or not os.path.exists(keyframe):
            self.log(f"[{sid}] generating keyframe")
            shutil.copy(self._best_still(key_prompt, f"key_{sid}", self.cfg.seed + 10 * (idx + 1)), keyframe)
        start = self.client.put_input_image(keyframe)
        report = None
        for attempt in range(self.cfg.max_retries + 1):
            seed = self.cfg.seed + 100 * (idx + 1) + 7919 * attempt
            self.log(f"[{sid}] animating, attempt {attempt + 1}/{self.cfg.max_retries + 1} (seed {seed})")
            t0 = time.time()
            files = self.client.run(build_graph(self.cfg, vid_prompt, self.cfg.frames_per_shot, seed,
                                                f"studio/{sid}_a{attempt}", start_image=start), log=self.log)
            ok, report = qc_clip(files, self.cfg.frames_per_shot)
            report.update(seed=seed, attempt=attempt + 1, seconds=round(time.time() - t0))
            self.log(f"   QC: {report['reason']} (motion {report.get('motion_mean', 0):.1f}, "
                     f"changed area {report.get('changed_area', 0):.2f}, {report['seconds']}s)")
            if ok or attempt == self.cfg.max_retries:
                break
        frames_to_mp4(files, mp4, self.cfg.output_fps)
        sheet = contact_sheet(files, self._p("sheets", f"{sid}.jpg"))
        last = self._p("keyframes", f"{sid}_last.png")
        shutil.copy(files[-1], last)
        rec = {"ok": bool(ok), "mp4": mp4, "sheet": sheet, "last_frame": last, "keyframe": keyframe,
               "qc": report, "prompt": vid_prompt}
        if not ok:
            self.log(f"[{sid}] WARNING: kept best-effort clip after {self.cfg.max_retries + 1} attempts; "
                     f"inspect {sheet} and re-run with force=True / a new SEED")
        self.state[sid] = rec
        self._save_state()
        return rec

    def make_all_shots(self, force=False):
        return [self.make_shot(i, force=force) for i in range(len(STORYBOARD))]


# ----------------------------------------------------------------------------
# Sound effects: procedural synthesis (48 kHz mono WAV)
# ----------------------------------------------------------------------------
SR = 48000


def _noise(n, rng):
    return rng.standard_normal(n).astype(np.float32)


def _band(x, lo, hi):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < lo) | (f > hi)] = 0
    return np.fft.irfft(X, len(x)).astype(np.float32)


def _env(n, attack, decay_pow=1.0):
    t = np.linspace(0, 1, n, dtype=np.float32)
    a = max(1, int(attack * n))
    e = np.ones(n, np.float32)
    e[:a] = np.linspace(0, 1, a)
    e[a:] = (1 - t[a:]) ** decay_pow / max(1e-6, (1 - t[a]) ** decay_pow)
    return e


def _norm(x, peak=0.9):
    m = np.abs(x).max()
    return (x / m * peak).astype(np.float32) if m > 0 else x


def synth_sfx(name: str, seed=0) -> np.ndarray:
    rng = np.random.default_rng(seed)
    if name == "whoosh":
        n = int(0.45 * SR)
        x = _noise(n, rng)
        segs = np.array_split(x, 12)
        out = np.concatenate([_band(s, 300 + 250 * i, 1200 + 500 * i) for i, s in enumerate(segs)])
        return _norm(out * np.sin(np.linspace(0, np.pi, n)) ** 2, 0.7)
    if name in ("impact", "big_impact"):
        dur = 0.6 if name == "impact" else 1.4
        n = int(dur * SR)
        t = np.arange(n) / SR
        f0, f1 = (140, 38) if name == "impact" else (110, 28)
        freq = f1 + (f0 - f1) * np.exp(-t * 18)
        body = np.sin(2 * np.pi * np.cumsum(freq) / SR) * np.exp(-t * (7 if name == "impact" else 3))
        crack = _band(_noise(n, rng), 1500, 9000) * np.exp(-t * 60)
        thump = _band(_noise(n, rng), 40, 300) * np.exp(-t * 14)
        x = 1.0 * body + 0.6 * crack + 0.7 * thump
        return _norm(np.tanh(x * 2.5), 0.95)
    if name == "block":
        n = int(0.5 * SR)
        t = np.arange(n) / SR
        partials = [523, 1311, 2097, 3271, 4513]
        ring = sum(np.sin(2 * np.pi * p * t + rng.uniform(0, 6)) * np.exp(-t * (9 + i * 4)) / (i + 1)
                   for i, p in enumerate(partials))
        hit = _band(_noise(n, rng), 800, 6000) * np.exp(-t * 80)
        thud = np.sin(2 * np.pi * 90 * t) * np.exp(-t * 25)
        return _norm(0.5 * ring + 0.8 * hit + 0.6 * thud, 0.85)
    if name == "lightning":
        n = int(1.0 * SR)
        x = np.zeros(n, np.float32)
        for _ in range(140):
            p = int(abs(rng.normal(0.12, 0.18)) * n) % n
            L = int(rng.integers(30, 900))
            x[p:p + L] += _noise(min(L, n - p), rng) * rng.uniform(0.2, 1.0)
        x = _band(x, 900, 14000) + 0.5 * _band(_noise(n, rng), 50, 400) * np.exp(-np.arange(n) / SR * 4)
        return _norm(x * _env(n, 0.002, 1.5), 0.8)
    if name == "rumble":
        n = int(2.2 * SR)
        x = _band(_noise(n, rng), 25, 160)
        return _norm(x * _env(n, 0.05, 2.0), 0.9)
    if name == "wind":
        n = int(3.0 * SR)
        x = _band(_noise(n, rng), 200, 1800)
        lfo = 0.6 + 0.4 * np.sin(2 * np.pi * 0.7 * np.arange(n) / SR + 1.0)
        return _norm(x * lfo * np.sin(np.linspace(0, np.pi, n)) ** 0.5, 0.45)
    if name == "charge":
        n = int(0.9 * SR)
        t = np.arange(n) / SR
        f = 120 + 900 * (t / t[-1]) ** 2
        tone = np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4
        hiss = _band(_noise(n, rng), 2000, 9000) * (t / t[-1]) * 0.5
        return _norm((tone + hiss) * (t / t[-1]) ** 1.5, 0.6)
    if name == "slide":
        n = int(0.9 * SR)
        x = _band(_noise(n, rng), 150, 2500)
        grit = (rng.random(n) < 0.004) * rng.standard_normal(n) * 3
        return _norm((x + _band(grit.astype(np.float32), 500, 6000)) * _env(n, 0.03, 1.2), 0.7)
    raise ValueError(name)


SFX_NAMES = ["whoosh", "impact", "big_impact", "block", "lightning", "rumble", "wind", "charge", "slide"]


def write_wav(path: str, x: np.ndarray):
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype("<i2").tobytes())


def make_sfx(out_dir: str) -> dict:
    os.makedirs(out_dir, exist_ok=True)
    paths = {}
    for i, name in enumerate(SFX_NAMES):
        p = os.path.join(out_dir, f"{name}.wav")
        write_wav(p, synth_sfx(name, seed=i))
        paths[name] = p
    return paths


# ----------------------------------------------------------------------------
# Remotion hand-off
# ----------------------------------------------------------------------------
def build_edit(shot_mp4s: list[str], remotion_dir: str, total_seconds=15.0, fps=FPS, width=1280, height=720,
               sfx_dir: str | None = None) -> str:
    """Copy media into remotion/public and write props.json describing the cut."""
    pub = os.path.join(remotion_dir, "public")
    os.makedirs(os.path.join(pub, "shots"), exist_ok=True)
    os.makedirs(os.path.join(pub, "sfx"), exist_ok=True)
    if sfx_dir is None:
        sfx_dir = os.path.join(pub, "sfx")
    if os.path.abspath(sfx_dir) != os.path.abspath(os.path.join(pub, "sfx")):
        for f in glob.glob(os.path.join(sfx_dir, "*.wav")):
            shutil.copy(f, os.path.join(pub, "sfx"))
    elif not glob.glob(os.path.join(pub, "sfx", "*.wav")):
        make_sfx(os.path.join(pub, "sfx"))
    total = int(round(total_seconds * fps))
    per = total // len(shot_mp4s)
    durations = [per] * len(shot_mp4s)
    durations[-1] += total - per * len(shot_mp4s)
    shots, sfx, start = [], [], 0
    for i, (src, dur) in enumerate(zip(shot_mp4s, durations)):
        sb = STORYBOARD[i % len(STORYBOARD)]
        name = f"shot{i + 1}.mp4"
        shutil.copy(src, os.path.join(pub, "shots", name))
        clip_frames = float(probe(src)["format"]["duration"]) * fps
        # clips shorter than their slot are slowed down (never sped up) so the edit has no black gaps
        rate = round(min(1.0, max(0.25, (clip_frames - 1) / dur)), 4)
        fx = sb["fx"]
        shots.append({
            "src": f"shots/{name}", "from": start, "durationInFrames": dur, "playbackRate": rate,
            "camera": fx["camera"],
            "dust": fx["dust"], "speedlines": fx["speedlines"],
            "impacts": [int(round(t * fps)) for t in fx["impacts"] if t * fps < dur],
            "lightning": [int(round(t * fps)) for t in fx["lightning"] if t * fps < dur],
        })
        for c in sb["cues"]:
            f = start + int(round(c["t"] * fps))
            if f < start + dur:
                sfx.append({"src": f"sfx/{c['sfx']}.wav", "from": f, "volume": c["vol"]})
        start += dur
    props = {"fps": fps, "width": width, "height": height, "durationInFrames": total, "shots": shots, "sfx": sfx}
    path = os.path.join(remotion_dir, "props.json")
    json.dump(props, open(path, "w"), indent=2)
    return path


def render_final(remotion_dir: str, out_mp4: str, extra_args: list[str] | None = None, concurrency: int = 2):
    cmd = ["npx", "remotion", "render", "src/index.ts", "FightCut", os.path.abspath(out_mp4),
           "--props=props.json", "--codec=h264", "--crf=16", f"--concurrency={concurrency}",
           "--audio-codec=aac", "--log=info"] + (extra_args or [])
    if os.environ.get("REMOTION_BROWSER_EXECUTABLE"):  # optional: use an existing Chrome instead of Remotion's download
        cmd.append("--browser-executable=" + os.environ["REMOTION_BROWSER_EXECUTABLE"])
    subprocess.run(cmd, cwd=remotion_dir, check=True)
    return out_mp4


def probe(path: str) -> dict:
    out = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height",
                          "-of", "json", path], capture_output=True, text=True, check=True).stdout
    return json.loads(out)


def as_dict(cfg: StudioConfig) -> dict:
    return asdict(cfg)
