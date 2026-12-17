"""Builds AnimeFightStudio_Colab.ipynb from studio.py + the Remotion project (single self-contained file)."""
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
COMFY_COMMIT = "a9d0f809a72b3987c2eb14592d2d8911493578fa"
GGUF_COMMIT = "6ea2651e7df66d7585f6ffee804b20e92fb38b8a"


def read(rel):
    return open(os.path.join(HERE, rel)).read()


pkg = json.loads(read("remotion/package.json"))
pkg = {
    "name": "fight-cut",
    "private": True,
    "dependencies": pkg["dependencies"],
    "devDependencies": {"@types/react": pkg["devDependencies"]["@types/react"],
                        "typescript": pkg["devDependencies"]["typescript"]},
}
EMBED = {
    "studio.py": read("studio.py"),
    "remotion/package.json": json.dumps(pkg, indent=2),
    "remotion/remotion.config.ts": read("remotion/remotion.config.ts"),
    "remotion/tsconfig.json": read("remotion/tsconfig.json"),
    "remotion/src/index.ts": read("remotion/src/index.ts"),
    "remotion/src/Root.tsx": read("remotion/src/Root.tsx"),
    "remotion/src/FightCut.tsx": read("remotion/src/FightCut.tsx"),
}

cells = []


def md(s):
    cells.append({"cell_type": "markdown", "metadata": {}, "source": s.strip("\n").splitlines(True)})


def code(s, title=None):
    cells.append({"cell_type": "code", "metadata": {"cellView": "form"} if title else {}, "execution_count": None,
                  "outputs": [], "source": s.strip("\n").splitlines(True)})


md("""
# 🎬 Anime Fight Studio — free Colab T4 (ComfyUI + Wan 2.2 TI2V‑5B GGUF + Remotion)

Generates a **15‑second, dialogue‑free 2D‑anime fight** between two fighters *you* describe:
AI reference art → per‑shot keyframes → AI image‑to‑video shots with automatic QC + re‑rolls →
procedural combat SFX → Remotion edit (camera moves, impact frames, speed lines, dust, lightning) → **MP4**.

**Cost: $0.** Free Colab GPU, open models from Hugging Face, no paid APIs, no RunComfy.

### How to run
1. `Runtime → Change runtime type → T4 GPU` → Save.
2. Fill in **cell 1** (your two fighter descriptions are required — the notebook ships with no characters).
3. `Runtime → Run all`. First run downloads ~13 GB of models (≈5–10 min).
4. Watch the **self‑test** (cell 6): it must print `SELF-TEST PASSED` before the real production starts.
5. Final video: `/content/studio_work/final_fight.mp4` (shown inline + downloaded; optionally copied to Drive).

**If the runtime disconnects:** re-run all — finished shots are skipped (state is kept in `/content/studio_work`,
or on Drive if `SAVE_TO_DRIVE` is on).

### Honest limitations
* Wan 2.2 TI2V‑5B conditions on **one start image + text**. It has no multi‑character identity lock, so costume
  details can drift between shots. For best consistency, upload your own per‑shot keyframes (cell 7) or use
  `SHOT_MODE = chain`.
* Uploaded *fighter reference* images are used for review/style only; uploaded *shot keyframes* actually drive the animation.
* Speed on a T4 (estimate, not measured): a few minutes per 3‑second 832×480 shot at 20 steps; budget ~30–60 min for the full film
  with re‑rolls. Lower `STEPS`/`RESOLUTION` or use `Q6_K` if you hit limits.
""")

code('''
#@title 1. Settings — describe your fighters { display-mode: "form" }
#@markdown **Required.** Describe each fighter's look: hair, outfit, colours, build. Full-body appearance only.
FIGHTER_A = ""  #@param {type:"string"}
#@markdown Optional: Fighter A's signature move, described visually (e.g. "rapid open-palm strikes trailing blue energy").
TECHNIQUE_A = ""  #@param {type:"string"}
FIGHTER_B = ""  #@param {type:"string"}
TECHNIQUE_B = ""  #@param {type:"string"}
SETTING = "a ruined stone courtyard at dusk, cracked ground, drifting dust, distant mountains"  #@param {type:"string"}
#@markdown ---
#@markdown Model / quality
QUANT = "Q8_0"  #@param ["Q8_0", "Q6_K", "Q5_K_M", "Q4_K_M"]
RESOLUTION = "832x480"  #@param ["832x480", "704x384", "640x352", "1024x576"]
FRAMES_PER_SHOT = 73  #@param [49, 73, 97] {type:"raw"}
STEPS = 20  #@param {type:"slider", min:8, max:30, step:1}
CFG = 5.0  #@param {type:"number"}
SEED = 1234  #@param {type:"integer"}
SHOT_MODE = "keyframe_per_shot"  #@param ["keyframe_per_shot", "chain"]
MAX_RETRIES = 2  #@param {type:"integer"}
#@markdown fp32 VAE avoids fp16 overflow (black frames) on T4 at a small speed cost.
VAE_FP32 = True  #@param {type:"boolean"}
SAVE_TO_DRIVE = False  #@param {type:"boolean"}
RUN_SELF_TEST = True  #@param {type:"boolean"}
assert FIGHTER_A.strip() and FIGHTER_B.strip(), "Describe FIGHTER_A and FIGHTER_B in this cell, then run again."
W, H = map(int, RESOLUTION.split("x"))
print("Settings OK:", RESOLUTION, QUANT, FRAMES_PER_SHOT, "frames/shot,", STEPS, "steps")
''', title=True)

code('''
#@title 2. Check GPU (+ optional Google Drive) { display-mode: "form" }
import subprocess, os
gpu = subprocess.run(["nvidia-smi", "--query-gpu=name,memory.total", "--format=csv,noheader"], capture_output=True, text=True)
if gpu.returncode != 0:
    raise SystemExit("No GPU. Runtime → Change runtime type → T4 GPU, then Runtime → Run all.")
print("GPU:", gpu.stdout.strip())
WORK = "/content/studio_work"
if SAVE_TO_DRIVE:
    from google.colab import drive
    drive.mount("/content/drive")
    WORK = "/content/drive/MyDrive/anime_fight_studio"
os.makedirs(WORK, exist_ok=True)
print("Work dir:", WORK)
''', title=True)

code(f'''
#@title 3. Install ComfyUI, GGUF loader, Node.js and Remotion (≈3–5 min) {{ display-mode: "form" }}
import os, sys, json, subprocess, urllib.request
COMFY_COMMIT = "{COMFY_COMMIT}"
GGUF_COMMIT = "{GGUF_COMMIT}"
def sh(cmd):
    print("$", cmd[:160]); subprocess.run(cmd, shell=True, check=True)

if not os.path.exists("/content/ComfyUI/.git"):
    sh("git clone -q --filter=blob:none https://github.com/comfyanonymous/ComfyUI /content/ComfyUI")
sh(f"git -C /content/ComfyUI fetch -q origin {{COMFY_COMMIT}} && git -C /content/ComfyUI checkout -q {{COMFY_COMMIT}}")
GG = "/content/ComfyUI/custom_nodes/ComfyUI-GGUF"
if not os.path.exists(GG + "/.git"):
    sh(f"git clone -q --filter=blob:none https://github.com/city96/ComfyUI-GGUF {{GG}}")
sh(f"git -C {{GG}} fetch -q origin {{GGUF_COMMIT}} && git -C {{GG}} checkout -q {{GGUF_COMMIT}}")

# Keep Colab's preinstalled CUDA PyTorch: install everything else from the requirements files.
SKIP = {{"torch", "torchvision", "torchaudio"}}
reqs = []
for f in ("/content/ComfyUI/requirements.txt", GG + "/requirements.txt"):
    for line in open(f):
        line = line.split("#")[0].strip()
        name = line.replace(">", "=").replace("<", "=").replace("~", "=").split("=")[0].strip()
        if line and name not in SKIP:
            reqs.append(line)
open("/content/req_no_torch.txt", "w").write("\\n".join(reqs))
sh(f"{{sys.executable}} -m pip install -q -r /content/req_no_torch.txt huggingface_hub")

# Node.js >= 22.13 for Remotion
def node_ok():
    try:
        v = subprocess.run(["node", "-v"], capture_output=True, text=True).stdout.strip().lstrip("v").split(".")
        a, b = int(v[0]), int(v[1])
        return (a == 20 and b >= 19) or (a == 22 and b >= 13) or a >= 24
    except Exception:
        return False
if not node_ok():
    idx = json.load(urllib.request.urlopen("https://nodejs.org/dist/index.json"))
    ver = next(r["version"] for r in idx if r["version"].startswith("v22."))
    sh(f"mkdir -p /opt/node && curl -fsSL https://nodejs.org/dist/{{ver}}/node-{{ver}}-linux-x64.tar.xz | tar -xJ -C /opt/node --strip-components=1")
    os.environ["PATH"] = "/opt/node/bin:" + os.environ["PATH"]
print("node", subprocess.run(["node", "-v"], capture_output=True, text=True).stdout.strip())

# Headless Chrome system libraries (names differ between Ubuntu releases; missing ones are skipped)
for p in ["libnss3", "libdbus-1-3", "libatk1.0-0", "libatk-bridge2.0-0", "libgbm1", "libxkbcommon0", "libxrandr2",
          "libxfixes3", "libxcomposite1", "libxdamage1", "libpango-1.0-0", "libcairo2", "libcups2", "libasound2", "libasound2t64"]:
    subprocess.run(f"apt-get install -y -qq {{p}} > /dev/null 2>&1", shell=True)

# Write the pipeline module and the Remotion project
EMBED = {json.dumps(EMBED)}
for rel, text in EMBED.items():
    path = os.path.join("/content", rel)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    open(path, "w").write(text)
sh("cd /content/remotion && npm install --no-audit --no-fund --loglevel=error")
if not os.environ.get("REMOTION_BROWSER_EXECUTABLE"):
    sh("cd /content/remotion && npx remotion browser ensure")
sys.path.insert(0, "/content")
print("✅ Install complete")
''', title=True)

code('''
#@title 4. Download models (~13 GB, resumable) { display-mode: "form" }
import os, shutil
from huggingface_hub import hf_hub_download, HfApi
MODELS = [
    ("QuantStack/Wan2.2-TI2V-5B-GGUF", f"Wan2.2-TI2V-5B-{QUANT}.gguf", "unet"),
    ("Comfy-Org/Wan_2.2_ComfyUI_Repackaged", "split_files/vae/wan2.2_vae.safetensors", "vae"),
    ("Comfy-Org/Wan_2.1_ComfyUI_repackaged", "split_files/text_encoders/umt5_xxl_fp8_e4m3fn_scaled.safetensors", "text_encoders"),
]
api = HfApi()
for repo, path, sub in MODELS:
    dst = f"/content/ComfyUI/models/{sub}/{os.path.basename(path)}"
    expected = api.get_paths_info(repo, [path])[0].size
    if os.path.exists(dst) and os.path.getsize(dst) == expected:
        print("✔ already have", os.path.basename(dst)); continue
    print(f"↓ {repo}/{path} ({expected / 2**30:.2f} GB)")
    f = hf_hub_download(repo, path, local_dir="/content/hf_dl")
    shutil.move(f, dst)
    assert os.path.getsize(dst) == expected, f"size mismatch for {dst}"
    print("✔", os.path.basename(dst))
UNET, CLIP, VAE = (os.path.basename(p) for _, p, _ in MODELS)
''', title=True)

code('''
#@title 5. Start ComfyUI (headless, local only) { display-mode: "form" }
import subprocess, studio, importlib
importlib.reload(studio)
args = "--listen 127.0.0.1 --port 8188 --preview-method none" + (" --fp32-vae" if VAE_FP32 else "")
try:
    studio.ComfyClient("http://127.0.0.1:8188", "/content/ComfyUI").wait_ready(timeout=3)
    print("ComfyUI already running")
except Exception:
    comfy_proc = subprocess.Popen(f"cd /content/ComfyUI && exec {sys.executable} main.py {args} > /content/comfyui.log 2>&1", shell=True)
    studio.ComfyClient("http://127.0.0.1:8188", "/content/ComfyUI").wait_ready(timeout=600)
    print("✅ ComfyUI is up (log: /content/comfyui.log)")
''', title=True)

code('''
#@title 6. SELF-TEST — short generic generation to prove the GPU pipeline works { display-mode: "form" }
import time, base64, json
from IPython.display import display, HTML, Image as IPImage
def show_mp4(path, width=640):
    b = base64.b64encode(open(path, "rb").read()).decode()
    display(HTML(f'<video width="{width}" controls loop autoplay muted src="data:video/mp4;base64,{b}"></video>'))
if RUN_SELF_TEST:
    tcfg = studio.StudioConfig(
        fighter_a="a martial artist in a plain white training gi with a black belt, short dark hair",
        fighter_b="a boxer in red shorts and white hand wraps, short brown hair",
        width=W, height=H, frames_per_shot=25, steps=12, cfg=CFG, seed=7, max_retries=1, keyframe_candidates=1,
        unet=UNET, clip=CLIP, vae=VAE, work_dir="/content/selftest", comfy_dir="/content/ComfyUI")
    t0 = time.time()
    st = studio.Studio(tcfg)
    rec = st.make_shot(1, force=True)
    dt = time.time() - t0
    print(json.dumps(rec["qc"], indent=1))
    display(IPImage(rec["sheet"]))
    show_mp4(rec["mp4"])
    if rec["ok"]:
        print(f"✅ SELF-TEST PASSED in {dt/60:.1f} min (keyframe + 25-frame clip at 12 steps).")
    else:
        print("❌ SELF-TEST FAILED QC:", rec["qc"]["reason"], "— see /content/comfyui.log. "
              "Black frames → keep VAE_FP32 on; out of memory → QUANT=Q6_K or a smaller RESOLUTION.")
''', title=True)

code('''
#@title 7. (Optional) Upload images: fighter references or per-shot keyframes { display-mode: "form" }
#@markdown Shot keyframes drive the animation directly (best consistency). Fighter references are kept for review.
UPLOAD_AS = "none"  #@param ["none", "fighter_a", "fighter_b", "shot1_standoff", "shot2_dash_dodge", "shot3_exchange_blocks", "shot4_counter", "shot5_clash"]
if UPLOAD_AS != "none":
    from google.colab import files
    from PIL import Image
    up = files.upload()
    name = next(iter(up))
    os.makedirs(f"{WORK}/user", exist_ok=True)
    Image.open(name).convert("RGB").save(f"{WORK}/user/{UPLOAD_AS}.png")
    print("saved as", f"{WORK}/user/{UPLOAD_AS}.png", "- re-run this cell to upload another")
''', title=True)

code('''
#@title 8. Storyboard & choreography (15 s, 5 shots, no dialogue, no facial close-ups) { display-mode: "form" }
cfg = studio.StudioConfig(
    fighter_a=FIGHTER_A, fighter_b=FIGHTER_B, technique_a=TECHNIQUE_A, technique_b=TECHNIQUE_B, setting=SETTING,
    width=W, height=H, frames_per_shot=FRAMES_PER_SHOT, steps=STEPS, cfg=CFG, seed=SEED, shot_mode=SHOT_MODE,
    max_retries=MAX_RETRIES, unet=UNET, clip=CLIP, vae=VAE, work_dir=WORK, comfy_dir="/content/ComfyUI")
cfg.validate()
for i, s in enumerate(studio.STORYBOARD, 1):
    k, v = studio.shot_prompts(s, cfg)
    print(f"── Shot {i}: {s['id']}  [{s['camera']}]\\n   action: {v[:300]}...\\n   sfx: {[c['sfx'] for c in s['cues']]}\\n")
print("Edit studio.STORYBOARD in this cell (or /content/studio.py) to change the choreography.")
''', title=True)

code('''
#@title 9. Generate fighter reference artwork { display-mode: "form" }
studio_run = studio.Studio(cfg)
refs = studio_run.make_references()
for k, p in refs.items():
    print(k); display(IPImage(p, width=420))
''', title=True)

code('''
#@title 10. Generate all fight shots (keyframe → image-to-video → QC → auto re-roll) { display-mode: "form" }
t0 = time.time()
recs = studio_run.make_all_shots()
print(f"\\nDone in {(time.time()-t0)/60:.1f} min\\n")
for r in recs:
    q = r["qc"]
    print(f"{os.path.basename(r['mp4'])}: {'OK ' if r['ok'] else 'CHECK'}  {q['reason']}  motion={q.get('motion_mean',0):.1f} "
          f"area={q.get('changed_area',0):.2f} attempts={q['attempt']} seed={q['seed']}")
    display(IPImage(r["sheet"], width=900))
''', title=True)

code('''
#@title 11. (Optional) Regenerate specific shots after inspecting them { display-mode: "form" }
#@markdown Comma-separated shot numbers, e.g. `2,5`. Changing the seed offset gives a new take; `regen_keyframe` redraws the start frame too.
REDO_SHOTS = ""  #@param {type:"string"}
SEED_OFFSET = 1  #@param {type:"integer"}
REGEN_KEYFRAME = False  #@param {type:"boolean"}
if REDO_SHOTS.strip():
    studio_run.cfg.seed = SEED + 104729 * SEED_OFFSET
    for n in [int(x) for x in REDO_SHOTS.split(",") if x.strip()]:
        sid = studio.STORYBOARD[n - 1]["id"]
        if REGEN_KEYFRAME and os.path.exists(f"{WORK}/keyframes/{sid}.png"):
            os.remove(f"{WORK}/keyframes/{sid}.png")
        r = studio_run.make_shot(n - 1, force=True)
        print(sid, r["qc"]["reason"]); display(IPImage(r["sheet"], width=900))
    studio_run.cfg.seed = SEED
''', title=True)

code('''
#@title 12. Sound effects + Remotion edit → final 15-second MP4 { display-mode: "form" }
sfx = studio.make_sfx(f"{WORK}/sfx")
shots = [studio_run.state[s["id"]]["mp4"] for s in studio.STORYBOARD]
studio.build_edit(shots, "/content/remotion", total_seconds=15.0, fps=24, width=1280, height=720, sfx_dir=f"{WORK}/sfx")
final = f"{WORK}/final_fight.mp4"
studio.render_final("/content/remotion", final, concurrency=2)
info = studio.probe(final)
dur = float(info["format"]["duration"])
kinds = sorted({s["codec_type"] for s in info["streams"]})
print(json.dumps(info, indent=1))
assert 14.8 <= dur <= 15.2 and kinds == ["audio", "video"], "final render check failed"
print(f"✅ Final MP4 verified: {dur:.2f}s, streams={kinds} → {final}")
show_mp4(final, width=960)
from google.colab import files
files.download(final)
''', title=True)

nb = {
    "nbformat": 4, "nbformat_minor": 0,
    "metadata": {"accelerator": "GPU", "colab": {"provenance": [], "gpuType": "T4"},
                 "kernelspec": {"name": "python3", "display_name": "Python 3"}, "language_info": {"name": "python"}},
    "cells": cells,
}
out = os.path.join(HERE, "AnimeFightStudio_Colab.ipynb")
json.dump(nb, open(out, "w"), indent=1)
print("wrote", out, f"({len(cells)} cells)")
