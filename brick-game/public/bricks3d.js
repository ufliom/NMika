// Rendu 3D des constructions : chaque brique du catalogue est modélisée en code
// (pavé + plots, pente, arche, rond, cône, fenêtre) puis posée à ses coordonnées.

import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { FORMATS, COLORS, HEIGHT, GRID, footprint } from "./catalog.js";

const GAP = 0.04;           // petit jeu entre deux briques voisines
const STUD_R = 0.3;
const STUD_H = 0.18;

const materials = new Map();
function material(color) {
  if (!materials.has(color)) {
    const transparent = color === "transparent";
    materials.set(color, new THREE.MeshStandardMaterial({
      color: COLORS[color] || "#d62828", roughness: 0.32, metalness: 0.0,
      transparent, opacity: transparent ? 0.55 : 1,
    }));
  }
  return materials.get(color);
}

const studGeo = new THREE.CylinderGeometry(STUD_R, STUD_R, STUD_H, 24);
const geoCache = new Map();
function cached(key, make) {
  if (!geoCache.has(key)) geoCache.set(key, make());
  return geoCache.get(key);
}

function addStuds(group, mat, sx, sy, top, rows = null) {
  for (let i = 0; i < sx; i++) {
    for (let j = 0; j < sy; j++) {
      if (rows && !rows(i, j)) continue;
      const s = new THREE.Mesh(studGeo, mat);
      s.position.set(i + 0.5 - sx / 2, top + STUD_H / 2, j + 0.5 - sy / 2);
      s.castShadow = true;
      group.add(s);
    }
  }
}

// Construit une brique centrée sur l'origine, dans son orientation de base (rot = 0).
function buildBrick(formatId, color) {
  const f = FORMATS[formatId] || FORMATS["brique-2x2"];
  const { sx, sy } = f;
  const H = f.h * HEIGHT;
  const mat = material(color);
  const g = new THREE.Group();
  let body;

  if (f.kind === "brique") {
    const geo = cached(`b${sx}x${sy}x${f.h}`, () => new RoundedBoxGeometry(sx - GAP, H - GAP / 2, sy - GAP, 3, Math.min(0.08, H / 4)));
    body = new THREE.Mesh(geo, mat);
    g.add(body);
    addStuds(g, mat, sx, sy, H / 2);
  } else if (f.kind === "pente") {
    // la pente descend vers l'avant (+z) ; la rangée du fond reste plate avec ses plots
    const geo = cached(`p${sx}x${sy}`, () => {
      const u0 = -sy / 2 + GAP / 2, u1 = sy / 2 - GAP / 2, ut = sy / 2 - 1;
      const v0 = -H / 2, v1 = H / 2 - GAP / 2, lip = v0 + 0.22 * HEIGHT;
      const s = new THREE.Shape();
      s.moveTo(u0, v0); s.lineTo(u1, v0); s.lineTo(u1, v1); s.lineTo(ut, v1); s.lineTo(u0, lip); s.closePath();
      const L = sx - GAP;
      const e = new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false });
      e.rotateY(Math.PI / 2);   // le profil passe dans le plan (z, y), extrudé selon x
      e.translate(-L / 2, 0, 0);
      return e;
    });
    body = new THREE.Mesh(geo, mat);
    g.add(body);
    addStuds(g, mat, sx, sy, H / 2, (i, j) => j === 0);
  } else if (f.kind === "arche") {
    const geo = cached(`a${sx}x${sy}`, () => {
      const W = sx - GAP, v0 = -H / 2, v1 = H / 2 - GAP / 2, a = sx / 2 - 0.5;
      const s = new THREE.Shape();
      s.moveTo(-W / 2, v0); s.lineTo(-a, v0);
      s.absellipse(0, v0, a, H * 0.62, Math.PI, 0, true);
      s.lineTo(W / 2, v0); s.lineTo(W / 2, v1); s.lineTo(-W / 2, v1); s.closePath();
      const D = sy - GAP;
      const e = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false });
      e.translate(0, 0, -D / 2);
      return e;
    });
    body = new THREE.Mesh(geo, mat);
    g.add(body);
    addStuds(g, mat, sx, sy, H / 2);
  } else if (f.kind === "rond") {
    const r = Math.min(sx, sy) / 2 - GAP / 2;
    body = new THREE.Mesh(cached(`r${r}`, () => new THREE.CylinderGeometry(r, r, H - GAP / 2, 40)), mat);
    g.add(body);
    const stud = new THREE.Mesh(cached("bigstud", () => new THREE.CylinderGeometry(0.42, 0.42, STUD_H, 28)), mat);
    stud.position.y = H / 2 + STUD_H / 2;
    g.add(stud);
  } else if (f.kind === "cone") {
    const r = Math.min(sx, sy) / 2 - GAP / 2;
    body = new THREE.Mesh(cached(`c${r}`, () => new THREE.CylinderGeometry(0.12, r, H * 1.15, 40)), mat);
    body.position.y = H * 0.075;
    g.add(body);
  } else if (f.kind === "fenetre") {
    const geo = cached(`f${sx}x${sy}x${f.h}`, () => {
      const W = sx - GAP, v0 = -H / 2, v1 = H / 2 - GAP / 2, t = 0.16;
      const s = new THREE.Shape();
      s.moveTo(-W / 2, v0); s.lineTo(W / 2, v0); s.lineTo(W / 2, v1); s.lineTo(-W / 2, v1); s.closePath();
      const hole = new THREE.Path();
      hole.moveTo(-W / 2 + t, v0 + t); hole.lineTo(-W / 2 + t, v1 - t); hole.lineTo(W / 2 - t, v1 - t); hole.lineTo(W / 2 - t, v0 + t); hole.closePath();
      s.holes.push(hole);
      const D = sy - GAP;
      const e = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: false });
      e.translate(0, 0, -D / 2);
      return e;
    });
    body = new THREE.Mesh(geo, mat);
    g.add(body);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(sx - 0.4, H - 0.4, 0.04), material("transparent"));
    g.add(pane);
    addStuds(g, mat, sx, sy, H / 2);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}

/** Brique posée dans la scène, à ses coordonnées de grille. */
export function placeBrick(brick) {
  const f = FORMATS[brick.format] || FORMATS["brique-2x2"];
  const fp = footprint(brick);
  const mesh = buildBrick(brick.format, brick.color);
  mesh.rotation.y = (-(brick.rot || 0) * Math.PI) / 180;
  mesh.position.set(
    brick.x + fp.sx / 2 - GRID.x / 2,
    brick.z * HEIGHT + (f.h * HEIGHT) / 2,
    GRID.y / 2 - (brick.y + fp.sy / 2), // y = 0 : côté caméra, donc devant
  );
  return mesh;
}

/** Une vue 3D qui « construit » la création brique par brique puis la fait tourner. */
export class BuildViewer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
    this.scene.add(new THREE.HemisphereLight("#ffffff", "#5a5080", 1.6));
    const sun = new THREE.DirectionalLight("#ffffff", 2.4);
    sun.position.set(8, 16, 10);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
    this.scene.add(sun);

    // plateau façon plaque de base, ajusté à la construction dans frame()
    this.base = new THREE.Mesh(
      new RoundedBoxGeometry(1, 0.3, 1, 2, 0.1),
      new THREE.MeshStandardMaterial({ color: "#3a3380", roughness: 0.7 }),
    );
    this.base.position.y = -0.15;
    this.base.receiveShadow = true;
    this.scene.add(this.base);

    this.pivot = new THREE.Group();
    this.scene.add(this.pivot);
    this.angle = -0.5;
    this.spin = 0.25;
    this.target = new THREE.Vector3(0, 1, 0);
    this.distance = 22;
    this.falling = [];
    this._loop = this._loop.bind(this);
    this._last = performance.now();
    this.resize();
    requestAnimationFrame(this._loop);
  }

  resize() {
    const w = this.canvas.clientWidth || 400, h = this.canvas.clientHeight || 300;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  clear() {
    this.pivot.clear();
    this.falling = [];
  }

  // cadre la caméra sur la construction
  frame(bricks) {
    const box = new THREE.Box3();
    for (const b of bricks) box.expandByObject(placeBrick(b));
    if (box.isEmpty()) box.set(new THREE.Vector3(-3, 0, -3), new THREE.Vector3(3, 2, 3));
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    this.target.copy(center);
    this.pivotOffset = new THREE.Vector3(-center.x, 0, -center.z);
    this.pivot.position.copy(this.pivotOffset);
    this.target.set(0, center.y, 0);
    this.base.scale.set(Math.max(4, size.x) + 2, 1, Math.max(4, size.z) + 2);
    const radius = Math.max(size.x, size.z, size.y * 1.2, 4) * 0.5;
    this.distance = radius / Math.tan((this.camera.fov * Math.PI) / 360) * 1.25 + 2;
  }

  /** Fait tomber les briques une à une ; onLand(n) est appelé à chaque brique posée. */
  build(bricks, { interval = 140, onLand = () => {} } = {}) {
    this.clear();
    this.frame(bricks);
    const ordered = [...bricks].sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x);
    const step = Math.max(40, Math.min(interval, 4200 / Math.max(1, ordered.length)));
    return new Promise((resolve) => {
      if (!ordered.length) { resolve(); return; }
      ordered.forEach((b, i) => {
        setTimeout(() => {
          const m = placeBrick(b);
          const endY = m.position.y;
          m.position.y = endY + 6;
          this.pivot.add(m);
          this.falling.push({ m, endY, t: 0, onDone: () => { onLand(i + 1); if (i === ordered.length - 1) resolve(); } });
        }, i * step);
      });
    });
  }

  /** Affiche directement (sans animation). */
  show(bricks) {
    this.clear();
    this.frame(bricks);
    for (const b of bricks) this.pivot.add(placeBrick(b));
  }

  /** Image fixe de la scène (pour afficher beaucoup de briques sans multiplier les contextes WebGL). */
  snapshot() {
    this._placeCamera();
    this.renderer.render(this.scene, this.camera);
    return this.canvas.toDataURL("image/png");
  }

  _placeCamera() {
    const elev = 0.55;
    this.camera.position.set(
      Math.sin(this.angle) * this.distance * Math.cos(elev),
      this.target.y + this.distance * Math.sin(elev),
      Math.cos(this.angle) * this.distance * Math.cos(elev),
    );
    this.camera.lookAt(this.target);
  }

  _loop(now) {
    const dt = Math.min(0.05, (now - this._last) / 1000);
    this._last = now;
    this.angle += this.spin * dt;
    this._placeCamera();
    this.falling = this.falling.filter((f) => {
      f.t += dt / 0.35;
      const k = Math.min(1, f.t);
      // chute avec petit rebond
      const ease = k < 1 ? 1 - Math.pow(1 - k, 3) : 1;
      f.m.position.y = f.endY + 6 * (1 - ease);
      if (k >= 1) { f.onDone(); return false; }
      return true;
    });
    this.renderer.render(this.scene, this.camera);
    requestAnimationFrame(this._loop);
  }
}
