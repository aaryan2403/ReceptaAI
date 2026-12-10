import { Easing, interpolate } from "remotion";

export const FPS = 30;
export const DURATION = 20 * FPS; // 600 frames

/** Scene boundaries, in frames. One continuous camera move runs across all of them. */
export const T = {
  incoming: 0, // phone rings at 2:14 a.m.
  missed: 100, // nobody picks up
  answered: 122, // Recepta takes the call
  voice: 140, // the conversation
  capture: 272, // details are pulled out
  booking: 362, // appointment is booked
  owner: 452, // the owner is notified
  brand: 512, // Recepta reveal
  end: DURATION,
} as const;

export const BRAND_GREEN = "#00C853";
export const BRAND_GREEN_SOFT = "#2EE07A";
export const IVORY = "#FDFBE5";
export const MISSED_RED = "#FF453A";

const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

export const easeOut = Easing.bezier(0.16, 1, 0.3, 1);
export const easeInOut = Easing.bezier(0.65, 0, 0.35, 1);

/** 0 → 1 between two frames, eased. */
export const ramp = (frame: number, from: number, to: number, easing = easeOut) =>
  interpolate(frame, [from, to], [0, 1], { ...clamp, easing });

/** Fade in over [a,b], hold, fade out over [c,d]. */
export const window4 = (frame: number, a: number, b: number, c: number, d: number) =>
  interpolate(frame, [a, b, c, d], [0, 1, 1, 0], { ...clamp, easing: easeInOut });

// ---------------------------------------------------------------------------
// A deterministic "speech" signal: syllables, word gaps and sentence pauses.
// Drives the on-screen waveform and the 3D voice ribbon so they move together.
// ---------------------------------------------------------------------------

type Syllable = { start: number; end: number; strength: number; speaker: "caller" | "ai" };

function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export const CONVERSATION: { speaker: "caller" | "ai"; text: string }[] = [
  { speaker: "ai", text: "Northside Plumbing, how can I help?" },
  { speaker: "caller", text: "My basement is flooding. Can someone come?" },
];

/** Start frame of each line, and of each word within it. */
export const LINE_STARTS: number[] = [];
export const WORD_STARTS: number[][] = [];

const SYLLABLES: Syllable[] = (() => {
  const rand = seeded(19);
  const out: Syllable[] = [];
  let t = T.voice + 6;
  for (const line of CONVERSATION) {
    LINE_STARTS.push(t);
    const starts: number[] = [];
    WORD_STARTS.push(starts);
    for (const word of line.text.split(" ")) {
      starts.push(t);
      const count = Math.max(1, Math.round(word.replace(/[^a-z0-9]/gi, "").length / 3.1));
      for (let i = 0; i < count; i++) {
        const len = 2.9 + rand() * 1.9; // frames
        out.push({ start: t, end: t + len, strength: 0.5 + rand() * 0.5, speaker: line.speaker });
        t += len;
      }
      t += 1.0 + rand() * 0.8;
      if (/[,]$/.test(word)) t += 3;
      if (/[.?!]$/.test(word)) t += 5;
    }
    t += 8;
  }
  return out;
})();

/** Voice amplitude 0..1 at a (fractional) frame, and who is speaking. */
export function voiceAt(frame: number): { amp: number; speaker: "caller" | "ai" | null } {
  let amp = 0;
  let speaker: "caller" | "ai" | null = null;
  for (const s of SYLLABLES) {
    if (frame < s.start || frame > s.end) continue;
    const p = (frame - s.start) / (s.end - s.start);
    const a = Math.pow(Math.sin(Math.PI * p), 0.7) * s.strength;
    if (a > amp) {
      amp = a;
      speaker = s.speaker;
    }
  }
  if (!speaker) {
    // Between syllables: keep the last speaker so colour doesn't flicker.
    for (const s of SYLLABLES) if (s.end <= frame) speaker = s.speaker;
  }
  // Fine texture so voiced sound is never perfectly smooth.
  const texture = 0.82 + 0.18 * Math.sin(frame * 2.3) * Math.sin(frame * 0.71 + 1.3);
  return { amp: amp * texture, speaker };
}
