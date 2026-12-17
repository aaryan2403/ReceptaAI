import { Audio, Video } from "@remotion/media";
import React from "react";
import {
  AbsoluteFill,
  interpolate,
  random,
  Sequence,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export type Shot = {
  src: string;
  from: number;
  durationInFrames: number;
  playbackRate: number;
  camera: "push" | "pull" | "pan_left" | "shake" | "pull_up" | string;
  dust: boolean;
  speedlines: boolean;
  impacts: number[]; // frames relative to shot start
  lightning: number[]; // frames relative to shot start
};

export type FightProps = {
  fps: number;
  width: number;
  height: number;
  durationInFrames: number;
  shots: Shot[];
  sfx: { src: string; from: number; volume: number }[];
};

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------
const since = (frame: number, events: number[]) => {
  // frames elapsed since the most recent event (Infinity if none yet)
  let best = Infinity;
  for (const e of events) {
    if (frame >= e) best = Math.min(best, frame - e);
  }
  return best;
};

const cameraTransform = (camera: string, t: number) => {
  // t: 0..1 progress through the shot
  switch (camera) {
    case "push":
      return { scale: interpolate(t, [0, 1], [1.08, 1.22]), x: 0, y: 0 };
    case "pull":
      return { scale: interpolate(t, [0, 1], [1.25, 1.08]), x: 0, y: 0 };
    case "pan_left":
      return { scale: 1.16, x: interpolate(t, [0, 1], [40, -40]), y: 0 };
    case "pull_up":
      return { scale: interpolate(t, [0, 1], [1.22, 1.06]), x: 0, y: interpolate(t, [0, 1], [-30, 20]) };
    default:
      return { scale: 1.12, x: 0, y: 0 };
  }
};

// ---------------------------------------------------------------------------
// effects
// ---------------------------------------------------------------------------
const SpeedLines: React.FC<{ seed: string; strength: number }> = ({ seed, strength }) => {
  const { width, height } = useVideoConfig();
  const frame = useCurrentFrame();
  if (strength <= 0.01) return null;
  const cx = width / 2;
  const cy = height / 2;
  const lines = Array.from({ length: 90 }, (_, i) => {
    const a = random(`${seed}-a-${i}-${Math.floor(frame / 2)}`) * Math.PI * 2;
    const r0 = 180 + random(`${seed}-r-${i}-${Math.floor(frame / 2)}`) * 260;
    const r1 = Math.max(width, height);
    const w = 1 + random(`${seed}-w-${i}`) * 5;
    return (
      <line
        key={i}
        x1={cx + Math.cos(a) * r0}
        y1={cy + Math.sin(a) * r0}
        x2={cx + Math.cos(a) * r1}
        y2={cy + Math.sin(a) * r1}
        stroke="white"
        strokeWidth={w}
        strokeLinecap="round"
      />
    );
  });
  return (
    <svg width={width} height={height} style={{ position: "absolute", opacity: 0.55 * strength, mixBlendMode: "screen" }}>
      {lines}
    </svg>
  );
};

const Dust: React.FC<{ seed: string; bursts: number[]; ambient: boolean }> = ({ seed, bursts, ambient }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const parts: React.ReactNode[] = [];
  // ambient drifting dust
  if (ambient) {
    for (let i = 0; i < 40; i++) {
      const x = (random(`${seed}-dx-${i}`) * width + frame * (1.5 + random(`${seed}-dv-${i}`) * 3)) % width;
      const y = height * (0.55 + random(`${seed}-dy-${i}`) * 0.45) - frame * 0.4;
      const s = 3 + random(`${seed}-ds-${i}`) * 8;
      parts.push(
        <div
          key={`a${i}`}
          style={{
            position: "absolute",
            left: x,
            top: y,
            width: s,
            height: s,
            borderRadius: "50%",
            background: "rgba(214,190,150,0.45)",
            filter: "blur(1.5px)",
          }}
        />,
      );
    }
  }
  // impact bursts: puffs expanding from the ground line
  bursts.forEach((b, bi) => {
    const age = frame - b;
    if (age < 0 || age > 30) return;
    for (let i = 0; i < 26; i++) {
      const dir = random(`${seed}-b${bi}-${i}`) * Math.PI - Math.PI; // upward half-circle
      const speed = 6 + random(`${seed}-bs${bi}-${i}`) * 14;
      const x = width / 2 + (random(`${seed}-bx${bi}-${i}`) - 0.5) * 260 + Math.cos(dir) * speed * age;
      const y = height * 0.78 + Math.sin(dir) * speed * age * 0.5;
      const s = 20 + age * (3 + random(`${seed}-bz${bi}-${i}`) * 4);
      const o = interpolate(age, [0, 4, 30], [0, 0.55, 0], { extrapolateRight: "clamp" });
      parts.push(
        <div
          key={`b${bi}-${i}`}
          style={{
            position: "absolute",
            left: x - s / 2,
            top: y - s / 2,
            width: s,
            height: s,
            borderRadius: "50%",
            background: "radial-gradient(circle, rgba(200,175,135,0.9) 0%, rgba(160,135,100,0) 70%)",
            opacity: o,
          }}
        />,
      );
    }
  });
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{parts}</AbsoluteFill>;
};

const boltPath = (seed: string, x0: number, y0: number, x1: number, y1: number, depth: number): string => {
  // midpoint displacement lightning
  let pts: [number, number][] = [
    [x0, y0],
    [x1, y1],
  ];
  let disp = Math.hypot(x1 - x0, y1 - y0) / 4;
  for (let d = 0; d < depth; d++) {
    const next: [number, number][] = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i];
      const [bx, by] = pts[i + 1];
      const mx = (ax + bx) / 2 + (random(`${seed}-${d}-${i}-x`) - 0.5) * disp;
      const my = (ay + by) / 2 + (random(`${seed}-${d}-${i}-y`) - 0.5) * disp;
      next.push([ax, ay], [mx, my]);
    }
    next.push(pts[pts.length - 1]);
    pts = next;
    disp /= 2;
  }
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
};

const Lightning: React.FC<{ seed: string; events: number[] }> = ({ seed, events }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const age = since(frame, events);
  if (age > 10) return null;
  const flicker = random(`${seed}-flk-${frame}`) > 0.3 ? 1 : 0.25;
  const opacity = interpolate(age, [0, 10], [1, 0]) * flicker;
  const cx = width / 2;
  const cy = height * 0.55;
  const bolts = Array.from({ length: 6 }, (_, i) => {
    const a = random(`${seed}-ba-${i}-${Math.floor(frame / 2)}`) * Math.PI * 2;
    const len = 260 + random(`${seed}-bl-${i}`) * 380;
    return boltPath(`${seed}-${i}-${Math.floor(frame / 2)}`, cx, cy, cx + Math.cos(a) * len, cy + Math.sin(a) * len * 0.7, 5);
  });
  return (
    <svg width={width} height={height} style={{ position: "absolute", opacity, mixBlendMode: "screen" }}>
      <defs>
        <filter id={`glow-${seed}`}>
          <feGaussianBlur stdDeviation="6" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      {bolts.map((d, i) => (
        <g key={i} filter={`url(#glow-${seed})`}>
          <path d={d} stroke="rgba(150,200,255,0.9)" strokeWidth={9} fill="none" />
          <path d={d} stroke="white" strokeWidth={3} fill="none" />
        </g>
      ))}
    </svg>
  );
};

// ---------------------------------------------------------------------------
// one shot: AI clip + camera + impact frames + overlays
// ---------------------------------------------------------------------------
const ShotLayer: React.FC<{ shot: Shot; index: number }> = ({ shot, index }) => {
  const frame = useCurrentFrame();
  const t = frame / Math.max(1, shot.durationInFrames - 1);
  const cam = cameraTransform(shot.camera, t);
  const seed = `shot${index}`;

  const sinceImpact = since(frame, shot.impacts);
  // camera shake: strong right after impacts, light constant handheld on "shake"
  const shakeAmp = (sinceImpact < 12 ? interpolate(sinceImpact, [0, 12], [22, 0]) : 0) + (shot.camera === "shake" ? 4 : 0);
  const sx = (random(`${seed}-sx-${frame}`) - 0.5) * 2 * shakeAmp;
  const sy = (random(`${seed}-sy-${frame}`) - 0.5) * 2 * shakeAmp;

  // classic anime impact frame: 1 frame white flash, 2 frames inverted high-contrast, then settle
  let filter = "saturate(1.08) contrast(1.04)";
  let flash = 0;
  if (sinceImpact === 0) flash = 0.9;
  else if (sinceImpact <= 2) filter = "invert(1) grayscale(1) contrast(3.2)";
  else if (sinceImpact <= 4) filter = "contrast(1.6) saturate(1.5) brightness(1.15)";

  const speedStrength = shot.speedlines ? (sinceImpact < 10 ? interpolate(sinceImpact, [0, 10], [1, 0.25]) : 0.25) : 0;

  return (
    <AbsoluteFill style={{ backgroundColor: "black", overflow: "hidden" }}>
      <AbsoluteFill
        style={{
          transform: `translate(${cam.x + sx}px, ${cam.y + sy}px) scale(${cam.scale})`,
          filter,
        }}
      >
        <Video src={staticFile(shot.src)} muted playbackRate={shot.playbackRate ?? 1} objectFit="cover" style={{ width: "100%", height: "100%" }} />
      </AbsoluteFill>
      <SpeedLines seed={seed} strength={speedStrength} />
      <Dust seed={seed} bursts={shot.impacts} ambient={shot.dust} />
      <Lightning seed={seed} events={shot.lightning} />
      <AbsoluteFill style={{ backgroundColor: "white", opacity: flash }} />
    </AbsoluteFill>
  );
};

const Grade: React.FC = () => (
  <>
    <AbsoluteFill
      style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.55) 100%)" }}
    />
    {/* cinematic letterbox */}
    <AbsoluteFill style={{ justifyContent: "space-between" }}>
      <div style={{ height: "6.5%", background: "black" }} />
      <div style={{ height: "6.5%", background: "black" }} />
    </AbsoluteFill>
  </>
);

export const FightCut: React.FC<FightProps> = ({ shots, sfx }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const fadeIn = interpolate(frame, [0, 8], [1, 0], { extrapolateRight: "clamp" });
  const fadeOut = interpolate(frame, [durationInFrames - 10, durationInFrames - 1], [0, 1], { extrapolateLeft: "clamp" });
  return (
    <AbsoluteFill style={{ backgroundColor: "black" }}>
      {shots.map((s, i) => (
        <Sequence key={s.src} from={s.from} durationInFrames={s.durationInFrames} name={`Shot ${i + 1}`}>
          <ShotLayer shot={s} index={i} />
        </Sequence>
      ))}
      <Grade />
      <AbsoluteFill style={{ backgroundColor: "black", opacity: Math.max(fadeIn, fadeOut) }} />
      {sfx.map((a, i) => (
        <Sequence key={`${a.src}-${i}`} from={a.from} name={`SFX ${a.src}`}>
          <Audio src={staticFile(a.src)} volume={a.volume} />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};
