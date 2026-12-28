// Small pictures of items and building pieces, drawn once from the game's own models.
import * as T from 'three';
import { Geo, item, piece } from './models.js';
const made = new Map(), N = 112; let rig = null;
function setup() {
  const r = new T.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true }); r.setPixelRatio(1); r.setSize(N, N, false); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = 1.25;
  const scene = new T.Scene(), sun = new T.DirectionalLight('#fff3e0', 3.2), rim = new T.DirectionalLight('#9fc4e6', 1.3); sun.position.set(2, 4, 3); rim.position.set(-3, 1, -2); scene.add(sun, rim, new T.HemisphereLight('#dfeaf5', '#6a5a48', 1.5));
  const mesh = new T.Mesh(new T.BufferGeometry(), new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.1, side: T.DoubleSide })); scene.add(mesh); return { r, scene, mesh, cam: new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 100) };
}
export function icon(kind, key, tier = 0) {
  const k = `${kind}:${key}:${tier}`; if (made.has(k)) return made.get(k); let url = '';
  try {
    rig ||= setup(); const g = new Geo(); if (kind === 'item') item(g, key); else piece(g, { t: key, m: tier, x: 0, y: 0, z: 0 }); const geo = g.done(); if (key === 'foundation' && kind === 'piece') geo.scale(1, 0.35, 1); geo.computeBoundingSphere(); const { center: c, radius } = geo.boundingSphere, cam = rig.cam, R = radius * (kind === 'item' ? 0.97 : 0.88);
    rig.mesh.geometry.dispose(); rig.mesh.geometry = geo; cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.far = radius * 20; cam.position.set(1.1, 0.85, 1.5).multiplyScalar(radius * 4).add(c); cam.lookAt(c); cam.updateProjectionMatrix(); rig.r.render(rig.scene, cam); url = rig.r.domElement.toDataURL();
  } catch (e) { console.warn('No picture for', k, e); }
  made.set(k, url); return url;
}
export const pic = (kind, key, tier) => { const u = icon(kind, key, tier); return u ? `<img src="${u}" alt="" draggable="false">` : ''; };
