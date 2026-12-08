import * as THREE from "three";
import { gsap } from "../../motion/gsap";
import { runWhileVisible, type Quality } from "../../scene/gl";
import { createRenderer, studioEnvironment } from "../../scene/glThree";
import type { ExhibitArt } from "./galleryArt";

/**
 * A dim emerald gallery hall: smoked-glass exhibits in thin gold frames float at
 * staggered depths between slender columns. Scroll moves the camera along the hall;
 * picking an exhibit flies the camera up to it.
 */

const EW = 2.4;
const EH = 1.5;
const SP = 4.4; // spacing between exhibits along the hall

type Exhibit = {
  root: THREE.Group;
  float: THREE.Group;
  glass: THREE.Mesh;
  frameMat: THREE.MeshStandardMaterial;
  center: THREE.Vector3;
  normal: THREE.Vector3;
  hover: number;
  seed: number;
};

export type GalleryApi = {
  setProgress: (p: number) => void;
  focus: (i: number) => Promise<void>;
  unfocus: () => Promise<void>;
  screenRect: (i: number) => DOMRect;
  dispose: () => void;
};

export function createGallery(
  canvas: HTMLCanvasElement,
  host: HTMLElement,
  art: ExhibitArt[],
  opts: { quality: Quality; onHover: (i: number | null) => void; onPick: (i: number) => void },
): GalleryApi {
  const high = opts.quality === "high";
  const renderer = createRenderer(canvas, opts.quality, { antialias: true });
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor("#070d0a", 1);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog("#070d0a", 5, 19);
  const env = studioEnvironment(renderer);
  scene.environment = env;
  scene.environmentIntensity = 0.3;
  scene.environmentRotation.set(1.3, 2.2, 0);
  const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
  const disposables: { dispose: () => void }[] = [env];
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  /* ---------- Hall: reflective floor, columns with gold capitals, far arch ---------- */
  const floorMat = new THREE.MeshStandardMaterial({ color: "#08130e", roughness: 0.32, metalness: 0.35 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 60), floorMat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.45, -10);
  floor.receiveShadow = true;
  scene.add(floor);
  const colMat = new THREE.MeshStandardMaterial({ color: "#0f2219", roughness: 0.55, metalness: 0.15 });
  const goldMat = new THREE.MeshStandardMaterial({ color: "#d9a54f", roughness: 0.25, metalness: 1 });
  const colGeo = new THREE.CylinderGeometry(0.14, 0.16, 7, 24);
  const capGeo = new THREE.TorusGeometry(0.19, 0.018, 8, 40);
  disposables.push(floorMat, floor.geometry, colMat, goldMat, colGeo, capGeo);
  for (let k = 0; k < 8; k++) {
    for (const side of [-1, 1]) {
      const col = new THREE.Mesh(colGeo, colMat);
      col.position.set(side * 4.3, 2.05, 1.5 - k * SP);
      col.castShadow = high;
      col.receiveShadow = true;
      scene.add(col);
      for (const y of [-1.2, 2.6]) {
        const cap = new THREE.Mesh(capGeo, goldMat);
        cap.rotation.x = Math.PI / 2;
        cap.position.set(side * 4.3, y, 1.5 - k * SP);
        scene.add(cap);
      }
    }
  }
  // Far wall with a gilded arch: where the hall ends.
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.4, 0.025, 8, 80, Math.PI), goldMat);
  arch.position.set(0, 0.6, -art.length * SP - 3);
  scene.add(arch);
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(20, 12), new THREE.MeshStandardMaterial({ color: "#0b1913", roughness: 0.9 }));
  wall.position.set(0, 1.5, -art.length * SP - 3.2);
  scene.add(wall);
  disposables.push(arch.geometry, wall.geometry, wall.material as THREE.Material);

  /* ---------- Exhibits ---------- */
  const glassMat = high
    ? new THREE.MeshPhysicalMaterial({
      color: "#6d8a7a", roughness: 0.12, metalness: 0, transmission: 0.85, thickness: 0.3, ior: 1.45,
      attenuationColor: new THREE.Color("#10261c"), attenuationDistance: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.06,
    })
    : new THREE.MeshStandardMaterial({ color: "#0e1f17", roughness: 0.1, metalness: 0.3, transparent: true, opacity: 0.82 });
  const glassGeo = new THREE.BoxGeometry(EW, EH, 0.05);
  const faceGeo = new THREE.PlaneGeometry(EW * 0.97, EH * 0.97);
  const barH = new THREE.BoxGeometry(EW + 0.06, 0.03, 0.07);
  const barV = new THREE.BoxGeometry(0.03, EH + 0.06, 0.07);
  disposables.push(glassMat, glassGeo, faceGeo, barH, barV);

  const exhibits: Exhibit[] = art.map((a, i) => {
    const side = i % 2 === 0 ? -1 : 1;
    const root = new THREE.Group();
    root.position.set(side * 1.85, 0.15 + (i % 3) * 0.08, -i * SP);
    root.rotation.y = -side * 0.34;
    const float = new THREE.Group();
    root.add(float);

    const glass = new THREE.Mesh(glassGeo, glassMat);
    glass.castShadow = high;
    glass.userData.index = i;
    float.add(glass);

    const t = new THREE.CanvasTexture(a.canvas);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    const faceMat = new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: new THREE.Color("#ffffff"), emissiveIntensity: 0.85, transparent: true, roughness: 0.4, depthWrite: false });
    const faceMesh = new THREE.Mesh(faceGeo, faceMat);
    faceMesh.position.z = 0.03;
    float.add(faceMesh);
    disposables.push(t, faceMat);

    const frameMat = goldMat.clone();
    frameMat.emissive = new THREE.Color("#dfa94e");
    frameMat.emissiveIntensity = 0;
    disposables.push(frameMat);
    for (const [geo, x, y] of [[barH, 0, EH / 2 + 0.015], [barH, 0, -EH / 2 - 0.015], [barV, -EW / 2 - 0.015, 0], [barV, EW / 2 + 0.015, 0]] as const) {
      const bar = new THREE.Mesh(geo, frameMat);
      bar.position.set(x, y, 0);
      bar.castShadow = high;
      float.add(bar);
    }

    // A warm picture light for each exhibit.
    const spot = new THREE.SpotLight("#ffdcaa", high ? 26 : 18, 9, 0.55, 0.7, 1.6);
    spot.position.set(side * 0.2, 3.2, 2.4);
    spot.target = float;
    spot.castShadow = high;
    spot.shadow.mapSize.set(512, 512);
    spot.shadow.bias = -0.0005;
    root.add(spot);

    scene.add(root);
    root.updateMatrixWorld();
    const normal = new THREE.Vector3(0, 0, 1).applyQuaternion(root.quaternion).normalize();
    return { root, float, glass, frameMat, center: root.position.clone(), normal, hover: 0, seed: i * 1.7 };
  });
  scene.add(new THREE.AmbientLight("#2a4a3a", 0.55));
  const fill = new THREE.DirectionalLight("#9fd4b6", 0.25);
  fill.position.set(-3, 2, 4);
  scene.add(fill);

  /* ---------- Camera path: a viewpoint in front of each exhibit ---------- */
  const viewPos = exhibits.map((e) => e.center.clone().addScaledVector(e.normal, 4.4).add(new THREE.Vector3(-Math.sign(e.center.x) * 0.55, 0.3, 0)));
  const viewTgt = exhibits.map((e) => e.center.clone().add(new THREE.Vector3(-Math.sign(e.center.x) * 0.2, 0, 0)));
  const posCurve = new THREE.CatmullRomCurve3(viewPos, false, "centripetal");
  const tgtCurve = new THREE.CatmullRomCurve3(viewTgt, false, "centripetal");
  const n = exhibits.length;

  let progress = 0;
  let smoothP = 0;
  const focusState = { amt: 0, idx: 0 };
  const pathPos = new THREE.Vector3();
  const pathTgt = new THREE.Vector3();
  const closePos = new THREE.Vector3();
  const closeTgt = new THREE.Vector3();
  const lookAt = new THREE.Vector3();

  const closeDistance = () => {
    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    return Math.max((EH / 2) / Math.tan(half), (EW / 2) / (Math.tan(half) * camera.aspect)) * 1.15;
  };

  /* ---------- Pointer: hover, tilt, pick ---------- */
  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);
  let pointerIn = false;
  let hovered: number | null = null;
  let down: { x: number; y: number } | null = null;
  const toNdc = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -(((e.clientY - r.top) / r.height) * 2 - 1));
  };
  const onMove = (e: PointerEvent) => { toNdc(e); pointerIn = true; };
  const onLeave = () => { pointerIn = false; ndc.set(9, 9); };
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const onUp = (e: PointerEvent) => {
    if (!down) return;
    const moved = Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6;
    down = null;
    if (!moved && hovered !== null && focusState.amt === 0) opts.onPick(hovered);
  };
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerleave", onLeave);
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointerup", onUp);

  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let time = 0;
  const glassMeshes = exhibits.map((e) => e.glass);
  function render(dt: number) {
    time += dt;
    smoothP += (progress - smoothP) * Math.min(1, dt * 5);
    const u = n > 1 ? smoothP / (n - 1) : 0;
    posCurve.getPoint(u, pathPos);
    tgtCurve.getPoint(u, pathTgt);
    // Between exhibits the camera rises a little, like walking past a rope line.
    const between = Math.sin(Math.PI * (smoothP % 1));
    pathPos.y += between * 0.22;
    pathPos.x += ndcSmooth.x * 0.18;
    pathPos.y += ndcSmooth.y * 0.1;

    const f = focusState.amt;
    if (f > 0) {
      const e = exhibits[focusState.idx];
      e.float.getWorldPosition(closeTgt);
      closePos.copy(closeTgt).addScaledVector(e.normal, closeDistance());
      const k = f * f * (3 - 2 * f);
      camera.position.lerpVectors(pathPos, closePos, k);
      lookAt.lerpVectors(pathTgt, closeTgt, k);
    } else {
      camera.position.copy(pathPos);
      lookAt.copy(pathTgt);
    }
    camera.lookAt(lookAt);

    // Hover picking (paused while an exhibit is open).
    let hit: number | null = null;
    if (pointerIn && f === 0) {
      ray.setFromCamera(ndc, camera);
      const h = ray.intersectObjects(glassMeshes, false)[0];
      if (h) hit = h.object.userData.index as number;
    }
    if (hit !== hovered) {
      hovered = hit;
      canvas.style.cursor = hit === null ? "default" : "pointer";
      opts.onHover(hit);
    }
    exhibits.forEach((e, i) => {
      const target = i === hovered || (f > 0 && i === focusState.idx) ? 1 : 0;
      e.hover += (target - e.hover) * Math.min(1, dt * 6);
      // Selected exhibits come forward; all of them float and lean toward the cursor.
      e.float.position.z = e.hover * 0.35;
      e.float.position.y = Math.sin(time * 0.6 + e.seed) * 0.04 * (1 - f);
      e.float.rotation.y = ndcSmooth.x * 0.08 * (1 - f) + Math.sin(time * 0.4 + e.seed) * 0.015;
      e.float.rotation.x = -ndcSmooth.y * 0.05 * (1 - f);
      e.frameMat.emissiveIntensity = e.hover * 0.45;
    });
    ndcSmooth.x += ((pointerIn ? ndc.x : 0) - ndcSmooth.x) * Math.min(1, dt * 3);
    ndcSmooth.y += ((pointerIn ? ndc.y : 0) - ndcSmooth.y) * Math.min(1, dt * 3);
    renderer.render(scene, camera);
  }
  const ndcSmooth = new THREE.Vector2();

  const stop = runWhileVisible(host, gsap.ticker, render, "0px");
  render(0);

  return {
    setProgress(p) { progress = Math.max(0, Math.min(n - 1, p)); },
    focus(i) {
      focusState.idx = i;
      return new Promise((res) => {
        gsap.to(focusState, { amt: 1, duration: 1.15, ease: "power3.inOut", overwrite: true, onComplete: () => res() });
      });
    },
    unfocus() {
      return new Promise((res) => {
        gsap.to(focusState, { amt: 0, duration: 1.0, ease: "power3.inOut", overwrite: true, onComplete: () => res() });
      });
    },
    screenRect(i) {
      const e = exhibits[i];
      e.float.updateMatrixWorld();
      const r = host.getBoundingClientRect();
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const v = new THREE.Vector3((x * EW) / 2, (y * EH) / 2, 0).applyMatrix4(e.float.matrixWorld).project(camera);
        const sx = (v.x * 0.5 + 0.5) * r.width, sy = (-v.y * 0.5 + 0.5) * r.height;
        minX = Math.min(minX, sx); maxX = Math.max(maxX, sx); minY = Math.min(minY, sy); maxY = Math.max(maxY, sy);
      }
      return new DOMRect(minX, minY, maxX - minX, maxY - minY);
    },
    dispose() {
      stop();
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerleave", onLeave);
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointerup", onUp);
      gsap.killTweensOf(focusState);
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
    },
  };
}
