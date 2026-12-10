// Kinetic titles and the closing brand reveal, choreographed with a paused GSAP timeline that is
// seeked to the current frame. Seeking (never playing) keeps every render frame-exact.
import gsap from "gsap";
import { useMemo } from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { BRAND_GREEN, IVORY, MISSED_RED, T } from "../timeline";

type Title = { id: string; from: number; to: number; kicker?: string; kickerColor?: string; line: string; sub?: string };

const TITLES: Title[] = [
  { id: "t1", from: 18, to: 96, kicker: "2:14 a.m.", line: "A customer needs help." },
  { id: "t2", from: 102, to: 132, line: "No one picks up.", kickerColor: MISSED_RED },
  { id: "t3", from: 138, to: 266, line: "Recepta does.", sub: "Natural conversation, any hour of the day." },
  { id: "t4", from: 280, to: 358, line: "Every detail, captured." },
  { id: "t5", from: 370, to: 446, line: "Appointment booked." },
  { id: "t6", from: 458, to: 512, line: "And you know in seconds." },
];

const WORDMARK = "RECEPTA";

type Proxy = { in: number; out: number };

export const Titles: React.FC<{ portrait: boolean }> = ({ portrait }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const unit = Math.min(width, height) / 1080; // scale type with the frame

  const { tl, titles, brand } = useMemo(() => {
    const timeline = gsap.timeline({ paused: true });
    const titleProxies: Record<string, Proxy> = {};
    for (const t of TITLES) {
      const p: Proxy = { in: 0, out: 0 };
      titleProxies[t.id] = p;
      timeline.to(p, { in: 1, duration: 0.9, ease: "expo.out" }, t.from / fps);
      timeline.to(p, { out: 1, duration: 0.35, ease: "power2.in" }, (t.to - 10) / fps);
    }
    const letters = WORDMARK.split("").map(() => ({ in: 0 }));
    const b = { letters, line: 0, tagline: 0, url: 0, sweep: 0, black: 0, dim: 0 };
    const at = (T.brand + 8) / fps;
    timeline.to(b, { dim: 1, duration: 0.9, ease: "power2.inOut" }, (T.brand - 6) / fps);
    timeline.to(letters, { in: 1, duration: 1.1, ease: "expo.out", stagger: 0.045 }, at);
    timeline.to(b, { line: 1, duration: 0.9, ease: "power3.inOut" }, at + 0.35);
    timeline.to(b, { sweep: 1, duration: 1.2, ease: "power2.inOut" }, at + 0.5);
    timeline.to(b, { tagline: 1, duration: 0.8, ease: "expo.out" }, at + 0.7);
    timeline.to(b, { url: 1, duration: 0.8, ease: "expo.out" }, at + 0.95);
    timeline.to(b, { black: 1, duration: 0.5, ease: "power1.in" }, (T.end - 15) / fps);
    return { tl: timeline, titles: titleProxies, brand: b };
  }, [fps]);

  tl.seek(frame / fps, false);

  const pad = portrait ? 64 * unit : 110 * unit;

  return (
    <AbsoluteFill style={{ fontFamily: "Inter", color: IVORY, pointerEvents: "none" }}>
      {TITLES.map((t) => {
        const p = titles[t.id];
        if (p.in <= 0 || p.out >= 1) return null;
        return (
          <div
            key={t.id}
            style={{
              position: "absolute",
              left: pad,
              right: portrait ? pad : undefined,
              bottom: portrait ? 120 * unit : 120 * unit,
              opacity: 1 - p.out,
              translate: `0 ${-p.out * 18 * unit}px`,
              textAlign: portrait ? "center" : "left",
            }}
          >
            {t.kicker && (
              <div style={{ overflow: "hidden" }}>
                <div style={{ fontSize: 30 * unit, fontWeight: 600, color: BRAND_GREEN, translate: `0 ${(1 - p.in) * 110}%`, marginBottom: 10 * unit }}>{t.kicker}</div>
              </div>
            )}
            <div style={{ overflow: "hidden", paddingBottom: 8 * unit }}>
              <div
                style={{
                  fontSize: (portrait ? 74 : 82) * unit,
                  fontWeight: 700,
                  letterSpacing: "-0.035em",
                  lineHeight: 1.04,
                  translate: `0 ${(1 - p.in) * 110}%`,
                  color: t.kickerColor ?? IVORY,
                  textShadow: "0 2px 30px rgba(0,0,0,0.55)",
                }}
              >
                {t.line}
              </div>
            </div>
            {t.sub && (
              <div style={{ fontSize: 30 * unit, fontWeight: 500, opacity: p.in * 0.75, marginTop: 12 * unit, textShadow: "0 2px 20px rgba(0,0,0,0.6)" }}>{t.sub}</div>
            )}
          </div>
        );
      })}

      {/* The set falls into darkness before the brand appears */}
      <AbsoluteFill style={{ background: "#020302", opacity: brand.dim * 0.9 }} />

      {/* Brand reveal */}
      {brand.letters[0].in > 0 && (
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", flexDirection: "column" }}>
          <div style={{ position: "relative", fontSize: (portrait ? 190 : 230) * unit, fontWeight: 800, letterSpacing: "-0.065em", lineHeight: 0.9 }}>
            <div style={{ display: "flex", color: IVORY }}>
              {WORDMARK.split("").map((ch, i) => (
                <span key={i} style={{ display: "inline-block", overflow: "hidden", paddingBottom: "0.04em" }}>
                  <span style={{ display: "inline-block", translate: `0 ${(1 - brand.letters[i].in) * 105}%` }}>{ch}</span>
                </span>
              ))}
            </div>
            {/* A band of light passing across the finished wordmark */}
            <div
              aria-hidden
              style={{
                position: "absolute",
                inset: 0,
                display: "flex",
                paddingBottom: "0.04em",
                backgroundImage: `linear-gradient(100deg, transparent ${brand.sweep * 130 - 30}%, rgba(255,255,255,0.95) ${brand.sweep * 130 - 18}%, ${BRAND_GREEN} ${brand.sweep * 130 - 8}%, transparent ${brand.sweep * 130}%)`,
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                color: "transparent",
                opacity: brand.sweep > 0 && brand.sweep < 1 ? 1 : 0,
              }}
            >
              {WORDMARK}
            </div>
          </div>
          <div style={{ width: 520 * unit * brand.line, height: 3 * unit, background: BRAND_GREEN, marginTop: 34 * unit, borderRadius: 2 }} />
          <div style={{ marginTop: 34 * unit, fontSize: (portrait ? 36 : 40) * unit, fontWeight: 500, opacity: brand.tagline, translate: `0 ${(1 - brand.tagline) * 20 * unit}px`, textAlign: "center", paddingInline: 60 * unit }}>
            The AI front desk for home service companies.
          </div>
          <div style={{ marginTop: 18 * unit, fontSize: 30 * unit, fontWeight: 600, color: BRAND_GREEN, opacity: brand.url, translate: `0 ${(1 - brand.url) * 16 * unit}px` }}>recepta.ca</div>
        </AbsoluteFill>
      )}

      {/* Fade up from black at the start and back to black at the end, so the loop is seamless */}
      <AbsoluteFill style={{ background: "#000", opacity: Math.max(1 - frame / 22, brand.black) }} />
    </AbsoluteFill>
  );
};
