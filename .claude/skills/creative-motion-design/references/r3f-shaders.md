# Three.js, React Three Fiber and GLSL

## Canvas setup

```tsx
import { Canvas } from "@react-three/fiber";
import { AdaptiveDpr, PerformanceMonitor, Preload } from "@react-three/drei";

<div className="fixed inset-0 -z-10" aria-hidden="true">
  <Canvas
    dpr={[1, 2]}
    gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
    camera={{ position: [0, 0, 5], fov: 35 }}
    frameloop={reduced ? "demand" : "always"}
  >
    <PerformanceMonitor onDecline={() => setQuality("low")} />
    <AdaptiveDpr pixelated />
    <Suspense fallback={null}><Scene /></Suspense>
    <Preload all />
  </Canvas>
</div>
```

- Lazy-load the whole canvas (`React.lazy` / `next/dynamic` with `ssr: false`); show a CSS gradient or poster until ready.
- Decorative canvases get `aria-hidden` and `pointer-events: none` unless they are interactive.
- Pause when hidden: drei `<View>` or an `IntersectionObserver` toggling `frameloop`.
- Mutate refs in `useFrame((state, delta) => …)`; never `setState` per frame. Use `delta` for frame-rate independence.
- Reuse geometries/materials; dispose manually only for objects created outside JSX.

## Flowing silk shader

A plane with enough segments, displaced by layered noise in the vertex shader, shaded with a fake anisotropic sheen + fresnel in the fragment shader.

```tsx
import { shaderMaterial } from "@react-three/drei";
import { extend, useFrame, type ThreeElement } from "@react-three/fiber";
import * as THREE from "three";

const SilkMaterial = shaderMaterial(
  { uTime: 0, uScroll: 0, uMouse: new THREE.Vector2(), uColorA: new THREE.Color("#1a1030"), uColorB: new THREE.Color("#c9b6ff"), uIntensity: 1 },
  /* glsl */ `
  uniform float uTime; uniform float uScroll; uniform vec2 uMouse; uniform float uIntensity;
  varying vec3 vNormal; varying vec3 vView; varying float vFold;
  // --- simplex noise (Ashima / stegu, MIT) — paste snoise(vec3) here ---
  float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*snoise(p); p*=2.02; a*=.5;} return s; }
  vec3 displace(vec3 p){
    float t = uTime*.15 + uScroll*.8;
    float w = fbm(vec3(p.x*.6 + t, p.y*.9 - t*.6, t*.5));
    w += .25*sin(p.x*1.5 + t*2. + uMouse.x*2.);
    return p + vec3(0., 0., w*.9*uIntensity);
  }
  void main(){
    vec3 p = displace(position);
    // normal from finite differences
    float e = .01;
    vec3 px = displace(position + vec3(e,0,0)) - p;
    vec3 py = displace(position + vec3(0,e,0)) - p;
    vec3 n = normalize(cross(px, py));
    vec4 mv = modelViewMatrix * vec4(p,1.);
    vNormal = normalize(normalMatrix * n); vView = normalize(-mv.xyz); vFold = p.z;
    gl_Position = projectionMatrix * mv;
  }`,
  /* glsl */ `
  uniform vec3 uColorA; uniform vec3 uColorB;
  varying vec3 vNormal; varying vec3 vView; varying float vFold;
  void main(){
    vec3 n = normalize(vNormal);
    vec3 L = normalize(vec3(.4,.8,.6));
    vec3 H = normalize(L + vView);
    float diff = max(dot(n,L),0.)*.6 + .4;
    float sheen = pow(1. - abs(dot(n, H)), 3.);           // silky edge highlight
    float spec = pow(max(dot(n,H),0.), 60.);
    float fres = pow(1. - max(dot(n, vView), 0.), 2.5);
    vec3 col = mix(uColorA, uColorB, smoothstep(-.6,.8,vFold)) * diff;
    col += uColorB * sheen * .35 + spec * .6 + fres * .25;
    gl_FragColor = vec4(col, 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`
);
extend({ SilkMaterial });
declare module "@react-three/fiber" { interface ThreeElements { silkMaterial: ThreeElement<typeof SilkMaterial> } }

function Silk() {
  const mat = useRef<InstanceType<typeof SilkMaterial>>(null!);
  useFrame((state, dt) => {
    mat.current.uTime += dt;
    mat.current.uMouse.lerp(state.pointer, 0.05);   // smoothed pointer
  });
  return (
    <mesh rotation={[-0.4, 0, 0.2]} scale={[6, 4, 1]}>
      <planeGeometry args={[1, 1, 256, 256]} />
      <silkMaterial ref={mat} side={THREE.DoubleSide} />
    </mesh>
  );
}
```

Tuning: lower segments (128²) on mobile; drive `uScroll` from a ScrollTrigger `onUpdate` (`self.progress`) into a ref; for reduced motion set `uTime` once and render with `frameloop="demand"`. Copy `snoise` from https://github.com/stegu/webgl-noise (MIT).

## Scroll and pointer → uniforms

```ts
const scroll = useRef(0);
useGSAP(() => {
  ScrollTrigger.create({ start: 0, end: "max", onUpdate: (s) => { scroll.current = s.progress; } });
});
useFrame(() => { mat.current.uScroll = THREE.MathUtils.lerp(mat.current.uScroll, scroll.current, 0.08); });
```

Camera parallax: `state.camera.position.x = THREE.MathUtils.lerp(state.camera.position.x, state.pointer.x * 0.3, 0.05); state.camera.lookAt(0,0,0)`.

## Glass, reflections and lighting

```tsx
import { MeshTransmissionMaterial, Environment, Lightformer, Float } from "@react-three/drei";

<Float speed={1.2} rotationIntensity={0.4} floatIntensity={0.6}>
  <mesh>
    <torusKnotGeometry args={[1, 0.3, 256, 32]} />
    <MeshTransmissionMaterial
      samples={6} resolution={512} thickness={0.6} roughness={0.05}
      ior={1.4} chromaticAberration={0.05} anisotropicBlur={0.1} backside
    />
  </mesh>
</Float>
<Environment resolution={256}>
  <Lightformer form="rect" intensity={3} position={[0, 3, -2]} scale={[8, 2, 1]} />
  <Lightformer form="ring" intensity={2} position={[-3, 0, 2]} scale={2} />
</Environment>
```

- Transmission is expensive: drop `samples`/`resolution` on low quality, or swap for `meshPhysicalMaterial` with `transmission`.
- Lightformers give studio-like reflections without loading an HDR; if using an HDR, keep it ≤1k and compressed.
- Use `ContactShadows` or baked shadows instead of real-time shadow maps where possible.

## Particles

Use instancing or `points` with a custom shader; never one mesh per particle.

```tsx
const COUNT = isMobile ? 1500 : 5000;
const positions = useMemo(() => {
  const a = new Float32Array(COUNT * 3);
  for (let i = 0; i < a.length; i++) a[i] = (Math.random() - 0.5) * 10;
  return a;
}, []);
<points>
  <bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry>
  <pointsMaterial size={0.015} sizeAttenuation transparent opacity={0.7} depthWrite={false} blending={THREE.AdditiveBlending} />
</points>
```

Animate in the vertex shader (time + per-particle random attribute) rather than updating the buffer from JS. drei `<Sparkles>` covers simple cases.

## Postprocessing

```tsx
import { EffectComposer, Bloom, Noise, Vignette } from "@react-three/postprocessing";
<EffectComposer multisampling={0}>
  <Bloom mipmapBlur luminanceThreshold={0.8} intensity={0.6} />
  <Noise opacity={0.03} />
  <Vignette darkness={0.4} />
</EffectComposer>
```

Each pass costs a full-screen draw; keep to 2–3 and disable on low quality.

## Models

GLTF → compress with `npx gltfjsx model.glb --transform` (Draco/Meshopt + WebP textures), load with `useGLTF`, preload with `useGLTF.preload`. Target < 2 MB total 3D payload for a portfolio hero.
