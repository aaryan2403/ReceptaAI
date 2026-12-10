// A procedural smartphone: brushed-titanium frame, glass front and back, camera module,
// side buttons and an emissive screen whose UI is drawn per frame. No external model files.
import { RoundedBox } from "@react-three/drei";
import type { ThreeElements } from "@react-three/fiber";
import { useMemo } from "react";
import * as THREE from "three";
import { SCREEN_H, SCREEN_W } from "./screens";

const W = 0.76;
const H = 1.6;
const D = 0.085;
const SCREEN_INSET = 0.034;

function roundedRectShape(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export function usePhoneScreen(draw: (ctx: CanvasRenderingContext2D, frame: number) => void, frame: number) {
  const { canvas, texture } = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = SCREEN_W;
    c.height = SCREEN_H;
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return { canvas: c, texture: t };
  }, []);
  // Drawn during render on purpose: the texture must match this exact frame.
  useMemo(() => {
    const ctx = canvas.getContext("2d")!;
    draw(ctx, frame);
    texture.needsUpdate = true;
  }, [canvas, texture, draw, frame]);
  return texture;
}

export const Phone: React.FC<{
  screen: THREE.Texture;
  screenGlow?: number;
  frameColor?: string;
} & ThreeElements["group"]> = ({ screen, screenGlow = 1, frameColor = "#4a4d50", ...group }) => {
  const screenGeom = useMemo(() => {
    const g = new THREE.ShapeGeometry(roundedRectShape(W - SCREEN_INSET * 2, H - SCREEN_INSET * 2, 0.08), 24);
    // ShapeGeometry UVs are in shape units; remap to 0..1.
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / (W - SCREEN_INSET * 2) + 0.5, pos.getY(i) / (H - SCREEN_INSET * 2) + 0.5);
    }
    return g;
  }, []);
  const bodyGeom = useMemo(() => {
    const bev = 0.03;
    const g = new THREE.ExtrudeGeometry(roundedRectShape(W - bev * 2, H - bev * 2, 0.11 - bev), {
      depth: D - bev * 2,
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 10,
      curveSegments: 40,
    });
    g.translate(0, 0, -(D - bev * 2) / 2);
    g.computeVertexNormals();
    return g;
  }, []);
  const glassGeom = useMemo(() => new THREE.ShapeGeometry(roundedRectShape(W - 0.05, H - 0.05, 0.095), 24), []);

  return (
    <group {...group}>
      {/* Frame */}
      <mesh geometry={bodyGeom} castShadow receiveShadow>
        <meshPhysicalMaterial color={frameColor} metalness={0.92} roughness={0.32} clearcoat={0.4} clearcoatRoughness={0.25} />
      </mesh>

      {/* Front: black glass, screen, glass reflection layer */}
      <mesh geometry={glassGeom} position={[0, 0, D / 2 + 0.0008]}>
        <meshPhysicalMaterial color="#050606" roughness={0.18} metalness={0.1} clearcoat={1} clearcoatRoughness={0.04} />
      </mesh>
      <mesh geometry={screenGeom} position={[0, 0, D / 2 + 0.0016]}>
        <meshBasicMaterial map={screen} toneMapped={false} color={[screenGlow, screenGlow, screenGlow]} />
      </mesh>
      <mesh geometry={glassGeom} position={[0, 0, D / 2 + 0.0026]}>
        <meshPhysicalMaterial transparent opacity={0.14} color="#000000" roughness={0.02} metalness={0} clearcoat={1} reflectivity={0.9} depthWrite={false} />
      </mesh>
      {/* Camera cut-out on the screen */}
      <mesh position={[0, H / 2 - 0.085, D / 2 + 0.0032]}>
        <planeGeometry args={[0.17, 0.05]} />
        <meshBasicMaterial color="#000" />
      </mesh>
      <mesh position={[-0.085, H / 2 - 0.085, D / 2 + 0.0033]}>
        <circleGeometry args={[0.025, 24]} />
        <meshBasicMaterial color="#000" />
      </mesh>
      <mesh position={[0.085, H / 2 - 0.085, D / 2 + 0.0033]}>
        <circleGeometry args={[0.025, 24]} />
        <meshBasicMaterial color="#000" />
      </mesh>

      {/* Back glass */}
      <mesh geometry={glassGeom} position={[0, 0, -D / 2 - 0.0008]} rotation={[0, Math.PI, 0]}>
        <meshPhysicalMaterial color="#1b2420" roughness={0.42} metalness={0.2} clearcoat={0.8} clearcoatRoughness={0.3} />
      </mesh>
      {/* Camera module */}
      <group position={[-W / 2 + 0.2, H / 2 - 0.2, -D / 2 - 0.012]}>
        <RoundedBox args={[0.3, 0.3, 0.02]} radius={0.06} smoothness={6} castShadow>
          <meshPhysicalMaterial color="#1f2724" roughness={0.25} metalness={0.4} clearcoat={1} />
        </RoundedBox>
        {[
          [-0.065, 0.065],
          [0.065, -0.005],
          [-0.065, -0.075],
        ].map(([x, y], i) => (
          <group key={i} position={[x, y, -0.02]} rotation={[Math.PI / 2, 0, 0]}>
            <mesh castShadow>
              <cylinderGeometry args={[0.052, 0.055, 0.03, 40]} />
              <meshPhysicalMaterial color="#6d7174" metalness={1} roughness={0.2} />
            </mesh>
            <mesh position={[0, -0.016, 0]}>
              <cylinderGeometry args={[0.037, 0.037, 0.004, 40]} />
              <meshPhysicalMaterial color="#05070a" roughness={0.02} metalness={0.3} clearcoat={1} />
            </mesh>
          </group>
        ))}
      </group>

      {/* Side buttons */}
      <RoundedBox args={[0.012, 0.22, 0.03]} radius={0.005} position={[W / 2 + 0.004, 0.32, 0]}>
        <meshPhysicalMaterial color={frameColor} metalness={0.95} roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.012, 0.13, 0.03]} radius={0.005} position={[-W / 2 - 0.004, 0.42, 0]}>
        <meshPhysicalMaterial color={frameColor} metalness={0.95} roughness={0.3} />
      </RoundedBox>
      <RoundedBox args={[0.012, 0.13, 0.03]} radius={0.005} position={[-W / 2 - 0.004, 0.25, 0]}>
        <meshPhysicalMaterial color={frameColor} metalness={0.95} roughness={0.3} />
      </RoundedBox>
    </group>
  );
};
