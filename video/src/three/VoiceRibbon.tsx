// The AI voice, made visible: a halo of light threads circling the phone that swell and ripple
// with the conversation. Green when Recepta speaks, warm ivory when the caller does.
import { Line } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { BRAND_GREEN, IVORY, voiceAt } from "../timeline";

const THREADS = 7;
const POINTS = 220;

export const VoiceRibbon: React.FC<{ frame: number; opacity: number; radius?: number; y?: number }> = ({ frame, opacity, radius = 1.0, y = 0.2 }) => {
  const threads = useMemo(() => {
    const out: { points: THREE.Vector3[]; colors: THREE.Color[]; width: number; alpha: number }[] = [];
    const green = new THREE.Color(BRAND_GREEN);
    const ivory = new THREE.Color(IVORY);
    for (let t = 0; t < THREADS; t++) {
      const points: THREE.Vector3[] = [];
      const colors: THREE.Color[] = [];
      const offset = (t - (THREADS - 1) / 2) / THREADS;
      for (let i = 0; i <= POINTS; i++) {
        const u = i / POINTS;
        const angle = u * Math.PI * 2;
        // Energy travels around the ring: each point hears the voice slightly later.
        const v = voiceAt(frame - u * 14);
        const env = 0.08 + v.amp;
        const wave =
          Math.sin(angle * 6 + frame * 0.22 + t * 0.7) * 0.6 +
          Math.sin(angle * 11 - frame * 0.31 + t * 1.3) * 0.3 +
          Math.sin(angle * 3 + frame * 0.05) * 0.4;
        const r = radius + offset * 0.04 + Math.sin(angle * 4 + t + frame * 0.04) * 0.02;
        points.push(new THREE.Vector3(Math.cos(angle) * r, y + wave * env * 0.14 + offset * 0.03, Math.sin(angle) * r));
        const c = (v.speaker === "caller" ? ivory : green).clone();
        colors.push(c.multiplyScalar(0.35 + v.amp * 1.4));
      }
      out.push({ points, colors, width: t === (THREADS - 1) / 2 ? 2.4 : 1.2, alpha: t === (THREADS - 1) / 2 ? 1 : 0.55 });
    }
    return out;
  }, [frame, radius, y]);

  if (opacity <= 0.001) return null;

  return (
    <group>
      {threads.map((th, i) => (
        <Line
          key={i}
          points={th.points}
          vertexColors={th.colors}
          lineWidth={th.width}
          transparent
          opacity={opacity * th.alpha}
          toneMapped={false}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      ))}
    </group>
  );
};
