// The 3D set: a dark studio with a reflective floor, soft shadows, studio light panels for
// reflections, the business phone, the owner's phone on a nightstand, and one continuous camera.
import { Environment, Lightformer, MeshReflectorMaterial } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { useCallback, useLayoutEffect, useMemo } from "react";
import { interpolate } from "remotion";
import * as THREE from "three";
import { BRAND_GREEN, MISSED_RED, T, easeInOut, ramp, voiceAt } from "../timeline";
import { Phone, usePhoneScreen } from "./Phone";
import { drawBusinessScreen, drawOwnerScreen } from "./screens";
import { VoiceRibbon } from "./VoiceRibbon";

const OWNER_POS = new THREE.Vector3(2.7, -1.03, 0.9);
const FLOOR_Y = -1.08;

// Camera path: [frame, position, look-at]. A Catmull-Rom spline through these gives one
// unbroken, continuously moving shot.
const KEYS: [number, [number, number, number], [number, number, number]][] = [
  [0, [0.9, 1.1, 6.6], [0, 0.05, 0]],
  [95, [0.3, 0.35, 3.1], [0, 0.1, 0]],
  [128, [0.1, 0.25, 3.0], [0, 0.1, 0]],
  [175, [-1.5, 0.55, 2.45], [0, 0.18, 0]],
  [235, [-2.35, 0.3, 0.95], [0, 0.18, 0]],
  [285, [-0.6, 0.25, 2.4], [0, 0.05, 0]],
  [340, [0.15, 0.3, 2.35], [0, 0.26, 0]],
  [400, [0.55, 0.12, 2.45], [0, 0.08, 0]],
  [448, [1.1, 0.1, 2.5], [0.2, -0.1, 0.1]],
  [490, [3.1, 0.55, 2.55], [2.7, -1.0, 0.9]],
  [515, [2.85, 0.75, 2.05], [2.7, -1.03, 0.9]],
  [600, [2.9, 1.4, 2.6], [2.7, -1.03, 0.9]],
];

function useCameraPath() {
  return useMemo(() => {
    const pos = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k[1])), false, "centripetal");
    const look = new THREE.CatmullRomCurve3(KEYS.map((k) => new THREE.Vector3(...k[2])), false, "centripetal");
    const frames = KEYS.map((k) => k[0]);
    const us = KEYS.map((_, i) => i / (KEYS.length - 1));
    return { pos, look, frames, us };
  }, []);
}

const CameraRig: React.FC<{ frame: number; portrait: boolean; backdrop: boolean }> = ({ frame, portrait, backdrop }) => {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const path = useCameraPath();
  useLayoutEffect(() => {
    const u = interpolate(frame, path.frames, path.us, { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
    const p = path.pos.getPoint(u);
    const l = path.look.getPoint(u);
    if (portrait) {
      // Taller frame: step back along the view direction so the phone still fits.
      p.sub(l).multiplyScalar(1.32).add(l);
    }
    // Leave room for the titles: subject sits right of centre (landscape) or high (portrait).
    const dist = p.distanceTo(l);
    const forward = l.clone().sub(p).normalize();
    const right = forward.clone().cross(new THREE.Vector3(0, 1, 0)).normalize();
    const up = right.clone().cross(forward).normalize();
    const titleRoom = backdrop ? 0 : 1 - ramp(frame, T.brand - 40, T.brand, easeInOut);
    if (portrait) l.addScaledVector(up, -0.16 * dist * titleRoom);
    else l.addScaledVector(right, -0.16 * dist * titleRoom);
    // Hand-held breathing: tiny, smooth drift.
    p.x += Math.sin(frame * 0.021) * 0.012;
    p.y += Math.sin(frame * 0.017 + 1.1) * 0.01;
    camera.position.copy(p);
    camera.fov = portrait ? 40 : 30;
    camera.near = 0.05;
    camera.far = 40;
    camera.lookAt(l);
    camera.updateProjectionMatrix();
  }, [frame, camera, path, portrait, backdrop]);
  return null;
};

export const Scene: React.FC<{ frame: number; portrait: boolean; backdrop?: boolean }> = ({ frame, portrait, backdrop = false }) => {
  const businessScreen = usePhoneScreen(useCallback(drawBusinessScreen, []), frame);
  const ownerScreen = usePhoneScreen(useCallback(drawOwnerScreen, []), frame);

  // Business phone: floats, rotates in at the start, settles, turns slightly during the call.
  const intro = ramp(frame, 0, 110, easeInOut);
  const float = Math.sin(frame * 0.05) * 0.025;
  const ring = frame < T.missed ? Math.sin(frame * 1.9) * 0.012 * (frame % 42 < 20 ? 1 : 0) : 0;
  const phoneRotY = interpolate(intro, [0, 1], [-0.75, 0]) + interpolate(frame, [T.voice, T.capture, T.booking, T.owner], [0, 0.22, 0.05, -0.1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const phoneRotX = interpolate(intro, [0, 1], [0.25, -0.06]);

  const missed = ramp(frame, T.missed, T.missed + 8) * (1 - ramp(frame, T.answered, T.answered + 12));
  const answered = ramp(frame, T.answered, T.answered + 14);
  const voice = voiceAt(frame);
  const ribbon = ramp(frame, T.answered + 6, T.voice + 20) * (1 - ramp(frame, T.capture - 10, T.capture + 14));
  const ownerWake = ramp(frame, T.owner + 8, T.owner + 22);
  const sceneFade = backdrop ? 1 : 1 - ramp(frame, T.brand, T.brand + 30, easeInOut);

  const screenLight = useMemo(() => new THREE.Color(), []);
  screenLight.set(missed > 0.4 ? MISSED_RED : BRAND_GREEN);

  return (
    <>
      <color attach="background" args={["#020302"]} />
      <fog attach="fog" args={["#020302", 4.5, 12]} />

      <Environment resolution={256} frames={1}>
        <Lightformer form="rect" intensity={4} color="#ffffff" position={[0, 4, 2]} rotation={[Math.PI / 2, 0, 0]} scale={[6, 2, 1]} />
        <Lightformer form="rect" intensity={3} color="#dfe8e2" position={[-4, 1, 1]} rotation={[0, Math.PI / 2, 0]} scale={[1.2, 6, 1]} />
        <Lightformer form="rect" intensity={2.6} color="#ffffff" position={[4, 0.6, -1]} rotation={[0, -Math.PI / 2, 0]} scale={[0.6, 6, 1]} />
        <Lightformer form="rect" intensity={3} color={BRAND_GREEN} position={[2.5, 0.5, -4]} scale={[4, 0.4, 1]} />
        <Lightformer form="ring" intensity={0.8} color="#ffffff" position={[0, 1, 5]} scale={2} />
      </Environment>

      <ambientLight intensity={0.06 * sceneFade} />
      {/* Key light with soft shadows */}
      <spotLight
        position={[-2.4, 4.2, 3.2]}
        angle={0.5}
        penumbra={0.9}
        intensity={42 * sceneFade}
        color="#f3f6f2"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.0004}
        shadow-radius={6}
      />
      {/* Green rim from behind */}
      <spotLight position={[2.6, 2.2, -3]} angle={0.6} penumbra={1} intensity={30 * sceneFade} color={BRAND_GREEN} />
      {/* Cool rim from the other side */}
      <spotLight position={[-3, 1.4, -2.6]} angle={0.6} penumbra={1} intensity={14 * sceneFade} color="#cfe0ff" />
      {/* Light thrown by the business phone's screen */}
      <pointLight position={[0, 0.1, 0.7]} distance={3} decay={2} intensity={(0.6 + missed * 1.6 + answered * voice.amp * 1.2) * sceneFade} color={screenLight} />
      {/* The owner's phone lighting up the nightstand */}
      <pointLight position={[OWNER_POS.x, OWNER_POS.y + 0.35, OWNER_POS.z]} distance={2.2} decay={2} intensity={ownerWake * 2.4 * sceneFade} color="#7dffb0" />
      <spotLight position={[4.2, 3, 3.5]} angle={0.45} penumbra={1} intensity={ramp(frame, T.booking + 60, T.owner + 20) * 18 * sceneFade} color="#f0f4f1" target-position={[OWNER_POS.x, OWNER_POS.y, OWNER_POS.z]} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />

      <CameraRig frame={frame} portrait={portrait} backdrop={backdrop} />

      {/* Floor: dark satin surface that catches reflections and shadows */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR_Y, 0]} receiveShadow>
        <planeGeometry args={[40, 40]} />
        <MeshReflectorMaterial
          blur={[400, 120]}
          resolution={1024}
          mixBlur={1}
          mixStrength={3}
          mixContrast={1}
          roughness={0.85}
          depthScale={1.1}
          minDepthThreshold={0.4}
          maxDepthThreshold={1.4}
          color="#0b0e0c"
          metalness={0.55}
        />
      </mesh>

      <Phone
        screen={businessScreen}
        screenGlow={sceneFade}
        position={[0, 0.02 + float + ring, 0]}
        rotation={[phoneRotX, phoneRotY + ring * 2, ring]}
      />
      <VoiceRibbon frame={frame} opacity={ribbon * sceneFade} radius={0.95} y={0.22} />

      {/* Owner's phone, face up on the nightstand */}
      <Phone
        screen={ownerScreen}
        screenGlow={sceneFade}
        frameColor="#8d8a84"
        position={[OWNER_POS.x, OWNER_POS.y + 0.043, OWNER_POS.z]}
        rotation={[-Math.PI / 2, 0, 0.35]}
      />
    </>
  );
};
