import * as THREE from "three";
import { gsap } from "../../motion/gsap";
import { runWhileVisible, type Quality } from "../../scene/gl";
import { createRenderer, studioEnvironment } from "../../scene/glThree";
import type { SheetArt } from "./bookPages";

/**
 * A leather-bound book with real page sheets. Each sheet is a bent strip whose
 * curvature is integrated along its width every frame, so pages roll from the
 * spine like paper instead of hinging like card.
 */

const PW = 1;
const PH = 1500 / 1100;
const SX = 48;
const SY = 14;
const GAP = 0.0045;

type Sheet = {
  group: THREE.Group;
  geo: THREE.PlaneGeometry;
  rest: Float32Array;
  state: { t: number; dir: number; lift: number };
  stiff: number;
  index: number;
};

export type BookApi = {
  goTo: (spread: number, opts?: { duration?: number }) => void;
  next: () => void;
  prev: () => void;
  count: number;
  dispose: () => void;
};

export function createBook(canvas: HTMLCanvasElement, host: HTMLElement, art: SheetArt[], opts: { quality: Quality; onChange: (spread: number) => void }): BookApi {
  const high = opts.quality === "high";
  const renderer = createRenderer(canvas, opts.quality, { antialias: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMappingExposure = 1.0;
  const scene = new THREE.Scene();
  const env = studioEnvironment(renderer);
  scene.environment = env;
  scene.environmentIntensity = 0.55;
  scene.environmentRotation.set(0.9, 0.6, 0);

  const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 30);
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  const book = new THREE.Group();
  book.rotation.x = -0.62;
  const rig = new THREE.Group(); // slides so the closed cover, then the open spread, sit centred
  rig.add(book);
  scene.add(rig);

  const tex = (c: HTMLCanvasElement, flip = false) => {
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = maxAniso;
    if (flip) { t.wrapS = THREE.RepeatWrapping; t.repeat.x = -1; t.offset.x = 1; }
    return t;
  };
  const disposables: { dispose: () => void }[] = [];

  /* ---------- Back board, page block with gilded edges ---------- */
  const leather = new THREE.MeshStandardMaterial({ color: "#0c2219", roughness: 0.62, metalness: 0.05 });
  const gilt = new THREE.MeshStandardMaterial({ color: "#d9a54f", roughness: 0.28, metalness: 1 });
  const paperEdge = new THREE.MeshStandardMaterial({ color: "#e9dfc9", roughness: 0.9 });
  disposables.push(leather, gilt, paperEdge);

  const board = new THREE.Mesh(new THREE.BoxGeometry(PW * 1.04, PH * 1.04, 0.022), leather);
  board.position.set(PW * 0.52, 0, -0.03);
  board.receiveShadow = true;
  book.add(board);
  const leftBoard = board.clone();
  leftBoard.position.x = -PW * 0.52;
  leftBoard.visible = false;
  book.add(leftBoard);
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, PH * 1.04, 16, 1, true, Math.PI, Math.PI), leather);
  spine.position.set(0, 0, -0.02);
  book.add(spine);
  // Page block: gilt on the three open edges, paper top.
  const block = new THREE.Mesh(new THREE.BoxGeometry(PW * 0.985, PH * 0.985, 0.022), [gilt, paperEdge, gilt, gilt, paperEdge, paperEdge]);
  block.position.set(PW * 0.5, 0, -0.008);
  block.castShadow = true;
  block.receiveShadow = true;
  book.add(block);
  const leftBlock = block.clone();
  leftBlock.position.x = -PW * 0.5;
  leftBlock.material = [paperEdge, gilt, gilt, gilt, paperEdge, paperEdge];
  leftBlock.scale.z = 0.001;
  book.add(leftBlock);
  [board.geometry, spine.geometry, block.geometry].forEach((g) => disposables.push(g));

  /* ---------- Sheets ---------- */
  const sheets: Sheet[] = art.map((a, i) => {
    const geo = new THREE.PlaneGeometry(PW, PH, SX, SY);
    geo.translate(PW / 2, 0, 0);
    const rest = (geo.attributes.position.array as Float32Array).slice();
    const isCover = i === 0;
    const frontMat = new THREE.MeshStandardMaterial({
      map: tex(a.front),
      roughness: isCover ? 0.5 : 0.92,
      metalness: 0,
      side: THREE.FrontSide,
      ...(a.frontBump ? {
        bumpMap: tex(a.frontBump), bumpScale: 2.2,
        metalnessMap: tex(a.frontBump), metalness: 1,
      } : {}),
    });
    const backMat = new THREE.MeshStandardMaterial({ map: tex(a.back, true), roughness: isCover ? 0.7 : 0.92, side: THREE.BackSide });
    disposables.push(geo, frontMat, backMat, frontMat.map!, backMat.map!);
    if (frontMat.bumpMap) disposables.push(frontMat.bumpMap);
    const group = new THREE.Group();
    const f = new THREE.Mesh(geo, frontMat);
    const b = new THREE.Mesh(geo, backMat);
    [f, b].forEach((m) => { m.castShadow = true; m.receiveShadow = true; group.add(m); });
    book.add(group);
    return { group, geo, rest, state: { t: 0, dir: 1, lift: 0 }, stiff: isCover ? 0.18 : 1, index: i };
  });
  const N = sheets.length;

  function bend(s: Sheet) {
    const { t, dir, lift } = s.state;
    const pos = s.geo.attributes.position.array as Float32Array;
    const base = t * Math.PI;
    const arc = Math.sin(Math.PI * t);
    const curlK = (0.95 * arc + lift) * s.stiff;
    const ds = PW / SX;
    const zOff = THREE.MathUtils.lerp((N - s.index) * GAP, (s.index + 1) * GAP, THREE.MathUtils.smoothstep(t, 0.35, 0.65));
    for (let j = 0; j <= SY; j++) {
      const y = s.rest[(j * (SX + 1)) * 3 + 1];
      const corner = 1 + 0.55 * dir * (y / PH);
      let x = 0, z = 0;
      for (let i = 0; i <= SX; i++) {
        const k = (j * (SX + 1) + i) * 3;
        if (i > 0) {
          const u = (i - 0.5) / SX;
          // The free edge lags behind the spine, as paper does.
          const theta = base - dir * curlK * Math.pow(u, 1.6) * corner;
          x += Math.cos(theta) * ds;
          z += Math.sin(theta) * ds;
        }
        pos[k] = x;
        pos[k + 1] = y;
        pos[k + 2] = z + zOff;
      }
    }
    s.geo.attributes.position.needsUpdate = true;
    s.geo.computeVertexNormals();
  }

  /* ---------- Light ---------- */
  const key = new THREE.DirectionalLight("#ffe7c2", 2.4);
  key.position.set(-1.6, 2.4, 3.2);
  key.castShadow = true;
  key.shadow.mapSize.set(high ? 2048 : 1024, high ? 2048 : 1024);
  key.shadow.camera.left = -1.6; key.shadow.camera.right = 1.6;
  key.shadow.camera.top = 1.4; key.shadow.camera.bottom = -1.4;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.015;
  key.shadow.radius = 5;
  const warm = new THREE.PointLight("#dfa94e", 0.9, 6);
  warm.position.set(1.4, -0.4, 1.2);
  scene.add(key, warm, new THREE.AmbientLight("#f4eee3", 0.35));

  /* ---------- Camera ---------- */
  const cam = { x: 0, y: 0, dolly: 0 };
  let baseDist = 3;
  const resize = () => {
    const w = host.clientWidth, h = host.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const half = THREE.MathUtils.degToRad(camera.fov / 2);
    const fitW = (PW * 2.25) / 2 / (Math.tan(half) * camera.aspect);
    const fitH = (PH * 0.95) / 2 / Math.tan(half);
    baseDist = Math.max(fitW, fitH) * 1.22;
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  let pointerX = 0, pointerY = 0;
  function render() {
    for (const s of sheets) bend(s);
    leftBoard.visible = sheets[0].state.t > 0.5;
    // Pages pile up on the left as they turn.
    const turned = sheets.reduce((a, s) => a + s.state.t, 0) - sheets[0].state.t;
    leftBlock.scale.z = Math.max(0.001, Math.min(1, turned / Math.max(1, N - 1)) * 0.8);
    leftBlock.visible = sheets[0].state.t > 0.5;
    leftBlock.position.z = -0.008 - (1 - leftBlock.scale.z) * 0.011;
    camera.position.set(cam.x + pointerX * 0.08, 0.15 + cam.y + pointerY * 0.05, baseDist * (1 + cam.dolly));
    camera.lookAt(cam.x * 0.6, -0.02, 0);
    renderer.render(scene, camera);
  }

  /* ---------- Turning ---------- */
  let spread = 0;
  const openX = () => (spread === 0 ? -PW / 2 : 0);
  rig.position.x = -PW / 2;

  function goTo(target: number, o: { duration?: number } = {}) {
    target = Math.max(0, Math.min(N - 1, target));
    if (target === spread) return;
    const forward = target > spread;
    const from = spread;
    spread = target;
    const dur = o.duration ?? 1.25;
    // Turn every sheet between the two spreads, staggered like a riffle.
    const order = forward ? range(from, target) : range(target, from).reverse();
    order.forEach((i, k) => {
      const s = sheets[i];
      s.state.dir = forward ? 1 : -1;
      gsap.to(s.state, { t: forward ? 1 : 0, duration: dur, delay: k * 0.12, ease: "power2.inOut", overwrite: true });
    });
    gsap.to(rig.position, { x: openX(), duration: dur * 1.1, ease: "power3.inOut", overwrite: true });
    // A quiet camera breath toward the turning page.
    gsap.timeline({ overwrite: true })
      .to(cam, { x: (forward ? 0.12 : -0.12), y: 0.05, dolly: 0.05, duration: dur * 0.5, ease: "sine.inOut" })
      .to(cam, { x: 0, y: 0, dolly: 0, duration: dur * 0.7, ease: "sine.inOut" });
    opts.onChange(spread);
  }

  /* ---------- Drag to turn ---------- */
  let drag: { x: number; sheet: Sheet; forward: boolean; moved: boolean; t0: number } | null = null;
  const onDown = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const rightHalf = e.clientX > r.left + r.width / 2;
    const forward = spread === 0 || rightHalf;
    if (forward ? spread >= N - 1 : spread <= 0) { drag = null; return; }
    const idx = forward ? spread : spread - 1;
    const sheet = sheets[idx];
    gsap.killTweensOf(sheet.state);
    drag = { x: e.clientX, sheet, forward, moved: false, t0: sheet.state.t };
    sheet.state.dir = forward ? 1 : -1;
    canvas.setPointerCapture(e.pointerId);
  };
  const onMove = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    pointerX = (e.clientX - r.left) / r.width - 0.5;
    pointerY = -((e.clientY - r.top) / r.height - 0.5);
    if (!drag) {
      canvas.style.cursor = spread === 0 || (e.clientX > r.left + r.width / 2 ? spread < N - 1 : spread > 0) ? "grab" : "default";
      return;
    }
    canvas.style.cursor = "grabbing";
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 6) drag.moved = true;
    const p = Math.max(0, Math.min(1, Math.abs(dx) / (r.width * 0.5)));
    drag.sheet.state.t = drag.forward ? (dx < 0 ? p : 0) : (dx > 0 ? 1 - p : 1);
    drag.sheet.state.lift = 0.35 * Math.sin(Math.PI * drag.sheet.state.t);
  };
  const onUp = (e: PointerEvent) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    canvas.releasePointerCapture?.(e.pointerId);
    gsap.to(d.sheet.state, { lift: 0, duration: 0.6, ease: "power2.out" });
    if (!d.moved) {
      // A click: right half reads on, left half goes back.
      d.sheet.state.t = d.t0;
      if (d.forward) goTo(spread + 1); else goTo(spread - 1);
      return;
    }
    const committed = d.forward ? d.sheet.state.t > 0.3 : d.sheet.state.t < 0.7;
    if (committed) {
      spread += d.forward ? 1 : -1;
      gsap.to(d.sheet.state, { t: d.forward ? 1 : 0, duration: 0.7, ease: "power2.out" });
      gsap.to(rig.position, { x: openX(), duration: 0.9, ease: "power3.inOut" });
      opts.onChange(spread);
    } else {
      gsap.to(d.sheet.state, { t: d.forward ? 0 : 1, duration: 0.6, ease: "power2.out" });
    }
  };
  canvas.addEventListener("pointerdown", onDown);
  canvas.addEventListener("pointermove", onMove);
  canvas.addEventListener("pointerup", onUp);
  canvas.addEventListener("pointercancel", onUp);

  const stop = runWhileVisible(host, gsap.ticker, render);
  render();

  return {
    goTo,
    next: () => goTo(spread + 1),
    prev: () => goTo(spread - 1),
    count: N,
    dispose() {
      stop();
      ro.disconnect();
      canvas.removeEventListener("pointerdown", onDown);
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("pointerup", onUp);
      canvas.removeEventListener("pointercancel", onUp);
      sheets.forEach((s) => gsap.killTweensOf(s.state));
      gsap.killTweensOf([rig.position, cam]);
      disposables.forEach((d) => d.dispose());
      env.dispose();
      renderer.dispose();
    },
  };
}

function range(a: number, b: number) {
  const out: number[] = [];
  for (let i = a; i < b; i++) out.push(i);
  return out;
}
