import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { Titles } from "./overlay/Titles";
import { Scene } from "./three/Scene";
import "./fonts";

/**
 * Recepta, 20-second product film.
 * One continuous 3D shot (Three.js via React Three Fiber) with kinetic titles on top (GSAP),
 * starting and ending on black so it loops seamlessly.
 */
export const ReceptaAd: React.FC = () => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const portrait = height > width;
  return (
    <AbsoluteFill style={{ backgroundColor: "#020302" }}>
      <ThreeCanvas
        width={width}
        height={height}
        shadows="soft"
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.05, preserveDrawingBuffer: true }}
        camera={{ fov: 30, position: [0, 0, 6] }}
      >
        <Scene frame={frame} portrait={portrait} />
      </ThreeCanvas>
      {/* Subtle vignette for a lensed, cinematic frame */}
      <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.55) 100%)" }} />
      <Titles portrait={portrait} />
    </AbsoluteFill>
  );
};
