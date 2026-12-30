import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), Y = V(0, 1, 0);
class Parts {
  constructor() { this.l = []; }
  add(g, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
    const n = g.attributes.position.count, c = new THREE.Color(col), a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k); this.l.push(g); return this;
  }
  box(w, h, d, col, x, y, z, rx, ry, rz, r = .02) { return this.add(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w * .45, h * .45, d * .45)), col, x, y, z, rx, ry, rz); }
  cyl(r, l, col, x, y, z, seg = 12, r2 = r) { return this.add(new THREE.CylinderGeometry(r, r2, l, seg), col, x, y, z, Math.PI / 2); }
  limb(a, b, r0, r1, col) { const d = b.clone().sub(a), L = d.length(), q = new THREE.Quaternion().setFromUnitVectors(Y, d.normalize()), e = new THREE.Euler().setFromQuaternion(q), m = a.clone().add(b).multiplyScalar(.5); this.add(new THREE.CylinderGeometry(r1, r0, L, 10), col, m.x, m.y, m.z, e.x, e.y, e.z); this.add(new THREE.SphereGeometry(r0, 10, 8), col, a.x, a.y, a.z); return this.add(new THREE.SphereGeometry(r1, 10, 8), col, b.x, b.y, b.z); }
  mesh(mat) { const m = new THREE.Mesh(mergeGeometries(this.l), mat); m.castShadow = m.receiveShadow = true; return m; }
}
const BLK = 0x2b2c2e, GRY = 0x47484a, TAN = 0x9c8258;

// Original carbine design. Muzzle points to -z; sight centre sits at y = .118.
export function rifleParts(p, detail) {
  p.box(.052, .075, .27, BLK, 0, .02, -.02).box(.046, .06, .2, GRY, 0, -.03, .02).box(.056, .062, .3, TAN, 0, .022, -.3, 0, 0, 0, .012);
  p.cyl(.0105, .24, 0x1c1c1e, 0, .024, -.54).cyl(.018, .07, 0x1c1c1e, 0, .024, -.67);
  p.cyl(.019, .2, BLK, 0, .012, .2).box(.044, .115, .17, TAN, 0, -.008, .29, 0, 0, 0, .015).box(.046, .13, .02, 0x1a1a1a, 0, -.01, .382);
  p.box(.036, .11, .05, 0x222222, 0, -.105, .085, -.32, 0, 0, .012);
  p.box(.022, .012, .44, 0x222325, 0, .064, -.17);
  if (detail) {
    for (let i = 0; i < 20; i++) p.box(.024, .006, .01, 0x35373a, 0, .072, .04 - i * .022, 0, 0, 0, .001);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) p.box(.004, .018, .036, 0x2a241a, s * .0275, .026, -.2 - i * .05, 0, 0, 0, .001);
    p.box(.006, .022, .07, 0x161616, .027, .03, -.02).box(.008, .012, .05, 0x5a5a5a, .029, .042, .04).add(new THREE.TorusGeometry(.028, .004, 6, 14, Math.PI), GRY, 0, -.062, .035, 0, Math.PI / 2, Math.PI).box(.006, .03, .008, GRY, 0, -.07, .035, .2);
    for (let i = 0; i < 3; i++) p.cyl(.0195, .008, 0x333436, 0, .024, -.65 - i * .017);
    p.box(.03, .018, .045, 0x1c1c1e, 0, .078, -.06);
    for (const s of [-1, 1]) p.box(.0035, .044, .02, 0x17181a, s * .0235, .116, -.06, 0, 0, 0, .001); p.box(.05, .0035, .022, 0x17181a, 0, .139, -.06, 0, 0, 0, .001).box(.05, .012, .045, 0x17181a, 0, .09, -.06, 0, 0, 0, .003);
    p.box(.012, .02, .012, 0x222222, 0, .082, -.42);
  } else p.box(.05, .06, .06, 0x1a1a1c, 0, .1, 0);
  return p;
}
function magParts(p) { return p.box(.028, .1, .062, 0x2a2b2d, 0, -.1, -.045, .1).box(.027, .09, .06, 0x2a2b2d, 0, -.185, -.062, .28); }
export function pistolParts(p) {
  p.box(.03, .036, .2, BLK, 0, .036, -.06, 0, 0, 0, .006).box(.027, .026, .17, 0x3a3b3d, 0, .008, -.05).box(.029, .12, .05, 0x26272a, 0, -.052, .025, -.2, 0, 0, .01).cyl(.007, .02, 0x111111, 0, .038, -.165);
  p.add(new THREE.TorusGeometry(.022, .003, 6, 12, Math.PI), BLK, 0, -.008, -.03, 0, Math.PI / 2, Math.PI).box(.004, .012, .006, 0xe8e2d0, 0, .06, -.15, 0, 0, 0, .001);
  for (const s of [-1, 1]) p.box(.007, .012, .008, 0x111111, s * .009, .06, .03, 0, 0, 0, .001); for (let i = 0; i < 6; i++) p.box(.031, .024, .003, 0x1a1a1b, 0, .038, .034 - i * .008, 0, 0, 0, .001); return p;
}
const HAND = 0x3a3a35, SLV = 0x7c7253;
function hand(p, x, y, z, s) { p.box(.075, .045, .09, HAND, x, y, z, 0, 0, 0, .02); for (let i = 0; i < 4; i++) p.limb(V(x - s * .03, y + .012, z - .034 + i * .022), V(x + s * .012, y + .052, z - .036 + i * .022), .0115, .0105, HAND); p.limb(V(x + s * .034, y + .01, z + .02), V(x + s * .036, y + .05, z - .02), .013, .011, HAND); }
export function viewModel(kind, mat, metal) {
  const g = new THREE.Group(), body = new Parts(), arms = new Parts(); let mag = null, muzzle, sight;
  if (kind === 'rifle') {
    rifleParts(body, true); mag = magParts(new Parts()).mesh(metal); g.add(mag); muzzle = V(0, .024, -.72); sight = .118;
    hand(arms, 0, -.045, -.31, -1); arms.limb(V(-.01, -.07, -.27), V(-.2, -.28, .1), .042, .06, SLV); hand(arms, .008, -.12, .1, 1); arms.limb(V(.02, -.135, .14), V(.17, -.3, .48), .042, .06, SLV);
    const dot = new THREE.Mesh(new THREE.CircleGeometry(.0011, 12), new THREE.MeshBasicMaterial({ color: 0xff3b22, depthTest: false, toneMapped: false })); dot.position.set(0, .118, -.062); dot.renderOrder = 5; g.add(dot); g.userData.dot = dot;
    const glass = new THREE.Mesh(new THREE.PlaneGeometry(.044, .042), new THREE.MeshBasicMaterial({ color: 0x9fd8e8, transparent: true, opacity: .07 })); glass.position.set(0, .117, -.06); g.add(glass);
  } else { pistolParts(body); muzzle = V(0, .038, -.18); sight = .066; hand(arms, .004, -.055, .035, 1); arms.limb(V(.015, -.075, .08), V(.16, -.28, .42), .042, .06, SLV); hand(arms, -.018, -.075, .02, -1); arms.limb(V(-.04, -.09, .06), V(-.22, -.28, .36), .042, .06, SLV); }
  g.add(body.mesh(metal), arms.mesh(mat)); g.traverse(o => { o.castShadow = o.receiveShadow = false; o.frustumCulled = false; }); Object.assign(g.userData, { muzzle, sight, mag }); return g;
}

const KIT = { blue: { cloth: 0x9a8a66, vest: 0x5d5a41, band: 0x2f8fd0 }, red: { cloth: 0x6b6a58, vest: 0x3b3a34, band: 0xd0432f }, ffa: { cloth: 0x857a62, vest: 0x4a4638, band: 0xe0a030 } };
export class Soldier {
  constructor(mat, kit, idx = 0) {
    const K = KIT[kit], skin = [0xb98560, 0x9a6a48, 0xc89a74][idx % 3]; this.root = new THREE.Group(); this.hips = new THREE.Group(); this.root.add(this.hips); const u = new Parts();
    u.box(.33, .2, .22, K.cloth, 0, .04, 0, 0, 0, 0, .07).box(.38, .46, .24, K.cloth, 0, .33, 0, 0, 0, 0, .09).box(.4, .36, .3, K.vest, 0, .34, 0, 0, 0, 0, .05).box(.3, .34, .14, K.vest, 0, .36, .2, 0, 0, 0, .05);
    for (let i = -1; i < 2; i++) u.box(.095, .14, .06, K.vest, i * .11, .25, -.17, 0, 0, 0, .015).box(.09, .04, .065, K.cloth, i * .11, .315, -.17, 0, 0, 0, .01);
    u.box(.36, .055, .25, 0x2a2720, 0, .1, 0).box(.09, .14, .07, K.vest, .2, .05, .04).box(.06, .12, .05, 0x222222, -.15, .47, -.15);
    for (const s of [-1, 1]) u.box(.08, .05, .3, K.vest, s * .13, .53, .01);
    u.limb(V(0, .5, .01), V(0, .62, 0), .06, .055, skin).add(new THREE.SphereGeometry(.102, 16, 12).scale(.9, 1.14, 1), skin, 0, .705, -.005).box(.03, .035, .03, skin, 0, .69, -.108);
    u.add(new THREE.SphereGeometry(.134, 18, 10, 0, 6.29, 0, 1.75).scale(.96, 1, 1.08), K.vest, 0, .738, .012).box(.19, .02, .06, K.vest, 0, .748, -.128, .15).box(.155, .05, .04, 0x15181a, 0, .722, -.095, 0, 0, 0, .018).box(.17, .07, .1, [K.cloth, 0x8a7a58, 0x55503f][idx % 3], 0, .635, -.045, 0, 0, 0, .035);
    const gun = rifleParts(new Parts(), false); magParts(gun); const gp = V(.1, .43, -.32); for (const g of gun.l) { g.translate(gp.x, gp.y, gp.z); u.l.push(g); }
    const shR = V(.22, .49, 0), elR = V(.28, .27, -.1), hR = V(.105, .33, -.24), shL = V(-.22, .49, 0), elL = V(-.17, .27, -.3), hL = V(.07, .39, -.58);
    u.limb(shR, elR, .068, .054, K.cloth).limb(elR, hR, .052, .04, K.cloth).limb(shL, elL, .068, .054, K.cloth).limb(elL, hL, .052, .038, K.cloth).box(.07, .08, .07, HAND, hR.x, hR.y, hR.z).box(.08, .07, .09, HAND, hL.x, hL.y, hL.z);
    for (const s of [shR, shL]) { const e = s === shR ? elR : elL, m = s.clone().lerp(e, .42); u.add(new THREE.SphereGeometry(.075, 12, 8).scale(1, .55, 1), K.band, m.x, m.y, m.z); }
    this.upper = u.mesh(mat); this.hips.add(this.upper); this.muzzle = V(gp.x, gp.y + .024, gp.z - .72);
    this.legs = [-1, 1].map(s => {
      const th = new Parts().limb(V(0, 0, 0), V(0, -.42, 0), .092, .066, K.cloth); if (s > 0) th.box(.06, .16, .1, 0x26241f, .09, -.18, 0); const sh = new Parts().limb(V(0, 0, 0), V(0, -.36, .01), .062, .05, K.cloth).box(.1, .12, .05, K.vest, 0, -.01, -.055, 0, 0, 0, .02).box(.105, .16, .12, 0x4a3a28, 0, -.36, .01, 0, 0, 0, .03).box(.105, .075, .27, 0x4a3a28, 0, -.435, -.05, 0, 0, 0, .03).box(.11, .022, .28, 0x1d1813, 0, -.468, -.05);
      const t = new THREE.Group(), k = new THREE.Group(); t.position.set(s * .1, 0, 0); k.position.y = -.42; t.add(th.mesh(mat), k); k.add(sh.mesh(mat)); this.hips.add(t); return { t, k };
    }); this.phase = Math.random() * 6; this.fall = 0;
  }
  update(a, dt) {
    this.root.position.copy(a.pos); this.root.rotation.y = a.yaw; const sp = Math.hypot(a.vel.x, a.vel.z), c = a.crouch || 0;
    if (!a.alive) { this.fall = Math.min(1, this.fall + dt * 2.4); const f = this.fall * this.fall; this.root.rotation.set(0, a.yaw, 0); this.hips.rotation.x = f * 1.5 * a.fallDir; this.hips.position.y = .9 - f * .76; this.legs.forEach(({ t, k }, i) => { t.rotation.x = f * (i ? .35 : .05); k.rotation.x = -f * (i ? .7 : .15); }); this.upper.rotation.x = 0; return; }
    this.fall = 0; this.hips.rotation.x = 0; const fwd = -(a.vel.x * Math.sin(a.yaw) + a.vel.z * Math.cos(a.yaw)), dir = fwd < -.4 ? -1 : 1; this.phase += dt * (sp * 2.0) * dir; const w = Math.min(1, sp / 3);
    this.hips.position.y = .9 - c * .33 - w * .03 + Math.abs(Math.cos(this.phase)) * .035 * w;
    this.legs.forEach(({ t, k }, i) => { const p = this.phase + i * Math.PI, s = Math.sin(p); t.rotation.x = c * 1.05 + s * .62 * w; k.rotation.x = -c * 1.75 - Math.max(0, Math.cos(p)) * 1.0 * w - .05; if (!a.grounded) { t.rotation.x = .5; k.rotation.x = -.8; } });
    this.upper.rotation.x = a.pitch * .9 - w * .06; this.upper.rotation.y = Math.sin(this.phase) * .05 * w;
  }
  muzzleWorld(out) { this.root.updateWorldMatrix(true, true); return this.upper.localToWorld(out.copy(this.muzzle)); }
}
