import * as THREE from 'three';
// Every surface is generated here, so the demo ships with no third-party art.
const hash = (x, y, s = 0) => { let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1274126177); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
const sm = t => t * t * (3 - 2 * t);
const mod = (a, n) => ((a % n) + n) % n;
function noise(u, v, p, s) { // tileable value noise, p cells per tile
  const x = u * p, y = v * p, xi = Math.floor(x), yi = Math.floor(y), fx = sm(x - xi), fy = sm(y - yi);
  const a = hash(mod(xi, p), mod(yi, p), s), b = hash(mod(xi + 1, p), mod(yi, p), s), c = hash(mod(xi, p), mod(yi + 1, p), s), d = hash(mod(xi + 1, p), mod(yi + 1, p), s);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
const fbm = (u, v, p, s, o = 5) => { let a = .5, r = 0, t = 0; for (let i = 0; i < o; i++) { r += a * noise(u, v, p, s + i); t += a; a *= .5; p *= 2; } return r / t; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const step = (a, b, x) => sm(clamp((x - a) / (b - a)));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

function finish(c, srgb = true) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function surface(size, strength, fn) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c; };
  const c = mk(), n = mk(), cx = c.getContext('2d', { willReadFrequently: true }), nx = n.getContext('2d', { willReadFrequently: true });
  const ci = cx.createImageData(size, size), ni = nx.createImageData(size, size), H = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const r = fn(x / size, y / size), i = y * size + x; H[i] = r[3];
    ci.data[i * 4] = r[0]; ci.data[i * 4 + 1] = r[1]; ci.data[i * 4 + 2] = r[2]; ci.data[i * 4 + 3] = 255;
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, h = (a, b) => H[mod(b, size) * size + mod(a, size)];
    const dx = (h(x - 1, y) - h(x + 1, y)) * strength, dy = (h(x, y + 1) - h(x, y - 1)) * strength, l = Math.hypot(dx, dy, 1);
    ni.data[i * 4] = (dx / l * .5 + .5) * 255; ni.data[i * 4 + 1] = (dy / l * .5 + .5) * 255; ni.data[i * 4 + 2] = (1 / l * .5 + .5) * 255; ni.data[i * 4 + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); nx.putImageData(ni, 0, 0);
  return { map: finish(c), normalMap: finish(n, false) };
}
function draw(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d', { willReadFrequently: true }), w, h); return finish(c); }

export function makeMaterials(low) {
  const S = low ? 256 : 512;
  const std = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .92, metalness: 0, ...o });
  const plaster = surface(S, 5, (u, v) => {
    const a = fbm(u, v, 4, 1), b = fbm(u, v, 24, 9, 4), st = fbm(u, v, 3, 40, 4), chip = step(.60, .64, fbm(u, v, 6, 21));
    let c = mix([206, 178, 139], [232, 211, 176], a); c = mix(c, [168, 136, 100], step(.52, .8, st) * .5); c = mix(c, [158, 122, 86], chip * .8);
    const g = (b - .5) * 34; return [c[0] + g, c[1] + g, c[2] + g, a * .5 + b * .35 - chip * .35];
  });
  const stone = surface(S, 6, (u, v) => {
    const R = 6, ry = v * R, r = Math.floor(ry), off = hash(r, 3) * .5 + (r % 2) * .5, C = 4, rx = mod(u * C + off, C), k = Math.floor(rx);
    const w = (fbm(u, v, 20, 4, 3) - .5) * .05, fx = rx - k, fy = ry - r, e = Math.min(Math.min(fx, 1 - fx) * 1.5, Math.min(fy, 1 - fy)) + w;
    const m = step(.02, .085, e), t = hash(k, r, 7), n = fbm(u, v, 16, 2), big = fbm(u, v, 3, 60);
    let c = mix([176, 146, 107], [218, 193, 152], t * .65 + n * .35); c = mix(c, [150, 122, 92], step(.5, .8, big) * .4); c = mix([118, 95, 70], c, m);
    const g = (n - .5) * 46; return [c[0] + g, c[1] + g, c[2] + g, m * (.7 + t * .2) + n * .4];
  });
  const ground = surface(S * 2, 6, (u, v) => {
    const R = 7, wu = u + (fbm(u, v, 6, 80, 2) - .5) * .03, wv = v + (fbm(u, v, 6, 90, 2) - .5) * .03, ry = mod(wv, 1) * R, r = Math.floor(ry), rx = mod(wu * 5 + hash(r, 11), 5), k = Math.floor(rx);
    const e = Math.min(Math.min(rx - k, 1 - rx + k) * 1.4, Math.min(ry - r, 1 - ry + r)), m = step(.02, .1, e), t = hash(k, r, 5), n = fbm(u, v, 32, 6, 4);
    const sand = step(.42, .62, fbm(u, v, 4, 33)), g = (n - .5) * 50;
    let c = mix([112, 94, 74], mix([164, 143, 114], [196, 174, 141], t), m); c = mix(c, [205, 176, 134], sand * .85);
    return [c[0] + g, c[1] + g, c[2] + g, (m * .8 + t * .15) * (1 - sand * .85) + sand * .6 + n * .35];
  });
  const wood = surface(256, 4, (u, v) => {
    const P = 5, k = Math.floor(u * P), f = u * P - k, gap = step(.0, .06, Math.min(f, 1 - f)), gr = noise(u, v * .08, 90, 3 + k) * .6 + noise(u, v, 40, 8) * .4, t = hash(k, 1);
    let c = mix([126, 94, 64], [186, 148, 104], gr * .7 + t * .3); c = mix([52, 36, 22], c, gap); return [...c, gap + gr * .3];
  });
  const lattice = draw(256, 256, (g, w) => {
    g.fillStyle = '#120b07'; g.fillRect(0, 0, w, w); const n = 4, s = w / n;
    for (const [col, lw, o] of [['#4a2f1b', 9, 1], ['#7e5533', 5, 0]]) {
      g.strokeStyle = col; g.lineWidth = lw;
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const x = (i + .5) * s, y = (j + .5) * s + o, r = s * .36;
        for (const a of [0, Math.PI / 4]) { g.save(); g.translate(x, y); g.rotate(a); g.strokeRect(-r * .72, -r * .72, r * 1.44, r * 1.44); g.restore(); }
        g.beginPath(); g.moveTo(x - s / 2, y); g.lineTo(x - r, y); g.moveTo(x + r, y); g.lineTo(x + s / 2, y); g.moveTo(x, y - s / 2); g.lineTo(x, y - r); g.moveTo(x, y + r); g.lineTo(x, y + s / 2); g.stroke();
      }
    }
  });
  const tile = draw(512, 512, (g, w) => {
    g.fillStyle = '#e7dcc3'; g.fillRect(0, 0, w, w); const n = 4, s = w / n;
    const star = (x, y, r, col, line) => { g.save(); g.translate(x, y); g.fillStyle = col; g.beginPath(); for (let i = 0; i < 16; i++) { const q = i % 2 ? r * .765 : r, a = i * Math.PI / 8; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); if (line) { g.strokeStyle = line; g.lineWidth = 4; g.stroke(); } g.restore(); };
    for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) star(i * s, j * s, s * .3, '#c98a3a', '#6d4a1f');
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const x = (i + .5) * s, y = (j + .5) * s; star(x, y, s * .5, (i + j) % 2 ? '#1d6f7c' : '#1f4f86', '#efe6d0'); star(x, y, s * .28, '#e7dcc3'); star(x, y, s * .16, '#1a8a86'); }
    for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '60,40,20' : '255,245,220'},.07)`; g.fillRect(Math.random() * w, Math.random() * w, 3, 3); }
  });
  const cloth = draw(256, 256, (g, w) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, w); g.fillStyle = '#c9bda6'; for (let i = 0; i < 4; i++) g.fillRect(i * 64, 0, 26, w);
    g.globalAlpha = .06; g.fillStyle = '#000'; for (let i = 0; i < w; i += 2) { g.fillRect(i, 0, 1, w); g.fillRect(0, i, w, 1); }
  });
  const rug = draw(256, 384, (g, w, h) => {
    g.fillStyle = '#6d1f1c'; g.fillRect(0, 0, w, h); const b = (m, c) => { g.fillStyle = c; g.fillRect(m, m, w - 2 * m, h - 2 * m); };
    b(10, '#d7b06a'); b(15, '#1f3450'); b(38, '#d7b06a'); b(42, '#8a2a22');
    g.fillStyle = '#d7b06a'; for (let i = 0; i < 9; i++) for (const y of [26, h - 26]) { g.save(); g.translate(26 + i * 25.5, y); g.rotate(.785); g.fillRect(-6, -6, 12, 12); g.restore(); }
    for (let i = 1; i < 14; i++) for (const x of [26, w - 26]) { g.save(); g.translate(x, 26 + i * 25.5); g.rotate(.785); g.fillRect(-6, -6, 12, 12); g.restore(); }
    for (let k = 0; k < 3; k++) for (const [r, c] of [[56, '#d7b06a'], [48, '#1f3450'], [32, '#c9743a'], [18, '#e9d9b0']]) { g.fillStyle = c; g.beginPath(); const y = 96 + k * 96; g.moveTo(w / 2, y - r); g.lineTo(w / 2 + r * 1.2, y); g.lineTo(w / 2, y + r); g.lineTo(w / 2 - r * 1.2, y); g.fill(); }
  });
  const frond = draw(128, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h); g.strokeStyle = '#7d8a45'; g.lineWidth = 6; g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.stroke();
    for (let i = 0; i < 62; i++) { const y = h - i * 8, l = Math.sin(Math.min(1, (i + 6) / 40) * 1.57) * (i > 48 ? (64 - i) / 16 : 1) * 60; g.strokeStyle = ['#5d7336', '#6f8440', '#4d642d'][i % 3]; g.lineWidth = 5; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(w / 2, y); g.lineTo(w / 2 + s * l, y - 34); g.stroke(); } }
  });
  const camo = surface(256, 1.5, (u, v) => { const a = step(.48, .52, fbm(u, v, 5, 3, 3)), b = step(.55, .59, fbm(u, v, 7, 13, 3)), w = (noise(u, v, 128, 5) - .5) * 24, k = 236 - a * 62 - b * 48 + w; return [k, k, k * .97, noise(u, v, 128, 5) * .5]; });
  const v2 = k => new THREE.Vector2(k, k);
  return {
    plaster: std({ ...plaster, normalScale: v2(.7) }), stone: std({ ...stone }), ground: std({ ...ground }), wood: std({ ...wood, roughness: .8 }),
    lattice: std({ map: lattice, roughness: .8 }), tile: std({ map: tile, roughness: .35 }), cloth: std({ map: cloth, side: THREE.DoubleSide }), rug: std({ map: rug, side: THREE.DoubleSide }),
    frond: std({ map: frond, alphaTest: .4, side: THREE.DoubleSide }), paint: std({ roughness: .5, metalness: .25 }), matte: std({}), metal: std({ roughness: .4, metalness: .8 }),
    water: std({ roughness: .06, metalness: .1, transparent: true, opacity: .82 }), glow: new THREE.MeshBasicMaterial({ color: 0xffd08a }),
    soldier: std({ ...camo, roughness: .88 })
  };
}
export const radial = (stops, size = 128) => draw(size, size, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); stops.forEach(([p, c]) => r.addColorStop(p, c)); g.fillStyle = r; g.fillRect(0, 0, w, w); });
