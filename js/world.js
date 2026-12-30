import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const HALF = 32;
const SCALE = { plaster: 4, stone: 2.6, ground: 6, wood: 1.1, lattice: .9, tile: 1.2, cloth: 1.6, matte: 1, metal: 1, paint: 1, water: 1, glow: 1 };
let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const PI = Math.PI;

export class World {
  constructor(scene, mats) {
    this.scene = scene; this.mats = mats; this.solids = []; this.buckets = {};
    this.build(); this.flush(); this.buildNav();
  }
  // ---------- geometry helpers ----------
  put(mat, geo, { m, tint = 0xffffff, uv = true, ao = false } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    const p = g.attributes.position, n = g.attributes.normal, s = SCALE[mat] || 1;
    if (uv) {
      const a = new Float32Array(p.count * 2);
      for (let i = 0; i < p.count; i++) {
        const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
        let U, V; if (ay > ax && ay > az) { U = p.getX(i); V = p.getZ(i); } else if (ax > az) { U = p.getZ(i); V = p.getY(i); } else { U = p.getX(i); V = p.getY(i); }
        a[i * 2] = U / s; a[i * 2 + 1] = V / s;
      }
      g.setAttribute('uv', new THREE.BufferAttribute(a, 2));
    }
    if (m) g.applyMatrix4(m);
    const c = new THREE.Color(tint), col = new Float32Array(p.count * 3), q = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const k = ao ? .6 + .4 * Math.min(1, Math.max(0, q.getY(i) / 1.8)) : 1; col[i * 3] = c.r * k; col[i * 3 + 1] = c.g * k; col[i * 3 + 2] = c.b * k; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    g.clearGroups(); (this.buckets[mat] ||= []).push(g);
  }
  flush() {
    for (const [k, list] of Object.entries(this.buckets)) {
      const mesh = new THREE.Mesh(mergeGeometries(list), this.mats[k]);
      mesh.castShadow = !['ground', 'water', 'glow'].includes(k); mesh.receiveShadow = k !== 'glow'; mesh.matrixAutoUpdate = false; this.scene.add(mesh);
    }
    this.buckets = null;
  }
  solid(x0, y0, z0, x1, y1, z1) { this.solids.push([Math.min(x0, x1), y0, Math.min(z0, z1), Math.max(x0, x1), y1, Math.max(z0, z1)]); }
  box(mat, x0, y0, z0, x1, y1, z1, { solid = true, tint, ao = true } = {}) {
    const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0, 1, Math.max(1, Math.min(8, Math.round((y1 - y0) / .9))), 1); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    this.put(mat, g, { tint, ao }); if (solid) this.solid(x0, y0, z0, x1, y1, z1);
  }
  at(x, y, z, ry = 0, s = 1, rx = 0, rz = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)); }
  arch(path, cx, w, y0, spring, rise) { // pointed arch outline, left to right
    path.lineTo(cx - w / 2, y0); path.lineTo(cx - w / 2, spring);
    path.quadraticCurveTo(cx - w / 2, spring + rise * .72, cx, spring + rise); path.quadraticCurveTo(cx + w / 2, spring + rise * .72, cx + w / 2, spring); path.lineTo(cx + w / 2, y0);
  }
  archWall(x, z, len, h, th, opens, w, alongZ = false, mat = 'stone') { // centred on x,z
    const s = new THREE.Shape(); s.moveTo(-len / 2, 0); const spring = 2.2, rise = w * .52;
    for (const o of opens) this.arch(s, o, w, 0, spring, rise);
    s.lineTo(len / 2, 0); s.lineTo(len / 2, h); s.lineTo(-len / 2, h);
    const g = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: false, curveSegments: 8 }); g.translate(0, 0, -th / 2);
    this.put(mat, g, { m: this.at(x, 0, z, alongZ ? PI / 2 : 0), ao: true });
    // alongZ rotates local +x onto world -z
    const S = (a, b, y0, y1) => alongZ ? this.solid(x - th / 2, y0, z - a, x + th / 2, y1, z - b) : this.solid(x + a, y0, z - th / 2, x + b, y1, z + th / 2);
    let a = -len / 2; for (const o of opens) { S(a, o - w / 2, 0, h); S(o - w / 2, o + w / 2, spring + rise * .8, h); a = o + w / 2; } S(a, len / 2, 0, h);
    const cap = alongZ ? [x - th / 2 - .1, z - len / 2, x + th / 2 + .1, z + len / 2] : [x - len / 2, z - th / 2 - .1, x + len / 2, z + th / 2 + .1];
    this.box('stone', cap[0], h, cap[1], cap[2], h + .22, cap[3], { solid: false, ao: false });
    for (const o of opens) for (const f of [1, -1]) { // tiled spandrel above each arch
      const m = alongZ ? this.at(x + f * (th / 2 + .02), h - .45, z - o, f * PI / 2) : this.at(x + o, h - .45, z + f * (th / 2 + .02), f > 0 ? 0 : PI);
      this.put('tile', new THREE.BoxGeometry(w, .5, .04), { m });
    }
  }
  windowAt(x, y, z, ry, w = 1.1, h = 1.5) {
    const sp = h * .6, r = h * .4, o = new THREE.Shape(); this.archClosed(o, w + .3, -.12, sp, r + .15); const hole = new THREE.Path(); this.archClosed(hole, w, 0, sp, r); o.holes.push(hole);
    this.put('stone', new THREE.ExtrudeGeometry(o, { depth: .14, bevelEnabled: false, curveSegments: 6 }), { m: this.at(x, y, z, ry), tint: 0xf3e4c8 });
    const f = new THREE.Shape(); this.archClosed(f, w, 0, sp, r); this.put('lattice', new THREE.ShapeGeometry(f, 6), { m: this.at(x, y, z, ry).multiply(this.at(0, 0, .03)) });
    this.put('stone', new THREE.BoxGeometry(w + .5, .12, .3), { m: this.at(x, y - .16, z, ry).multiply(this.at(0, 0, .12)) });
  }
  archClosed(p, w, y0, spring, rise) { p.moveTo(-w / 2, y0); p.lineTo(w / 2, y0); p.lineTo(w / 2, spring); p.quadraticCurveTo(w / 2, spring + rise * .72, 0, spring + rise); p.quadraticCurveTo(-w / 2, spring + rise * .72, -w / 2, spring); p.lineTo(-w / 2, y0); }
  doorAt(x, z, ry, tint) {
    const w = 1.5, sp = 1.9, r = .8, o = new THREE.Shape(); this.archClosed(o, w + .6, 0, sp, r + .3); const hole = new THREE.Path(); this.archClosed(hole, w, .02, sp, r); o.holes.push(hole);
    this.put('tile', new THREE.ExtrudeGeometry(o, { depth: .16, bevelEnabled: false, curveSegments: 6 }), { m: this.at(x, 0, z, ry) });
    const f = new THREE.Shape(); this.archClosed(f, w, 0, sp, r); this.put('wood', new THREE.ShapeGeometry(f, 6), { m: this.at(x, 0, z, ry).multiply(this.at(0, 0, .04)), tint });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) this.put('metal', new THREE.SphereGeometry(.035, 6, 4), { m: this.at(x, 0, z, ry).multiply(this.at(s * .3, .5 + i * .45, .05)), tint: 0x8a6a36 });
  }
  balcony(x, y, z, ry, w = 2) {
    const M = this.at(x, y, z, ry), a = (mat, g, X, Y, Z, tint) => this.put(mat, g, { m: M.clone().multiply(this.at(X, Y, Z)), tint });
    a('lattice', new THREE.BoxGeometry(w, 1.5, .8), 0, .95, .4); a('wood', new THREE.BoxGeometry(w + .16, .16, .96), 0, .12, .42); a('wood', new THREE.BoxGeometry(w + .3, .12, 1.1), 0, 1.76, .45);
    for (const s of [-1, 1]) { a('wood', new THREE.BoxGeometry(.1, 1.6, .1), s * w / 2, .95, .8); a('wood', new THREE.BoxGeometry(.12, .4, .5), s * w * .35, -.15, .22); }
  }
  roofline(x0, z0, x1, z1, h, tint) {
    const t = .3, o = .12, P = (a, b, c, d) => this.box('plaster', a, h, b, c, h + .7, d, { tint, ao: false });
    P(x0 - o, z0 - o, x1 + o, z0 + t); P(x0 - o, z1 - t, x1 + o, z1 + o); P(x0 - o, z0 + t, x0 + t, z1 - t); P(x1 - t, z0 + t, x1 + o, z1 - t);
    for (let x = x0 + 1; x < x1 - .4; x += 1.5) for (const [z, r] of [[z1 + .3, 0], [z0 - .3, 0]]) this.put('wood', new THREE.CylinderGeometry(.07, .07, .6, 6), { m: this.at(x, h - .45, z, 0, 1, PI / 2) });
    for (let z = z0 + 1; z < z1 - .4; z += 1.5) for (const x of [x0 - .3, x1 + .3]) this.put('wood', new THREE.CylinderGeometry(.07, .07, .6, 6), { m: this.at(x, h - .45, z, 0, 1, 0, PI / 2) });
  }
  building(x0, z0, x1, z1, h, tint) {
    this.box('plaster', x0, 0, z0, x1, h, z1, { tint }); this.box('stone', x0 - .07, 0, z0 - .07, x1 + .07, .9, z1 + .07, { solid: false }); this.roofline(x0, z0, x1, z1, h, tint);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, sides = [[cx, z1, 0], [x1, cz, PI / 2], [cx, z0, PI], [x0, cz, -PI / 2]];
    sides.forEach(([x, z, r], i) => {
      const dx = Math.cos(r), dz = -Math.sin(r);
      this.doorAt(x, z, r, [0x6fb0b4, 0xffffff, 0x9fb87c, 0xc98f62][i]);
      if (i % 2) this.balcony(x, 3.4, z, r, 2.4); else this.windowAt(x, 3.7, z, r);
      for (const s of [-3.8, 3.8]) { this.windowAt(x + dx * s, 3.7, z + dz * s, r); this.windowAt(x + dx * s, 1.5, z + dz * s, r, .7, .9); }
    });
  }
  hall(x0, z0, x1, z1, h, tint) { // enterable, one arched doorway per side
    const t = .7, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, L = x1 - x0;
    for (const z of [z0 + t / 2, z1 - t / 2]) this.archWall(cx, z, L, h, t, [0], 2.8, false, 'plaster');
    for (const x of [x0 + t / 2, x1 - t / 2]) this.archWall(x, cz, z1 - z0 - 2 * t, h, t, [0], 2.8, true, 'plaster');
    this.box('wood', x0 + t, h - .3, z0 + t, x1 - t, h, z1 - t, { ao: false, tint: 0xcaa27a }); this.roofline(x0, z0, x1, z1, h + .22, tint);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const x = cx + sx * 2.6, z = cz + sz * 2.6; this.solid(x - .3, 0, z - .3, x + .3, h, z + .3);
      this.put('stone', new THREE.CylinderGeometry(.27, .3, h - .3, 10), { m: this.at(x, (h - .3) / 2, z), ao: true }); this.put('stone', new THREE.CylinderGeometry(.55, .28, .5, 8), { m: this.at(x, h - .55, z) }); this.put('stone', new THREE.BoxGeometry(.8, .3, .8), { m: this.at(x, .15, z), ao: true });
      this.windowAt(cx + sx * 4.1, 3.4, sz > 0 ? z1 : z0, sz > 0 ? 0 : PI); this.windowAt(sx > 0 ? x1 : x0, 3.4, cz + sz * 4.1, sx * PI / 2);
    }
    this.put('rug', new THREE.PlaneGeometry(3, 4.5), { m: this.at(cx, .015, cz, 0, 1, -PI / 2), uv: false });
    this.lantern(cx, h - 1.6, cz, 1.2);
  }
  lantern(x, y, z, drop = .6) {
    this.put('metal', new THREE.CylinderGeometry(.012, .012, drop, 4), { m: this.at(x, y + .3 + drop / 2, z), tint: 0x6b4d26 }); this.put('metal', new THREE.ConeGeometry(.2, .22, 8), { m: this.at(x, y + .26, z), tint: 0x9a7434 });
    this.put('glow', new THREE.CylinderGeometry(.12, .09, .3, 8), { m: this.at(x, y, z) }); this.put('metal', new THREE.CylinderGeometry(.13, .16, .06, 8), { m: this.at(x, y - .17, z), tint: 0x9a7434 });
  }
  crate(x, z, s = 1.1, y = 0) {
    this.box('wood', x - s / 2, y, z - s / 2, x + s / 2, y + s, z + s / 2, { tint: 0xd9b78a, ao: y === 0 });
    const e = s / 2, b = .05, w = .12; for (const yy of [y + w / 2, y + s - w / 2]) for (const f of [-1, 1]) { this.put('wood', new THREE.BoxGeometry(s + b * 2, w, .05), { m: this.at(x, yy, z + f * (e + .025)), tint: 0xa98458 }); this.put('wood', new THREE.BoxGeometry(.05, w, s), { m: this.at(x + f * (e + .025), yy, z), tint: 0xa98458 }); }
  }
  barrel(x, z, tint) { this.put('paint', new THREE.CylinderGeometry(.31, .31, .95, 14), { m: this.at(x, .475, z), tint, ao: true }); for (const y of [.05, .32, .63, .92]) this.put('paint', new THREE.TorusGeometry(.315, .02, 5, 14), { m: this.at(x, y, z, 0, 1, PI / 2), tint }); this.solid(x - .3, 0, z - .3, x + .3, .95, z + .3); }
  jar(x, z, s = 1) { const pts = [[.12, 0], [.3, .25], [.34, .5], [.22, .8], [.13, .9], [.2, 1]].map(p => new THREE.Vector2(p[0] * s, p[1] * s)); const g = new THREE.LatheGeometry(pts, 12); this.put('matte', g, { m: this.at(x, 0, z), tint: 0xb06a42, ao: true }); this.solid(x - .27 * s, 0, z - .27 * s, x + .27 * s, s, z + .27 * s); }
  sandbags(x, z, len, alongZ) {
    const bag = new THREE.SphereGeometry(1, 9, 6);
    for (let r = 0; r < 5; r++) for (let i = 0; i < len / .56 - (r % 2); i++) { const a = -len / 2 + .28 + i * .56 + (r % 2) * .28; this.put('matte', bag, { m: this.at(alongZ ? x : x + a, .12 + r * .2, alongZ ? z + a : z, (alongZ ? PI / 2 : 0) + (rnd() - .5) * .15, [.32, .135, .24]), tint: [0xb79f74, 0xa89068, 0xc2ab80][(i + r) % 3], ao: true }); }
    alongZ ? this.solid(x - .24, 0, z - len / 2, x + .24, 1.05, z + len / 2) : this.solid(x - len / 2, 0, z - .24, x + len / 2, 1.05, z + .24);
  }
  stall(x, z, face, tint) { // counter runs along z, facing +-x
    this.box('wood', x - .5, 0, z - 1.4, x + .5, .95, z + 1.4, { tint: 0xc79a6a });
    for (const sz of [-1.45, 1.45]) { this.box('wood', x - .62, 0, z + sz - .05, x - .52, 2.7, z + sz + .05, { solid: false }); this.box('wood', x + .52, 0, z + sz - .05, x + .62, 2.7, z + sz + .05, { solid: false }); }
    const g = new THREE.PlaneGeometry(2, 3.3, 6, 8); g.rotateX(-PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -.12 * Math.cos(p.getZ(i) * 2) - face * p.getX(i) * .25); g.computeVertexNormals(); this.put('cloth', g, { m: this.at(x + face * .25, 2.8, z), tint });
    const spice = [0xc8501e, 0xd99a1c, 0x8a3b1c, 0x6f7a2c, 0xe0c060]; for (let i = 0; i < 5; i++) { const zz = z - 1.1 + i * .55; this.put('matte', new THREE.CylinderGeometry(.23, .18, .16, 10), { m: this.at(x, 1.03, zz), tint: 0x7b5a3a }); this.put('matte', new THREE.ConeGeometry(.2, .2, 10), { m: this.at(x, 1.2, zz), tint: spice[i] }); }
  }
  awning(x0, x1, z, d, y, tint) { const g = new THREE.PlaneGeometry(x1 - x0, d, 12, 4); g.rotateX(-PI / 2); const p = g.attributes.position, L = (x1 - x0) / 2; for (let i = 0; i < p.count; i++) p.setY(i, -.9 * (1 - (p.getX(i) / L) ** 2) + Math.sin(p.getZ(i) * 2.2) * .08); g.computeVertexNormals(); this.put('cloth', g, { m: this.at((x0 + x1) / 2, y, z), tint }); }
  palm(x, z, h = 6.5) {
    let px = x, pz = z; const lean = rnd() * 6.28, n = 9;
    for (let i = 0; i < n; i++) { const t = i / n, r = .24 - t * .08; this.put('wood', new THREE.CylinderGeometry(r * .92, r * 1.12, h / n + .05, 8), { m: this.at(px, (i + .5) * h / n, pz), tint: 0xb89a74, ao: true }); px += Math.cos(lean) * .08 * t * 2; pz += Math.sin(lean) * .08 * t * 2; }
    for (let i = 0; i < 15; i++) { const g = new THREE.PlaneGeometry(.95, 3.2, 2, 7); g.translate(0, 1.6, 0); const p = g.attributes.position, up = i < 6 ? 1.0 : .35; for (let k = 0; k < p.count; k++) { const L = p.getY(k), X = p.getX(k); p.setXYZ(k, X, Math.sin(up) * L - .17 * L * L - Math.abs(X) * .35, Math.cos(up) * L); } g.computeVertexNormals(); this.put('frond', g, { m: this.at(px, h, pz, i * 2.4 + rnd() * .3, .85 + rnd() * .3), uv: false, tint: i % 3 ? 0xffffff : 0xd8cf9a }); }
    this.solid(x - .25, 0, z - .25, x + .25, h, z + .25);
    this.box('stone', x - .8, 0, z - .8, x + .8, .38, z + .8); 
  }
  truck(x, z, d, tint) {
    const a = (g, X, Y, Z, t, mat = 'paint', rx = 0, rz = 0) => this.put(mat, g, { m: this.at(x + X * d, Y, z + Z, d > 0 ? 0 : PI, 1, rx, rz), tint: t }), R = (w, h, dd, r = .08) => new RoundedBoxGeometry(w, h, dd, 2, r);
    a(R(4.7, .5, 1.8), 0, .75, 0, tint); a(R(1.3, .34, 1.72), 1.6, 1.08, 0, tint); a(R(1.75, .85, 1.66, .16), .25, 1.42, 0, tint); a(R(1.3, .45, 1.7, .05), .25, 1.5, 0, 0x1b2226); a(R(.06, .42, 1.4, .02), 1.13, 1.5, 0, 0x1b2226);
    for (const s of [-.86, .86]) a(R(1.75, .42, .07, .03), -1.45, 1.15, s, tint); a(R(.07, .42, 1.7, .03), -2.3, 1.15, 0, tint);
    for (const X of [-1.5, 1.5]) for (const s of [-.82, .82]) { a(new THREE.CylinderGeometry(.4, .4, .28, 18), X, .4, s, 0x1a1816, 'matte', PI / 2); a(new THREE.CylinderGeometry(.2, .2, .3, 10), X, .4, s, 0x9a948a, 'metal', PI / 2); }
    a(R(.1, .2, 1.5, .03), 2.36, .62, 0, 0x2a2826); for (const s of [-.65, .65]) a(R(.06, .16, .3, .03), 2.28, .98, s, 0xf5efd8);
    this.solid(x - 2.35, 0, z - .9, x + 2.35, 1.25, z + .9); const c = x + .25 * d; this.solid(c - .85, 1.25, z - .83, c + .85, 1.85, z + .83);
  }
  // ---------- layout: rotationally symmetric so both teams get the same map ----------
  build() {
    const g = new THREE.PlaneGeometry(HALF * 2, HALF * 2, 128, 128); g.rotateX(-PI / 2); this.groundGeo = g;
    const tw = f => { f(1); f(-1); };
    const T = [0xffffff, 0xf4dcc0, 0xffeed6, 0xe9d2b8, 0xf7e6cf];
    this.building(-22, 8, -10, 20, 6.2, T[1]); this.building(10, -20, 22, -8, 6.6, T[2]);
    this.hall(-22, -20, -10, -8, 5.4, T[0]); this.hall(10, 8, 22, 20, 5.4, T[3]);
    tw(s => {
      this.archWall(0, s * 14, 20, 5, .9, [-6, 0, 6], 3);
      // gallery along one side lane
      this.archWall(-s * 26, s * 14, 16, 4.3, .7, [-5.7, -1.9, 1.9, 5.7], 2.6, true);
      this.box('stone', Math.min(-s * 32, -s * 26), 4.3, Math.min(s * 6, s * 22), Math.max(-s * 32, -s * 26), 4.6, Math.max(s * 6, s * 22), { ao: false });
      for (const z of [9, 14, 19]) this.lantern(-s * 29, 3.2, s * z, .8);
      // market lane
      const cols = [0xd8683c, 0x3d8f92, 0xe3b04b, 0xb8434a];
      [-20, -14.5, -9].forEach((z, i) => this.stall(-s * (i % 2 ? 24 : 30), s * z, (i % 2 ? -s : s), cols[i])); [-18.5, -13.6, -9.5].forEach((z, i) => this.awning(-32, -22, z, 3.4, 5.2, cols[(i + 1) % 4]));
      [-18, -13.6, -9.5].forEach((z, i) => s < 0 && this.awning(22, 32, -z, 3.4, 5.2, cols[(i + 2) % 4]));
      this.jar(-s * 31.2, s * -11.6); this.jar(-s * 31.3, s * -12.5, .8); this.jar(-s * 22.7, s * -17.4, .9); this.jar(-s * 31.2, s * -17.2, 1.1);
      this.truck(s * 17, s * 1.5, s, s > 0 ? 0xcfc6b2 : 0x8c9a86);
      this.crate(s * 7.6, s * 5.4, 1.2); this.crate(s * 7.6, s * 5.4, .9, 1.2); this.crate(s * 6.3, s * 5.9, 1); this.crate(-s * 7.8, s * 9.6, 1.2); this.crate(-s * 26, s * 2.5, 1.2); this.crate(-s * 27.3, s * 2.3, 1.1); this.crate(-s * 26.2, s * 2.6, .8, 1.2);
      this.crate(s * 24.2, s * 9.8 - 0, 1.1); this.crate(s * 11.8, s * 22.6, 1.2); this.crate(s * 13, s * 22.9, 1);
      this.barrel(s * 9.3, s * 7.2, 0x3e6b6e); this.barrel(s * 9.2, s * 6.4, 0xa4512c); this.barrel(-s * 23, s * 5.6, 0x3e6b6e); this.barrel(-s * 13.2, s * 21.3, 0xa4512c);
      this.sandbags(0, s * 7.6, 3.6); this.sandbags(-s * 12.6, s * 3.6, 2.8, true); this.sandbags(s * 25.6, s * -2.6 , 3); this.sandbags(-s * 5.4, s * 18.4, 2.8);
      this.box('stone', -4, 0, s * 23.6 - .25, 4, 1.1, s * 23.6 + .25); this.box('tile', -4.05, .72, s * 23.6 - .28, 4.05, .95, s * 23.6 + .28, { solid: false, ao: false });
      this.box('stone', s * 20 - 2, 0, s * 25.6 - .25, s * 20 + 2, 1.1, s * 25.6 + .25); this.box('stone', -s * 20 - 2, 0, s * 25.6 - .25, -s * 20 + 2, 1.1, s * 25.6 + .25);
      this.palm(s * 8.2, s * 24.6, 7); this.palm(-s * 8.4, s * 25.2, 6.2); this.palm(-s * 7.4, s * 2.2, 6.6); this.palm(s * 27.4, s * 26.6, 7.4);
      for (const [x, z, r] of [[-s * 9.91, s * 12.05, s * PI / 2], [s * 9.91, -s * 15.95, -s * PI / 2]]) this.put('rug', new THREE.PlaneGeometry(1.35, 2.1), { m: this.at(x, 1.95, z, r), uv: false });
    });
    // fountain
    const R = 2.1; for (const [r0, y0, y1] of [[R, 0, .85], [.45, 0, 1.7]]) this.put('tile', new THREE.CylinderGeometry(r0, r0 * 1.05, y1 - y0, 8), { m: this.at(0, (y0 + y1) / 2, 0, PI / 8), ao: true });
    const rim = new THREE.Shape(); for (let i = 0; i < 8; i++) rim.lineTo(Math.cos(i * PI / 4) * 2.3, Math.sin(i * PI / 4) * 2.3); const rh = new THREE.Path(); for (let i = 0; i < 8; i++) rh.lineTo(Math.cos(i * PI / 4) * 1.8, Math.sin(i * PI / 4) * 1.8); rim.holes.push(rh);
    this.put('stone', new THREE.ExtrudeGeometry(rim, { depth: .16, bevelEnabled: false }), { m: this.at(0, 1, 0, PI / 8, 1, PI / 2) });
    this.put('water', new THREE.CircleGeometry(1.95, 24), { m: this.at(0, .9, 0, 0, 1, -PI / 2), tint: 0x2f7f86 });
    this.put('stone', new THREE.CylinderGeometry(.95, .3, .3, 12), { m: this.at(0, 1.8, 0) }); this.put('water', new THREE.CircleGeometry(.85, 16), { m: this.at(0, 1.955, 0, 0, 1, -PI / 2), tint: 0x3f9399 });
    this.solid(-1.95, 0, -1.95, 1.95, .98, 1.95); this.solid(-.45, .9, -.45, .45, 1.9, .45);
    // ring of houses closing the map
    const inner = HALF; for (let side = 0; side < 4; side++) for (let i = -4; i < 4; i++) {
      const a = i * 8, h = 6 + Math.floor(rnd() * 5) * .8, tint = T[Math.floor(rnd() * 5)], d = 7; let b, w;
      if (side === 0) b = [a, inner, a + 8, inner + d]; if (side === 1) b = [a, -inner - d, a + 8, -inner]; if (side === 2) b = [inner, a, inner + d, a + 8]; if (side === 3) b = [-inner - d, a, -inner, a + 8];
      this.box('plaster', b[0], 0, b[1], b[2], h, b[3], { tint, solid: false }); this.roofline(b[0], b[1], b[2], b[3], h, tint);
      const c = a + 4, at = (o, y, f) => side === 0 ? f(c + o, y, inner, PI) : side === 1 ? f(c + o, y, -inner, 0) : side === 2 ? f(inner, y, c + o, -PI / 2) : f(-inner, y, c + o, PI / 2);
      const gallery = (side === 3 && a >= 6 - 8 && a < 22) || (side === 2 && a < 0);
      at(-2, 0, (x, y, z, r) => this.doorAt(x, z, r, [0x7fb7b4, 0xd8a878, 0xffffff][(i + side + 8) % 3])); if (!gallery) { at(1.8, 1.4, (x, y, z, r) => this.windowAt(x, y, z, r, .8, 1.1)); if ((i + side) % 2) at(-.2, 3.6, (x, y, z, r) => this.balcony(x, y, z, r, 2.6)); else { at(-2, 3.8, (x, y, z, r) => this.windowAt(x, y, z, r)); at(1.8, 3.8, (x, y, z, r) => this.windowAt(x, y, z, r)); } }
    }
    this.solid(-40, 0, 32, 40, 12, 40); this.solid(-40, 0, -40, 40, 12, -32); this.solid(32, 0, -40, 40, 12, 40); this.solid(-40, 0, -40, -32, 12, 40);
    // skyline beyond the walls: domes and wind towers, scenery only
    for (let i = 0; i < 46; i++) { const a = i / 46 * 6.283 + rnd() * .1, r = 52 + rnd() * 34, x = Math.cos(a) * r, z = Math.sin(a) * r, w = 6 + rnd() * 6, h = 7 + rnd() * 8, tint = T[i % 5]; this.box('plaster', x - w / 2, 0, z - w / 2, x + w / 2, h, z + w / 2, { solid: false, tint });
      if (i % 5 === 0) { this.put('tile', new THREE.CylinderGeometry(w * .34, w * .34, 1.6, 20), { m: this.at(x, h + .8, z) }); const pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector2(w * .36 * Math.cos(t * PI / 2) ** .75, 1.6 + w * .5 * Math.sin(t * PI / 2))); } this.put('matte', new THREE.LatheGeometry(pts, 24), { m: this.at(x, h, z), tint: i % 2 ? 0x4c9a98 : 0xd8c4a0 }); }
      else if (i % 5 === 2) { this.box('plaster', x - 1.5, h, z - 1.5, x + 1.5, h + 6, z + 1.5, { solid: false, tint }); for (const s of [-.8, 0, .8]) for (const f of [-1.52, 1.52]) { this.box('matte', x + s - .2, h + 2.8, z + f - .02, x + s + .2, h + 5.4, z + f + .02, { solid: false, tint: 0x3a2a1c, ao: false }); this.box('matte', x + f - .02, h + 2.8, z + s - .2, x + f + .02, h + 5.4, z + s + .2, { solid: false, tint: 0x3a2a1c, ao: false }); } } }
    this.put('matte', new THREE.CircleGeometry(170, 40), { m: this.at(0, -.06, 0, 0, 1, -PI / 2), tint: 0xcaa878 });
    // ground, with contact darkening beside tall solids
    this.put('ground', g, {}); const G = this.buckets.ground[0], p = G.attributes.position, c = G.attributes.color; const tall = this.solids.filter(b => b[1] < .1);
    for (let i = 0; i < p.count; i++) { let k = 1; const x = p.getX(i), z = p.getZ(i); for (const b of tall) { const d = Math.hypot(Math.max(b[0] - x, 0, x - b[3]), Math.max(b[2] - z, 0, z - b[5])), r = Math.min(1.6, b[4] * .7); if (d < r) k = Math.min(k, .55 + .45 * d / r); } c.setXYZ(i, k, k, k); }
  }
  // ---------- collision ----------
  ray(o, d, max = 200) {
    let best = max, n = null;
    if (d.y < -1e-6) { const t = -o.y / d.y; if (t < best) { best = t; n = [0, 1, 0]; } }
    for (const b of this.solids) {
      let t0 = 0, t1 = best, ax = -1, sg = 0, hit = true;
      for (let a = 0; a < 3; a++) { const O = a === 0 ? o.x : a === 1 ? o.y : o.z, D = a === 0 ? d.x : a === 1 ? d.y : d.z; if (Math.abs(D) < 1e-9) { if (O < b[a] || O > b[a + 3]) { hit = false; break; } continue; } let p = (b[a] - O) / D, q = (b[a + 3] - O) / D, s = -1; if (p > q) { [p, q] = [q, p]; s = 1; } if (p > t0) { t0 = p; ax = a; sg = s; } if (q < t1) t1 = q; if (t0 > t1) { hit = false; break; } }
      if (hit && ax >= 0 && t0 < best) { best = t0; n = [0, 0, 0]; n[ax] = sg; }
    }
    return { t: best, n };
  }
  sees(a, b) { const d = b.clone().sub(a), l = d.length(); return this.ray(a, d.divideScalar(l), l).t >= l - .01; }
  blocked(x, y, z, r, h) { for (const b of this.solids) if (x + r > b[0] && x - r < b[3] && z + r > b[2] && z - r < b[5] && y + h > b[1] && y < b[4] - .001) return b; return null; }
  move(a, dt, r = .34) {
    const h = a.crouch > .5 ? 1.25 : 1.8, p = a.pos, v = a.vel;
    for (const ax of ['x', 'z']) {
      const old = p[ax]; p[ax] += v[ax] * dt; const b = this.blocked(p.x, p.y, p.z, r, h);
      if (b) { const up = b[4] - p.y; if (a.grounded && up <= .45 && !this.blocked(p.x, b[4], p.z, r, h)) p.y = b[4]; else { p[ax] = old; v[ax] = 0; } }
    }
    v.y -= 16 * dt; const oy = p.y; p.y += v.y * dt; a.grounded = false; const b = this.blocked(p.x, p.y, p.z, r, h);
    if (b) { if (v.y <= 0) { p.y = Math.min(oy, b[4]) < b[4] - .5 ? oy : b[4]; a.grounded = true; } else p.y = oy; v.y = 0; }
    if (p.y <= 0) { p.y = 0; v.y = 0; a.grounded = true; }
  }
  // ---------- navigation: 1 m grid + A* ----------
  buildNav() { const N = this.N = HALF * 2; this.walk = new Uint8Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) this.walk[j * N + i] = this.blocked(i - HALF + .5, .46, j - HALF + .5, .42, 1.3) ? 0 : 1;
    // keep only the area connected to the player spawn
    const seen = new Uint8Array(N * N), q = [this.cell(0, 28)]; seen[q[0]] = 1; while (q.length) { const c = q.pop(); for (const d of [1, -1, N, -N]) { const n = c + d; if (n >= 0 && n < N * N && !seen[n] && this.walk[n] && !(d === 1 && n % N === 0) && !(d === -1 && c % N === 0)) { seen[n] = 1; q.push(n); } } } this.walk = seen; this.open = []; seen.forEach((v, i) => v && this.open.push(i)); }
  cell(x, z) { const c = v => Math.min(this.N - 1, Math.max(0, Math.floor(v + HALF))); return c(z) * this.N + c(x); }
  ctr(c) { return new THREE.Vector3(c % this.N - HALF + .5, 0, Math.floor(c / this.N) - HALF + .5); }
  canStand(x, z) { return this.walk[this.cell(x, z)] === 1; }
  nearest(x, z) { const c = this.cell(x, z); if (this.walk[c]) return c; let b = this.open[0], bd = 1e9; for (const o of this.open) { const p = this.ctr(o), d = (p.x - x) ** 2 + (p.z - z) ** 2; if (d < bd) { bd = d; b = o; } } return b; }
  randomOpen() { return this.ctr(this.open[Math.floor(Math.random() * this.open.length)]); }
  clearLine(a, b) { const n = Math.ceil(a.distanceTo(b) * 3); const nx = -(b.z - a.z), nz = b.x - a.x, l = Math.hypot(nx, nz) || 1; for (let i = 0; i <= n; i++) { const t = i / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t; for (const s of [-.35, .35]) if (!this.canStand(x + nx / l * s, z + nz / l * s)) return false; } return true; }
  path(from, to) {
    const N = this.N, s = this.nearest(from.x, from.z), e = this.nearest(to.x, to.z), g = new Float32Array(N * N).fill(1e9), prev = new Int32Array(N * N).fill(-1), done = new Uint8Array(N * N), ex = e % N, ey = Math.floor(e / N), heap = [];
    const H = c => { const a = Math.abs(c % N - ex), b = Math.abs(Math.floor(c / N) - ey); return Math.max(a, b) + .414 * Math.min(a, b); };
    const push = (c, f) => { heap.push([f, c]); let i = heap.length - 1; while (i) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break;[heap[q], heap[i]] = [heap[i], heap[q]]; i = q; } };
    const pop = () => { const t = heap[0], l = heap.pop(); if (heap.length) { heap[0] = l; let i = 0; for (; ;) { let k = 2 * i + 1; if (k >= heap.length) break; if (k + 1 < heap.length && heap[k + 1][0] < heap[k][0]) k++; if (heap[i][0] <= heap[k][0]) break;[heap[k], heap[i]] = [heap[i], heap[k]]; i = k; } } return t[1]; };
    g[s] = 0; push(s, H(s));
    while (heap.length) { const c = pop(); if (c === e) break; if (done[c]) continue; done[c] = 1; const x = c % N, y = Math.floor(c / N);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { if (!dx && !dy) continue; const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= N || Y >= N) continue; const n = Y * N + X; if (!this.walk[n] || (dx && dy && !(this.walk[y * N + X] && this.walk[Y * N + x]))) continue; const w = g[c] + (dx && dy ? 1.414 : 1); if (w < g[n]) { g[n] = w; prev[n] = c; push(n, w + H(n)); } } }
    const pts = []; for (let c = e; c !== -1; c = prev[c]) pts.push(this.ctr(c)); pts.reverse();
    const out = []; let i = 0; while (i < pts.length - 1) { let j = Math.min(pts.length - 1, i + 14); while (j > i + 1 && !this.clearLine(pts[i], pts[j])) j--; out.push(pts[j]); i = j; } return out;
  }
}
