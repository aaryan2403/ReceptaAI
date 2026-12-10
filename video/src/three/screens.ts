// Phone screen UIs, drawn into a 2D canvas every frame and used as the screen texture.
// Everything is a pure function of the frame number, so every render is identical.
import {
  BRAND_GREEN,
  CONVERSATION,
  IVORY,
  LINE_STARTS,
  MISSED_RED,
  T,
  WORD_STARTS,
  easeInOut,
  easeOut,
  ramp,
  voiceAt,
} from "../timeline";

export const SCREEN_W = 600;
export const SCREEN_H = 1328;
const U = SCREEN_W / 390; // design in 390-wide points

type Ctx = CanvasRenderingContext2D;
const FONT = "Inter";

const font = (ctx: Ctx, size: number, weight = 400) => {
  ctx.font = `${weight} ${size * U}px ${FONT}`;
};

const rgba = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

function text(ctx: Ctx, str: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = "center") {
  font(ctx, size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x * U, y * U);
}

function rrect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x * U, y * U, w * U, h * U, r * U);
}

function statusBar(ctx: Ctx, time: string) {
  text(ctx, time, 38, 34, 16, 600, IVORY, "left");
  // battery
  ctx.strokeStyle = rgba(IVORY, 0.7);
  ctx.lineWidth = 1.4 * U;
  rrect(ctx, 338, 22, 24, 12, 3.5);
  ctx.stroke();
  ctx.fillStyle = IVORY;
  rrect(ctx, 340.5, 24.5, 15, 7, 2);
  ctx.fill();
  // signal
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = rgba(IVORY, i < 3 ? 0.95 : 0.35);
    rrect(ctx, 304 + i * 6, 32 - (i + 1) * 3, 3.6, (i + 1) * 3, 1);
    ctx.fill();
  }
}

function background(ctx: Ctx, top: string, bottom: string) {
  const g = ctx.createLinearGradient(0, 0, 0, SCREEN_H);
  g.addColorStop(0, top);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
}

function phoneGlyph(ctx: Ctx, cx: number, cy: number, size: number, color: string, rotate = 0) {
  // A simple handset drawn with arcs, so no icon font is needed.
  ctx.save();
  ctx.translate(cx * U, cy * U);
  ctx.rotate(rotate);
  ctx.strokeStyle = color;
  ctx.lineCap = "round";
  ctx.lineWidth = size * 0.2 * U;
  ctx.beginPath();
  ctx.arc(0, size * 0.25 * U, size * 0.62 * U, Math.PI * 1.18, Math.PI * 1.82);
  ctx.stroke();
  ctx.lineWidth = size * 0.3 * U;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * size * 0.52 * U, -size * 0.02 * U);
    ctx.lineTo(side * size * 0.6 * U, size * 0.2 * U);
    ctx.stroke();
  }
  ctx.restore();
}

function check(ctx: Ctx, cx: number, cy: number, size: number, progress: number, color: string) {
  if (progress <= 0) return;
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = size * 0.16 * U;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  const pts = [
    [-0.42, 0.02],
    [-0.12, 0.3],
    [0.45, -0.3],
  ];
  const total = 1;
  ctx.beginPath();
  ctx.moveTo((cx + pts[0][0] * size) * U, (cy + pts[0][1] * size) * U);
  const p = Math.min(progress, total);
  if (p < 0.4) {
    const k = p / 0.4;
    ctx.lineTo((cx + (pts[0][0] + (pts[1][0] - pts[0][0]) * k) * size) * U, (cy + (pts[0][1] + (pts[1][1] - pts[0][1]) * k) * size) * U);
  } else {
    const k = (p - 0.4) / 0.6;
    ctx.lineTo((cx + pts[1][0] * size) * U, (cy + pts[1][1] * size) * U);
    ctx.lineTo((cx + (pts[1][0] + (pts[2][0] - pts[1][0]) * k) * size) * U, (cy + (pts[1][1] + (pts[2][1] - pts[1][1]) * k) * size) * U);
  }
  ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------------------
// Business line (the phone that rings)
// ---------------------------------------------------------------------------

function incoming(ctx: Ctx, frame: number) {
  background(ctx, "#132019", "#040605");
  statusBar(ctx, "2:14");
  const missed = ramp(frame, T.missed, T.missed + 10);

  text(ctx, "Northside Plumbing, main line", 195, 92, 13, 500, rgba(IVORY, 0.5));
  text(ctx, missed > 0.5 ? "Missed call" : "Incoming call", 195, 128, 15, 500, missed > 0.5 ? MISSED_RED : rgba(IVORY, 0.65));
  text(ctx, "Dana Whitfield", 195, 170, 34, 600, IVORY);
  text(ctx, "(416) 555-0142", 195, 202, 17, 400, rgba(IVORY, 0.6));

  // Avatar with ringing halo
  const cy = 330;
  if (missed < 1) {
    for (let i = 0; i < 3; i++) {
      const phase = ((frame + i * 14) % 42) / 42;
      ctx.strokeStyle = rgba(BRAND_GREEN, (1 - phase) * 0.45 * (1 - missed));
      ctx.lineWidth = 2 * U;
      ctx.beginPath();
      ctx.arc(195 * U, cy * U, (52 + phase * 60) * U, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#26342c";
  ctx.beginPath();
  ctx.arc(195 * U, cy * U, 52 * U, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, "DW", 195, cy + 13, 36, 600, IVORY);

  // Missed call stamp
  if (missed > 0) {
    ctx.globalAlpha = missed;
    rrect(ctx, 95, 430, 200, 44, 22);
    ctx.fillStyle = rgba(MISSED_RED, 0.14);
    ctx.fill();
    phoneGlyph(ctx, 128, 453, 16, MISSED_RED, Math.PI * 0.75);
    text(ctx, "No answer", 210, 458, 15, 600, MISSED_RED);
    ctx.globalAlpha = 1;
  }

  // Answer / decline buttons, gently shaking with the ring
  const buttons = 1 - missed;
  if (buttons > 0) {
    ctx.globalAlpha = buttons;
    const wobble = Math.sin(frame * 0.9) * (frame % 42 < 20 ? 0.12 : 0);
    ctx.fillStyle = MISSED_RED;
    ctx.beginPath();
    ctx.arc(95 * U, 720 * U, 36 * U, 0, Math.PI * 2);
    ctx.fill();
    phoneGlyph(ctx, 95, 718, 30, "#fff", Math.PI * 0.75);
    ctx.fillStyle = BRAND_GREEN;
    ctx.beginPath();
    ctx.arc(295 * U, 720 * U, 36 * U, 0, Math.PI * 2);
    ctx.fill();
    phoneGlyph(ctx, 295, 716, 30, "#fff", wobble);
    text(ctx, "Decline", 95, 782, 14, 500, rgba(IVORY, 0.7));
    text(ctx, "Accept", 295, 782, 14, 500, rgba(IVORY, 0.7));
    ctx.globalAlpha = 1;
  }
}

function waveformOrb(ctx: Ctx, frame: number, cx: number, cy: number, radius: number, intensity: number) {
  const bars = 96;
  for (let i = 0; i < bars; i++) {
    const a = (i / bars) * Math.PI * 2;
    // Each bar listens to the voice a moment earlier, so energy travels around the ring.
    const v = voiceAt(frame - (i % 24) * 0.25);
    const shimmer = 0.55 + 0.45 * Math.sin(i * 1.7 + frame * 0.35) * Math.sin(i * 0.53 - frame * 0.21);
    const len = (4 + v.amp * 46 * shimmer) * intensity;
    const color = v.speaker === "caller" ? IVORY : BRAND_GREEN;
    ctx.strokeStyle = rgba(color, 0.35 + v.amp * 0.65);
    ctx.lineWidth = 2.4 * U;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo((cx + Math.cos(a) * radius) * U, (cy + Math.sin(a) * radius) * U);
    ctx.lineTo((cx + Math.cos(a) * (radius + len)) * U, (cy + Math.sin(a) * (radius + len)) * U);
    ctx.stroke();
  }
  const v = voiceAt(frame);
  const g = ctx.createRadialGradient(cx * U, cy * U, 0, cx * U, cy * U, radius * U);
  g.addColorStop(0, rgba(BRAND_GREEN, 0.55 + v.amp * 0.3));
  g.addColorStop(0.7, rgba(BRAND_GREEN, 0.12));
  g.addColorStop(1, rgba(BRAND_GREEN, 0));
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx * U, cy * U, radius * U, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, "R", cx, cy + 12, 34, 800, "#fff");
}

function wrapWords(ctx: Ctx, words: { w: string; a: number }[], x: number, y: number, maxW: number, size: number, weight: number, color: string, lineH: number) {
  font(ctx, size, weight);
  ctx.textAlign = "left";
  let cx = x;
  let cy = y;
  for (const { w, a } of words) {
    const width = ctx.measureText(w + " ").width / U;
    if (cx + width > x + maxW) {
      cx = x;
      cy += lineH;
    }
    ctx.fillStyle = rgba(color, a);
    ctx.fillText(w, cx * U, cy * U);
    cx += width;
  }
}

function conversation(ctx: Ctx, frame: number) {
  background(ctx, "#0a1a11", "#030504");
  statusBar(ctx, "2:14");
  const secs = Math.max(0, Math.floor((frame - T.answered) / 30));
  ctx.fillStyle = BRAND_GREEN;
  ctx.beginPath();
  ctx.arc(110 * U, 87 * U, 4.5 * U, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, "Recepta answered", 122, 92, 15, 600, IVORY, "left");
  text(ctx, `00:${String(secs).padStart(2, "0")}`, 195, 118, 14, 500, rgba(IVORY, 0.5));
  text(ctx, "Dana Whitfield", 195, 150, 22, 600, IVORY);

  const intro = ramp(frame, T.answered, T.voice + 10);
  waveformOrb(ctx, frame, 195, 330, 70 + (1 - intro) * 20, intro);

  // Live transcript: last two lines, words appear as they are spoken
  let y = 520;
  CONVERSATION.forEach((line, li) => {
    if (frame < LINE_STARTS[li]) return;
    const isAi = line.speaker === "ai";
    text(ctx, isAi ? "Recepta" : "Dana", 36, y, 12, 700, isAi ? BRAND_GREEN : rgba(IVORY, 0.55), "left");
    const words = line.text.split(" ").map((w, wi) => ({ w, a: ramp(frame, WORD_STARTS[li][wi], WORD_STARTS[li][wi] + 5) }));
    wrapWords(ctx, words, 36, y + 30, 320, 19, 500, IVORY, 27);
    y += 130;
  });
}

const FIELDS = [
  { label: "Caller", value: "Dana Whitfield" },
  { label: "Phone", value: "(416) 555-0142" },
  { label: "Address", value: "42 Birchmount Rd" },
  { label: "Issue", value: "Basement flooding" },
];

function capture(ctx: Ctx, frame: number) {
  background(ctx, "#0a1a11", "#030504");
  statusBar(ctx, "2:15");
  text(ctx, "Call details", 36, 96, 26, 700, IVORY, "left");
  text(ctx, "Captured by Recepta", 36, 122, 14, 500, BRAND_GREEN, "left");

  FIELDS.forEach((f, i) => {
    const start = T.capture + 8 + i * 13;
    const appear = ramp(frame, start, start + 10);
    if (appear <= 0) return;
    const y = 160 + i * 92;
    ctx.globalAlpha = appear;
    rrect(ctx, 24, y + (1 - appear) * 12, 342, 76, 16);
    ctx.fillStyle = rgba(IVORY, 0.05);
    ctx.fill();
    ctx.strokeStyle = rgba(IVORY, 0.08);
    ctx.lineWidth = 1 * U;
    ctx.stroke();
    text(ctx, f.label, 42, y + 30 + (1 - appear) * 12, 13, 500, rgba(IVORY, 0.5), "left");
    const chars = Math.floor(ramp(frame, start + 4, start + 20, easeInOut) * f.value.length);
    text(ctx, f.value.slice(0, chars), 42, y + 58 + (1 - appear) * 12, 19, 600, IVORY, "left");
    const done = ramp(frame, start + 18, start + 28);
    if (done > 0) {
      ctx.fillStyle = rgba(BRAND_GREEN, 0.16 * done);
      ctx.beginPath();
      ctx.arc(338 * U, (y + 38) * U, 14 * U, 0, Math.PI * 2);
      ctx.fill();
      check(ctx, 338, y + 38, 14, done, BRAND_GREEN);
    }
    ctx.globalAlpha = 1;
  });

  const urgent = ramp(frame, T.capture + 66, T.capture + 78);
  if (urgent > 0) {
    ctx.globalAlpha = urgent;
    rrect(ctx, 24, 540, 150, 40, 20);
    ctx.fillStyle = "rgba(255, 181, 71, 0.14)";
    ctx.fill();
    text(ctx, "Emergency", 99, 566, 15, 700, "#FFB547");
    ctx.globalAlpha = 1;
  }
}

const SLOTS = [
  { time: "8:30 PM", who: "Busy", busy: true },
  { time: "9:30 PM", who: "Busy", busy: true },
  { time: "10:30 PM", who: "Dana Whitfield", busy: false },
  { time: "11:30 PM", who: "Open", busy: false },
];

function booking(ctx: Ctx, frame: number) {
  background(ctx, "#0a1a11", "#030504");
  statusBar(ctx, "2:15");
  text(ctx, "Tonight", 36, 96, 26, 700, IVORY, "left");
  text(ctx, "On-call plumber: Marco", 36, 122, 14, 500, rgba(IVORY, 0.55), "left");

  const fill = ramp(frame, T.booking + 22, T.booking + 40, easeInOut);
  SLOTS.forEach((s, i) => {
    const y = 160 + i * 84;
    const target = i === 2;
    text(ctx, s.time, 36, y + 40, 14, 600, rgba(IVORY, 0.55), "left");
    rrect(ctx, 120, y + 10, 246, 62, 14);
    ctx.fillStyle = s.busy ? rgba(IVORY, 0.06) : rgba(IVORY, 0.02);
    ctx.fill();
    ctx.strokeStyle = rgba(IVORY, 0.08);
    ctx.lineWidth = 1 * U;
    ctx.stroke();
    if (target && fill > 0) {
      ctx.save();
      rrect(ctx, 120, y + 10, 246, 62, 14);
      ctx.clip();
      ctx.fillStyle = BRAND_GREEN;
      ctx.fillRect(120 * U, (y + 10) * U, 246 * fill * U, 62 * U);
      ctx.restore();
      text(ctx, "Dana Whitfield", 138, y + 38, 16, 700, "#03170a", "left");
      text(ctx, "Emergency visit", 138, y + 58, 13, 500, "rgba(3, 23, 10, 0.7)", "left");
    } else {
      text(ctx, target ? "Open" : s.who, 138, y + 47, 15, 500, rgba(IVORY, s.busy ? 0.45 : 0.3), "left");
    }
  });

  const done = ramp(frame, T.booking + 40, T.booking + 56);
  if (done > 0) {
    const y = 520 + (1 - done) * 20;
    ctx.globalAlpha = done;
    rrect(ctx, 24, y, 342, 120, 20);
    ctx.fillStyle = rgba(BRAND_GREEN, 0.1);
    ctx.fill();
    ctx.strokeStyle = rgba(BRAND_GREEN, 0.35);
    ctx.stroke();
    ctx.fillStyle = BRAND_GREEN;
    ctx.beginPath();
    ctx.arc(66 * U, (y + 46) * U, 20 * U, 0, Math.PI * 2);
    ctx.fill();
    check(ctx, 66, y + 46, 20, ramp(frame, T.booking + 46, T.booking + 60), "#03170a");
    text(ctx, "Appointment booked", 100, y + 44, 18, 700, IVORY, "left");
    text(ctx, "Tonight, 10:30 PM", 100, y + 68, 14, 500, rgba(IVORY, 0.65), "left");
    text(ctx, "Confirmation texted to Dana", 44, y + 102, 13, 500, BRAND_GREEN, "left");
    ctx.globalAlpha = 1;
  }
}

export function drawBusinessScreen(ctx: Ctx, frame: number) {
  ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);
  if (frame < T.answered + 14) incoming(ctx, frame);
  if (frame >= T.answered && frame < T.capture) {
    // Recepta takes over with a green wipe rising from the answer button.
    const wipe = ramp(frame, T.answered, T.answered + 14, easeInOut);
    ctx.save();
    ctx.beginPath();
    ctx.arc(295 * U, 720 * U, wipe * 1500 * U, 0, Math.PI * 2);
    ctx.clip();
    conversation(ctx, frame);
    ctx.restore();
  }
  if (frame >= T.capture && frame < T.booking) {
    const k = ramp(frame, T.capture, T.capture + 10);
    conversation(ctx, frame);
    ctx.globalAlpha = k;
    capture(ctx, frame);
    ctx.globalAlpha = 1;
  }
  if (frame >= T.booking) {
    const k = ramp(frame, T.booking, T.booking + 10);
    capture(ctx, frame);
    ctx.globalAlpha = k;
    booking(ctx, frame);
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------------
// Owner's phone (on the nightstand)
// ---------------------------------------------------------------------------

export function drawOwnerScreen(ctx: Ctx, frame: number) {
  ctx.clearRect(0, 0, SCREEN_W, SCREEN_H);
  const wake = ramp(frame, T.owner + 8, T.owner + 20);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  if (wake <= 0) return;
  ctx.globalAlpha = wake;
  const g = ctx.createRadialGradient(SCREEN_W * 0.3, SCREEN_H * 0.85, 0, SCREEN_W * 0.3, SCREEN_H * 0.85, SCREEN_H);
  g.addColorStop(0, "#0f3b22");
  g.addColorStop(0.55, "#07160d");
  g.addColorStop(1, "#020403");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
  statusBar(ctx, "");
  text(ctx, "Thursday, December 10", 195, 118, 17, 500, rgba(IVORY, 0.75));
  text(ctx, "2:16", 195, 210, 88, 300, IVORY);

  const slide = ramp(frame, T.owner + 22, T.owner + 36);
  if (slide > 0) {
    const y = 260 + (1 - slide) * -60;
    ctx.globalAlpha = wake * slide;
    rrect(ctx, 16, y, 358, 132, 24);
    ctx.fillStyle = "rgba(40, 48, 44, 0.92)";
    ctx.fill();
    rrect(ctx, 32, y + 18, 34, 34, 9);
    ctx.fillStyle = BRAND_GREEN;
    ctx.fill();
    text(ctx, "R", 49, y + 42, 19, 800, "#03170a");
    text(ctx, "RECEPTA", 78, y + 40, 12, 600, rgba(IVORY, 0.6), "left");
    text(ctx, "now", 356, y + 40, 12, 500, rgba(IVORY, 0.5), "right");
    text(ctx, "New emergency booking", 32, y + 78, 17, 700, IVORY, "left");
    text(ctx, "Dana Whitfield, basement flooding.", 32, y + 100, 15, 400, rgba(IVORY, 0.85), "left");
    text(ctx, "Tonight 10:30 PM. Summary inside.", 32, y + 120, 15, 400, rgba(IVORY, 0.85), "left");
  }
  ctx.globalAlpha = 1;
}

export { easeOut };
