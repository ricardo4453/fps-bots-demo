import * as THREE from 'three';
import { makeMaterials, radial } from './textures.js';
import { World, HALF } from './world.js';
import { Soldier, viewModel } from './models.js';
import { Brain, LEVELS } from './bot.js';
import { Sound } from './audio.js';

const $ = id => document.getElementById(id), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), R = (a, b) => a + Math.random() * (b - a);
const touch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
document.body.classList.toggle('touch', touch);
const GUNS = { rifle: { name: 'KX-4 Carbine', mag: 30, dmg: 27, head: 80, rate: .092, reload: 2.1, auto: true, spread: .017, kick: .0125, fov: 48 }, pistol: { name: 'P9 Sidearm', mag: 15, dmg: 34, head: 100, rate: .16, reload: 1.4, auto: false, spread: .012, kick: .022, fov: 60 } };
const NAMES = ['Saqr', 'Nimr', 'Barq', 'Dhib', 'Raad', 'Sahm', 'Fahd'];
const MODES = { team: { label: 'Team battle', goal: 30 }, ffa: { label: 'Free-for-all', goal: 15 } };

class Actor {
  constructor(id, name) { Object.assign(this, { id, name, pos: V(), vel: V(), yaw: 0, pitch: 0, hp: 100, alive: false, crouch: 0, grounded: true, kills: 0, deaths: 0, gun: 'rifle', ammo: 30, reload: 0, cool: 0, hurtAge: 99, hurtBy: null, firedAge: 99, shield: 0, respawn: 0, fallDir: 1, stepD: 0 }); }
  eye(out = V()) { return out.set(this.pos.x, this.pos.y + 1.62 - this.crouch * .5, this.pos.z); }
  chest() { return V(this.pos.x, this.pos.y + 1.2 - this.crouch * .35, this.pos.z); }
}

class Game {
  constructor() {
    const r = this.r = new THREE.WebGLRenderer({ canvas: $('view'), antialias: !touch, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.02; r.autoClear = false;
    this.maxPR = Math.min(devicePixelRatio, touch ? 1.6 : 2); this.pr = this.maxPR; r.setPixelRatio(this.pr);
    this.scene = new THREE.Scene(); this.scene.fog = new THREE.Fog(0xdcc6a2, 30, 135); this.cam = new THREE.PerspectiveCamera(74, 1, .05, 400); this.cam.rotation.order = 'YXZ';
    this.sunDir = V(-.62, .62, .48).normalize(); this.sky(); this.lights(); this.mats = makeMaterials(touch); this.world = new World(this.scene, this.mats);
    this.gunScene = new THREE.Scene(); this.gunScene.environment = this.scene.environment; this.gunScene.environmentIntensity = .75; this.gunCam = new THREE.PerspectiveCamera(52, 1, .01, 10);
    const s2 = new THREE.DirectionalLight(0xffe0b0, 2.6); s2.position.set(-1, 2, 1.2); this.gunScene.add(s2, new THREE.HemisphereLight(0xcfe0f0, 0x9a7a50, .8)); this.gunSun = s2; this.vm = { rifle: viewModel('rifle', this.mats.soldier, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .45 })), pistol: viewModel('pistol', this.mats.soldier, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45, metalness: .55 })) };
    for (const v of Object.values(this.vm)) { v.visible = false; this.gunScene.add(v); } this.flashTex = radial([[0, 'rgba(255,250,220,1)'], [.25, 'rgba(255,200,90,.85)'], [.6, 'rgba(255,120,30,.25)'], [1, 'rgba(255,90,0,0)']]);
    this.vmFlash = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false })); this.vmFlash.visible = false; this.gunScene.add(this.vmFlash);
    this.effects(); this.snd = new Sound(); this.actors = []; this.state = 'menu'; this.time = 0; this.level = LEVELS.normal; this.keys = {}; this.stick = { x: 0, y: 0 }; this.sens = 1; this.shake = 0; this.recoil = V(); this.bob = 0; this.ads = 0; this.sway = V(); this.frame = 0;
    this.raster = this.miniBase(); this.input(); this.resize(); addEventListener('resize', () => this.resize()); $('view').addEventListener('webglcontextlost', () => this.pause()); $('view').addEventListener('webglcontextrestored', () => setTimeout(() => this.bakeSky(), 0)); this.last = performance.now(); r.setAnimationLoop(() => this.loop());
  }
  sky() {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sun: { value: this.sunDir } }, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 d;uniform vec3 sun;float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
      void main(){vec3 v=normalize(d);float y=max(v.y,0.);vec3 c=mix(vec3(.80,.63,.42),vec3(.42,.58,.72),smoothstep(0.,.32,y));c=mix(c,vec3(.13,.29,.52),smoothstep(.25,1.,y));vec2 q=v.xz/(y+.12)*1.3;float f=n(q)*.5+n(q*2.1)*.27+n(q*4.3)*.14+n(q*9.)*.09;c=mix(c,vec3(1.,.93,.82),smoothstep(.52,.8,f)*.6*smoothstep(.03,.25,y));float s=max(dot(v,sun),0.);c+=vec3(1.,.72,.38)*(pow(s,9.)*.22+pow(s,90.)*.5)+vec3(1.,.9,.7)*smoothstep(.9988,.9995,s)*8.;gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }` });
    const dome = this.dome = new THREE.Mesh(new THREE.SphereGeometry(300, 32, 20), m); dome.frustumCulled = false; this.scene.environmentIntensity = .38; this.scene.add(dome); this.bakeSky();
  }
  bakeSky() { const s = new THREE.Scene(), d = this.dome.clone(); d.position.set(0, 0, 0); s.add(d); const pm = new THREE.PMREMGenerator(this.r); this.scene.environment = pm.fromScene(s, 0, .1, 500).texture; pm.dispose(); if (this.gunScene) this.gunScene.environment = this.scene.environment; }
  lights() {
    const s = this.sun = new THREE.DirectionalLight(0xffd9a0, 3.7); s.position.copy(this.sunDir).multiplyScalar(80); s.castShadow = true; const c = s.shadow.camera; c.left = c.bottom = -46; c.right = c.top = 46; c.near = 10; c.far = 160; s.shadow.mapSize.setScalar(touch ? 2048 : 4096); s.shadow.bias = -.0004; s.shadow.normalBias = .05;
    this.scene.add(s, new THREE.HemisphereLight(0xd6d3cc, 0xc49a66, 1.0)); this.flash = new THREE.PointLight(0xffb060, 0, 9, 1.6); this.scene.add(this.flash);
  }
  effects() {
    const puff = radial([[0, 'rgba(255,255,255,.75)'], [.5, 'rgba(255,255,255,.28)'], [1, 'rgba(255,255,255,0)']]); const pool = (n, f) => Array.from({ length: n }, () => { const o = f(); o.visible = false; this.scene.add(o); return { o, life: 0, v: V() }; });
    this.puffs = pool(48, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, depthWrite: false, transparent: true }))); this.flashes = pool(10, () => new THREE.Sprite(new THREE.SpriteMaterial({ map: this.flashTex, blending: THREE.AdditiveBlending, depthWrite: false })));
    this.tracers = pool(24, () => new THREE.Mesh(new THREE.BoxGeometry(.018, .018, 1), new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false })));
    const hole = radial([[0, 'rgba(20,14,8,.95)'], [.3, 'rgba(40,28,18,.8)'], [.55, 'rgba(120,95,65,.35)'], [1, 'rgba(0,0,0,0)']], 64); this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(.13, .13), new THREE.MeshBasicMaterial({ map: hole, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), 140); this.decals.count = 0; this.decals.frustumCulled = false; this.decalN = 0; this.scene.add(this.decals);
    const n = touch ? 140 : 320, p = new Float32Array(n * 3); for (let i = 0; i < n; i++) { p[i * 3] = R(-14, 14); p[i * 3 + 1] = R(0, 7); p[i * 3 + 2] = R(-14, 14); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); this.dust = new THREE.Points(g, new THREE.PointsMaterial({ map: puff, size: .035, transparent: true, opacity: .55, color: 0xffe2b0, depthWrite: false })); this.dust.frustumCulled = false; this.scene.add(this.dust);
  }
  spawnFx(pool, pos, life, scale, color) { const f = pool.reduce((a, b) => a.life <= b.life ? a : b); f.life = f.max = life; f.o.visible = true; f.o.position.copy(pos); f.s = scale; f.o.scale.setScalar(scale); if (color) f.o.material.color.set(color); f.o.material.rotation = Math.random() * 6; return f; }
  // ---------- match ----------
  hostile(a, b) { return a !== b && (this.mode === 'ffa' || a.team !== b.team); }
  start(mode, level) {
    this.snd.start(); this.actors.forEach(a => a.body && this.scene.remove(a.body.root)); this.mode = mode; this.level = LEVELS[level]; this.score = { blue: 0, red: 0 }; this.clock = 300; this.actors = []; this.feed = []; $('feed').innerHTML = '';
    const p = this.player = new Actor(0, 'You'); p.team = 'blue'; p.mags = { rifle: 30, pistol: 15 }; this.actors.push(p);
    for (let i = 0; i < 7; i++) { const a = new Actor(i + 1, NAMES[i]); a.team = i < 3 ? 'blue' : 'red'; a.body = new Soldier(this.mats.soldier, mode === 'ffa' ? 'ffa' : a.team, i); this.scene.add(a.body.root); if (mode === 'team' && a.team === 'blue') { const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.tag(a.name), depthTest: false, transparent: true, sizeAttenuation: false })); t.scale.set(.1, .025, 1); t.position.y = 2.05; a.body.root.add(t); a.tag = t; } a.brain = new Brain(a, this); this.actors.push(a); }
    this.actors.forEach(a => this.spawn(a, true)); $('modeName').textContent = MODES[mode].label; $('goal').textContent = `First to ${MODES[mode].goal}`; $('score').className = mode; this.state = 'play'; this.ui(); this.lock(); this.hud(true); this.count = 0;
  }
  tag(n) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d', { willReadFrequently: true }); g.font = '600 30px "Bahnschrift","Roboto Condensed",sans-serif'; g.textAlign = 'center'; g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.6)'; g.strokeText(n, 128, 28); g.fillStyle = '#8fd4ff'; g.fillText(n, 128, 28); g.beginPath(); g.moveTo(118, 42); g.lineTo(138, 42); g.lineTo(128, 54); g.fill(); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; }
  spawn(a, first) {
    let best = null, bs = -1e9; const blue = a.team === 'blue';
    for (let i = 0; i < 24; i++) { let p; if (this.mode === 'team') { p = V(R(-16, 16), 0, (blue ? 1 : -1) * R(26, 30.5)); if (a === this.player && first) p.set(1.5, 0, 29.5); if (!this.world.canStand(p.x, p.z)) continue; } else p = this.world.randomOpen(); let s = 0, near = 99; for (const e of this.actors) if (e.alive) { const d = e.pos.distanceTo(p); if (this.hostile(a, e)) near = Math.min(near, d); else if (d < 1.6) s -= 60; } s += Math.min(near, 30) + Math.random() * 6; if (near < 34 && this.actors.some(e => e.alive && this.hostile(a, e) && e.pos.distanceTo(p) < 34 && this.world.sees(e.eye(), p.clone().setY(1.4)))) s -= 25; if (s > bs) { bs = s; best = p; } }
    a.pos.copy(best || V(0, 0, blue ? 29 : -29)); a.vel.set(0, 0, 0); a.yaw = this.mode === 'team' ? (blue ? 0 : Math.PI) : Math.atan2(a.pos.x, a.pos.z); a.pitch = 0; Object.assign(a, { hp: 100, alive: true, crouch: 0, reload: 0, cool: 0, hurtAge: 99, hurtBy: null, firedAge: 99, shield: 1.5, ammo: 30, gun: 'rifle' }); if (a.mags) { a.mags.rifle = 30; a.mags.pistol = 15; this.ads = 0; $('dead').hidden = true; } a.brain?.reset();
  }
  reload(a) { const g = GUNS[a.gun]; if (a.reload > 0 || a.ammo >= g.mag || !a.alive) return; a.reload = g.reload; if (a === this.player) this.snd.reload(g.reload); }
  swap(to) { const p = this.player; if (!p?.alive) return; const n = to || (p.gun === 'rifle' ? 'pistol' : 'rifle'); if (n === p.gun) return; p.mags[p.gun] = p.ammo; p.gun = n; p.ammo = p.mags[n]; p.reload = 0; p.cool = .35; this.draw = 1; this.snd.click(); }
  fire(a, spread) {
    const g = GUNS[a.gun], me = a === this.player; a.ammo--; a.cool = g.rate; a.firedAge = 0; a.shield = 0; const o = a.eye(), s = Math.sqrt(Math.random()) * spread, th = Math.random() * 6.283, y = a.yaw + Math.cos(th) * s, p = a.pitch + Math.sin(th) * s, d = V(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
    const w = this.world.ray(o, d, 150); let t = w.t, hit = null, head = false; for (const e of this.actors) { if (!e.alive || !this.hostile(a, e)) continue; const h = this.rayActor(e, o, d); if (h && h.t < t) { t = h.t; hit = e; head = h.head; } } const end = o.clone().addScaledVector(d, t);
    const mz = V(); if (me) { const v = this.vm[a.gun]; v.updateWorldMatrix(true, false); mz.copy(v.userData.muzzle).applyMatrix4(v.matrixWorld).applyMatrix4(this.cam.matrixWorld); } else a.body.muzzleWorld(mz);
    const len = mz.distanceTo(end); if (len > 4 && (!me || a.ammo % 2)) { const f = this.tracers.reduce((x, z) => x.life <= z.life ? x : z); f.o.visible = true; f.life = len / 190; f.from = mz.clone(); f.dir = end.clone().sub(mz).normalize(); f.len = len; f.t = 0; f.o.lookAt(0, 0, 0); f.o.quaternion.setFromUnitVectors(V(0, 0, 1), f.dir); }
    if (hit) { this.spawnFx(this.puffs, end, .3, .28, 0x8a4a3a); this.damage(hit, (head ? g.head : g.dmg) * (me ? 1 : this.level.dmg * (hit === this.player ? 1 : 1.35)), a, head); if (me) { this.mark(head, !hit.alive); hit.alive && this.snd.hit(head); } }
    else if (w.n && t < 149) { const f = this.spawnFx(this.puffs, end.clone().addScaledVector(V(...w.n), .08), .55, .3, 0xd9bd90); f.v.set(...w.n).multiplyScalar(.9).add(V(0, .4, 0)); const m = new THREE.Matrix4().compose(end.addScaledVector(V(...w.n), .008), new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), V(...w.n)), V(1, 1, 1).multiplyScalar(R(.7, 1.2))); this.decals.setMatrixAt(this.decalN++ % 140, m); this.decals.count = Math.min(140, this.decalN); this.decals.instanceMatrix.needsUpdate = true; }
    if (me) { const k = g.kick * (1 - this.ads * .4) * (1 - a.crouch * .2); a.pitch = clamp(a.pitch + k * R(.75, 1.1), -1.5, 1.5); a.yaw += k * R(-.45, .45); this.recoil.z = Math.min(1.6, this.recoil.z + 1); this.recoil.x += R(-.4, .4); this.bloom = Math.min(1, (this.bloom || 0) + .16); this.vmFlash.visible = true; this.vmFlashT = .035; this.vmFlash.material.rotation = Math.random() * 6; this.flash.position.copy(mz); this.flash.intensity = 14; this.snd.shot(0, 0, a.gun === 'pistol'); }
    else { this.spawnFx(this.flashes, mz, .045, .55); const { d, pan } = this.hear(a.pos); this.snd.shot(d, pan); }
    for (const b of this.actors) if (b.brain && b.alive && this.hostile(a, b) && b.pos.distanceTo(a.pos) < 26 && Math.random() < .5) b.brain.heard(a.pos);
  }
  hear(p) { const c = this.cam.position, dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), y = this.cam.rotation.y; return { d, pan: d < .1 ? 0 : clamp((dx * Math.cos(y) - dz * Math.sin(y)) / d, -1, 1) * .8 }; }
  rayActor(e, o, d) {
    const c = e.crouch, hd = V(e.pos.x, e.pos.y + 1.62 - c * .33, e.pos.z).add(V(-Math.sin(e.yaw), 0, -Math.cos(e.yaw)).multiplyScalar(.05)), oc = o.clone().sub(hd), b = oc.dot(d), q = b * b - oc.lengthSq() + .0256; let th = q > 0 ? -b - Math.sqrt(q) : -1;
    const A = d.x * d.x + d.z * d.z, dx = o.x - e.pos.x, dz = o.z - e.pos.z, B = dx * d.x + dz * d.z, C = dx * dx + dz * dz - .078, D = B * B - A * C; let tb = -1; if (D > 0 && A > 1e-6) { const t = (-B - Math.sqrt(D)) / A, y = o.y + d.y * t - e.pos.y; if (t > 0 && y > 0 && y < 1.5 - c * .33) tb = t; }
    if (th > 0) return { t: th, head: true }; return tb > 0 ? { t: tb, head: false } : null;
  }
  damage(e, n, by, head) {
    if (e.shield > 0 || !e.alive) return; e.hp -= n; e.hurtAge = 0; e.hurtBy = by; const me = e === this.player; if (me) { this.snd.hurt(); this.shake = Math.min(1, this.shake + .35); this.hurtFlash = 1; } if (e.hp > 0) return;
    e.hp = 0; e.alive = false; e.deaths++; by.kills++; e.respawn = 3.5; e.vel.set(0, 0, 0); e.fallDir = Math.sin(e.yaw) * Math.sin(by.yaw) + Math.cos(e.yaw) * Math.cos(by.yaw) > 0 ? -1 : 1; if (this.mode === 'team') this.score[by.team]++;
    if (by === this.player) { this.snd.kill(); this.toast(head ? `Headshot: ${e.name} down` : `${e.name} down`); } if (me) { $('dead').hidden = false; $('killer').textContent = `Eliminated by ${by.name}`; this.killer = by; }
    const li = document.createElement('li'), cls = a => a === this.player ? 'me' : this.mode === 'ffa' ? 'n' : a.team; for (const [t, c] of [[by.name, cls(by)], [head ? '⌖' : '▸', 'x'], [e.name, cls(e)]]) { const s = document.createElement('span'); s.textContent = t; s.className = c; li.append(s, ' '); } $('feed').prepend(li); while ($('feed').children.length > 4) $('feed').lastChild.remove(); setTimeout(() => li.remove(), 6000);
    const top = this.mode === 'team' ? Math.max(this.score.blue, this.score.red) : Math.max(...this.actors.map(a => a.kills)); if (top >= MODES[this.mode].goal) this.finish();
  }
  mark(head, kill) { const m = $('mark'); m.className = ''; void m.offsetWidth; m.className = 'on' + (head ? ' head' : '') + (kill ? ' kill' : ''); }
  toast(t) { const e = $('toast'); e.textContent = t; e.className = ''; void e.offsetWidth; e.className = 'on'; }
  finish() {
    if (this.state !== 'play') return; this.state = 'end'; const s = [...this.actors].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths), p = this.player; let title, win;
    if (this.mode === 'team') { const d = this.score.blue - this.score.red; win = d > 0; title = d > 0 ? 'Your team wins' : d < 0 ? 'Red team wins' : 'Draw'; } else { win = s[0] === p; title = win ? 'You win' : `${s[0].name} wins`; } $('endTitle').textContent = title; $('endSub').textContent = this.mode === 'team' ? `Blue ${this.score.blue}, Red ${this.score.red}` : `You finished ${s.indexOf(p) + 1} of ${s.length}`;
    this.board($('endBoard'), s); this.snd.end(win); document.exitPointerLock?.(); this.ui();
  }
  board(el, s = [...this.actors].sort((a, b) => b.kills - a.kills || a.deaths - b.deaths)) { el.innerHTML = '<tr><th>Player</th><th>Kills</th><th>Deaths</th></tr>' + s.map(a => `<tr class="${a === this.player ? 'me' : ''} ${this.mode === 'team' ? a.team : 'n'}"><td>${a.name}</td><td>${a.kills}</td><td>${a.deaths}</td></tr>`).join(''); }
  ui() { document.body.dataset.state = this.state; }
  lock() { if (touch) return; const q = $('view').requestPointerLock?.(); q?.catch?.(() => { }); }
  pause() { if (this.state !== 'play') return; this.state = 'pause'; this.keys = {}; this.trigger = this.aim = false; this.stick.x = this.stick.y = 0; this.ui(); document.exitPointerLock?.(); }
  resume() { this.state = 'play'; this.snd.start(); this.ui(); this.lock(); }
  // ---------- input ----------
  turn(dx, dy, k) { const p = this.player; if (!p?.alive) return; const s = k * this.sens * (1 - this.ads * .4) * (touch && this.onFoe ? .55 : 1); p.yaw -= dx * s; p.pitch = clamp(p.pitch - dy * s, -1.5, 1.5); this.sway.x += dx * .0006; this.sway.y += dy * .0006; }
  input() {
    const map = { KeyW: 'f', ArrowUp: 'f', KeyS: 'b', ArrowDown: 'b', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r', ShiftLeft: 'run', Space: 'jump', KeyC: 'crouch', ControlLeft: 'crouch' };
    addEventListener('keydown', e => { if (this.state !== 'play') return; const k = map[e.code]; if (k) { this.keys[k] = true; e.preventDefault(); } if (e.repeat) return; if (e.code === 'KeyR') this.reload(this.player); if (e.code === 'KeyQ') this.swap(); if (e.code === 'Digit1') this.swap('rifle'); if (e.code === 'Digit2') this.swap('pistol'); if (e.code === 'Tab') { e.preventDefault(); this.board($('tabBoard')); $('tab').hidden = false; } if (e.code === 'KeyP' || (e.code === 'Escape' && !document.pointerLockElement)) this.pause(); });
    addEventListener('keyup', e => { const k = map[e.code]; if (k) this.keys[k] = false; if (e.code === 'Tab') $('tab').hidden = true; }); addEventListener('blur', () => this.pause()); document.addEventListener('visibilitychange', () => document.hidden && this.pause());
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.locked) this.pause(); this.locked = !!document.pointerLockElement; }); const cv = $('view');
    if (!touch) { cv.addEventListener('mousedown', e => { if (this.state !== 'play') return; if (!document.pointerLockElement) this.lock(); if (e.button === 0) { this.trigger = this.pressed = true; } if (e.button === 2) this.aim = true; }); addEventListener('mouseup', e => { if (e.button === 0) this.trigger = false; if (e.button === 2) this.aim = false; }); addEventListener('mousemove', e => { if (this.state === 'play' && (document.pointerLockElement || e.buttons)) this.turn(clamp(e.movementX, -250, 250), clamp(e.movementY, -250, 250), .0021); }); cv.addEventListener('wheel', () => this.state === 'play' && this.swap(), { passive: true }); }
    addEventListener('contextmenu', e => e.preventDefault());
    const pts = {}; const base = $('stick'), nub = $('nub'); const end = e => { const p = pts[e.pointerId]; if (!p) return; delete pts[e.pointerId]; if (p.k === 'move') { this.stick.x = this.stick.y = 0; nub.style.transform = ''; base.classList.remove('on'); } if (p.k === 'fire') this.trigger = false; };
    const down = (e, k) => { if (this.state !== 'play') return; e.preventDefault(); pts[e.pointerId] = { k, x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }; };
    if (touch) { cv.addEventListener('pointerdown', e => { const mv = e.clientX < innerWidth * .42; down(e, mv ? 'move' : 'look'); if (mv && this.state === 'play') { base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.classList.add('on'); } }); $('bFire').addEventListener('pointerdown', e => { down(e, 'fire'); this.trigger = this.pressed = true; });
      const tap = (id, f) => $(id).addEventListener('pointerdown', e => { e.preventDefault(); if (this.state === 'play') f(); }); tap('bAim', () => { this.aim = !this.aim; }); tap('bJump', () => { this.keys.jump = true; setTimeout(() => this.keys.jump = false, 120); }); tap('bCrouch', () => { this.keys.crouch = !this.keys.crouch; $('bCrouch').classList.toggle('on', this.keys.crouch); }); tap('bReload', () => this.reload(this.player)); tap('bSwap', () => this.swap());
      addEventListener('pointermove', e => { const p = pts[e.pointerId]; if (!p) return; if (p.k === 'move') { let dx = (e.clientX - p.sx) / 52, dy = (e.clientY - p.sy) / 52; const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; } this.stick.x = dx; this.stick.y = dy; nub.style.transform = `translate(${dx * 38}px,${dy * 38}px)`; } else { this.turn(e.clientX - p.x, e.clientY - p.y, .0058); p.x = e.clientX; p.y = e.clientY; } }); addEventListener('pointerup', end); addEventListener('pointercancel', end); }
    const pick = (g, cb) => document.querySelectorAll(`[name=${g}]`).forEach(i => i.addEventListener('change', () => cb(i.value))); const val = g => document.querySelector(`[name=${g}]:checked`).value; pick('mode', () => { });
    const go = () => { if (touch) { document.documentElement.requestFullscreen?.().then(() => screen.orientation?.lock?.('landscape')).catch(() => { }); } this.start(val('mode'), val('level')); }; $('play').onclick = go; $('again').onclick = go; $('resume').onclick = () => this.resume(); for (const b of document.querySelectorAll('.toMenu')) b.onclick = () => { this.state = 'menu'; this.ui(); }; $('bPause').onclick = () => this.pause(); $('sens').oninput = e => this.sens = +e.target.value; $('mute').onchange = e => this.snd.mute(e.target.checked);
  }
  resize() { const w = innerWidth, h = innerHeight; this.r.setSize(w, h, false); this.cam.aspect = this.gunCam.aspect = w / h; this.cam.updateProjectionMatrix(); this.gunCam.updateProjectionMatrix(); }
  // ---------- frame ----------
  playerUpdate(dt) {
    const p = this.player, k = this.keys, g = GUNS[p.gun]; const f = (k.f ? 1 : 0) - (k.b ? 1 : 0) - this.stick.y, s = (k.r ? 1 : 0) - (k.l ? 1 : 0) + this.stick.x; let l = Math.hypot(f, s); const run = (k.run || (touch && this.stick.y < -.93)) && f > .5 && !this.aim && !this.trigger && !k.crouch && p.reload <= 0; this.running = run && l > .1; const sp = (k.crouch ? 2.3 : run ? 6.5 : 4.5) * (1 - this.ads * .35), n = l > 1 ? l : 1, sn = Math.sin(p.yaw), cs = Math.cos(p.yaw), wx = (-sn * f + cs * s) / n * sp, wz = (-cs * f - sn * s) / n * sp, a = 1 - Math.exp(-(p.grounded ? 13 : 2.5) * dt);
    p.vel.x += (wx - p.vel.x) * a; p.vel.z += (wz - p.vel.z) * a; if (k.jump && p.grounded) { p.vel.y = 5.4; p.grounded = false; } const up = !k.crouch && p.crouch > .5 && this.world.blocked(p.pos.x, p.pos.y, p.pos.z, .34, 1.8); p.crouch += ((k.crouch || up ? 1 : 0) - p.crouch) * Math.min(1, dt * 11); const air = !p.grounded; this.world.move(p, dt); if (air && p.grounded) { this.snd.step(1.6); this.recoil.y = -.5; }
    this.ads += ((this.aim && p.reload <= 0 && !this.running ? 1 : 0) - this.ads) * (1 - Math.exp(-15 * dt)); this.bloom = Math.max(0, (this.bloom || 0) - dt * 2.2); const mv = Math.hypot(p.vel.x, p.vel.z); this.spread = (g.spread * (1 + this.bloom * 1.5 + mv * .22 + (p.grounded ? 0 : 3)) * (1 - p.crouch * .3)) * (1 - this.ads * .9);
    if (p.ammo <= 0 && p.reload <= 0) this.reload(p); if ((g.auto ? this.trigger : this.pressed) && p.cool <= 0 && p.reload <= 0 && p.ammo > 0) this.fire(p, this.spread); this.pressed = false;
    if (p.hurtAge > 5 && p.hp < 100) p.hp = Math.min(100, p.hp + 22 * dt); this.bob += mv * dt * (p.grounded ? 1 : 0);
    if (touch) { // light aim assist for thumbs
      this.onFoe = false; const e = p.eye(); for (const o of this.actors) { if (!o.alive || !this.hostile(p, o)) continue; const c = o.chest().sub(e), d = c.length(), dy = Math.atan2(Math.sin(Math.atan2(-c.x, -c.z) - p.yaw), Math.cos(Math.atan2(-c.x, -c.z) - p.yaw)), dp = Math.asin(c.y / d) - p.pitch; if (d < 40 && Math.abs(dy) < .09 && Math.abs(dp) < .13 && this.world.sees(e, o.chest())) { this.onFoe = true; const t = Math.min(1, dt * (this.trigger ? 5 : 2)); p.yaw += dy * t; p.pitch += dp * t * .6; break; } } }
  }
  common(a, dt) {
    a.cool -= dt; a.hurtAge += dt; a.firedAge += dt; a.shield -= dt; if (a.reload > 0 && (a.reload -= dt) <= 0) a.ammo = GUNS[a.gun].mag; if (a.brain && a.alive && a.ammo <= 0) this.reload(a);
    if (!a.alive) { if ((a.respawn -= dt) <= 0) this.spawn(a); return; } const v = Math.hypot(a.vel.x, a.vel.z); if (a.grounded && v > 1.6) { a.stepD += v * dt; if (a.stepD > 2.1) { a.stepD = 0; if (a === this.player) this.snd.step(this.running ? 1.3 : .8 - a.crouch * .5); else { const h = this.hear(a.pos); if (h.d < 16) this.snd.step(1.5 / (1 + h.d * .3), h.pan); } } }
  }
  step(dt) {
    this.time += dt; if ((this.clock -= dt) <= 0) { this.clock = 0; return this.finish(); }
    for (const a of this.actors) { this.common(a, dt); if (this.state !== 'play') return; if (!a.alive) continue; if (a === this.player) this.playerUpdate(dt); else a.brain.update(dt); if (this.state !== 'play') return; }
  }
  fx(dt) {
    for (const f of this.puffs) if (f.life > 0) { f.life -= dt; const k = f.life / f.max; f.o.position.addScaledVector(f.v, dt); f.o.scale.setScalar(f.s * (2.4 - k * 1.4)); f.o.material.opacity = Math.max(0, k) * .8; if (f.life <= 0) { f.o.visible = false; f.v.set(0, 0, 0); } }
    for (const f of this.flashes) if (f.life > 0 && (f.life -= dt) <= 0) f.o.visible = false;
    for (const f of this.tracers) if (f.life > 0) { f.life -= dt; f.t += dt * 190; const l = Math.min(5, f.len * .5), c = Math.min(f.t, f.len - l / 2); f.o.position.copy(f.from).addScaledVector(f.dir, Math.max(l / 2, c)); f.o.scale.z = l; if (f.life <= 0) f.o.visible = false; }
    this.flash.intensity *= Math.exp(-40 * dt); if ((this.vmFlashT -= dt) <= 0) this.vmFlash.visible = false; const c = this.cam.position; this.dust.position.set(c.x + Math.sin(this.time * .12) * 2, Math.sin(this.time * .2) * .4, c.z + Math.cos(this.time * .1) * 2); this.dome.position.copy(c);
  }
  camera(dt) {
    const c = this.cam, p = this.player; let fov = 74; for (const v of Object.values(this.vm)) v.visible = false;
    if (this.state === 'menu' || !p) { const t = performance.now() * .00005; c.position.set(Math.sin(t) * 6 + 1.5, 2.6, 22 + Math.cos(t * 1.3) * 3); c.lookAt(-Math.sin(t) * 3, 2.3, 0); c.fov = 62; c.updateProjectionMatrix(); return; }
    if (!p.alive) { const o = V(p.pos.x, p.pos.y + 1.3, p.pos.z), d = V(Math.sin(p.yaw) * 2.6, 1, Math.cos(p.yaw) * 2.6), L = d.length(); d.divideScalar(L); const e = o.clone().addScaledVector(d, Math.max(0, Math.min(L, this.world.ray(o, d, L + .4).t - .4))); c.position.lerp(e, 1 - Math.exp(-4 * dt)); const k = this.killer; if (k) { const y = Math.atan2(c.position.x - k.pos.x, c.position.z - k.pos.z); c.rotation.y += Math.atan2(Math.sin(y - c.rotation.y), Math.cos(y - c.rotation.y)) * (1 - Math.exp(-4 * dt)); } c.rotation.x *= Math.exp(-3 * dt); c.rotation.z = 0; }
    else {
      const g = GUNS[p.gun], v = this.vm[p.gun], A = this.ads, m = Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 5) * (p.grounded ? 1 : .2), b = this.bob * 1.55; this.shake *= Math.exp(-7 * dt); this.recoil.multiplyScalar(Math.exp(-13 * dt)); this.sway.multiplyScalar(Math.exp(-11 * dt)); this.sway.clampScalar(-.05, .05); this.draw = Math.max(0, (this.draw || 0) - dt * 3.2);
      p.eye(c.position); c.position.y += Math.abs(Math.sin(b)) * .045 * m * (1 - A * .7); c.rotation.set(p.pitch + R(-1, 1) * this.shake * .012, p.yaw + R(-1, 1) * this.shake * .012, Math.sin(b) * .004 * m); fov = 74 + (g.fov - 74) * A + (this.running ? 5 : 0);
      const rt = p.reload > 0 ? Math.sin(clamp(1 - p.reload / g.reload, 0, 1) * Math.PI) ** .6 : 0; this.runK = (this.runK || 0) + ((this.running ? 1 : 0) - (this.runK || 0)) * Math.min(1, dt * 9); const r = this.runK, narrow = clamp(c.aspect / 1.6, .55, 1), H = p.gun === 'rifle' ? [.15 * narrow, -.185, -.4] : [.12 * narrow, -.15, -.42], Z = p.gun === 'rifle' ? -.27 : -.4, L = (a, z) => a + (z - a) * A, kick = this.recoil.z * (p.gun === 'pistol' ? 1.3 : 1);
      v.position.set(L(H[0], 0) + this.sway.x * (1 - A * .8) + Math.sin(b) * .011 * m * (1 - A * .85) - r * .05, L(H[1], -v.userData.sight) - this.sway.y * (1 - A * .8) - Math.abs(Math.cos(b)) * .011 * m * (1 - A * .9) + Math.sin(this.time * 1.6) * .0015 * (1 - A) - rt * .1 - this.draw * .3 + this.recoil.y * .03 - r * .05, L(H[2], Z) + kick * L(.03, .012)); v.rotation.set(kick * L(.035, .004) + rt * .35 - r * .22 - this.draw * .5, L(.03, 0) + this.sway.x * 1.4 * (1 - A) + r * .55 + this.recoil.x * .01, rt * -.45 + this.sway.x * (1 - A) + r * .1); v.visible = true; if (v.userData.dot) v.userData.dot.visible = A > .6; if (v.userData.mag) { const q = p.reload > 0 ? 1 - p.reload / g.reload : 0; v.userData.mag.position.y = q > .12 && q < .72 ? -.35 * Math.sin((q - .12) / .6 * Math.PI) : 0; }
      if (this.vmFlash.visible) { v.updateMatrix(); this.vmFlash.position.copy(v.userData.muzzle).applyMatrix4(v.matrix); this.vmFlash.scale.setScalar(R(.13, .2) * (1 - A * .35)); }
      this.gunSun.position.copy(this.sunDir).applyQuaternion(c.quaternion.clone().invert());
    } if (Math.abs(c.fov - fov) > .05) { c.fov += (fov - c.fov) * (1 - Math.exp(-14 * dt)); c.updateProjectionMatrix(); }
  }
  miniBase() { const c = document.createElement('canvas'), k = 6; c.width = c.height = HALF * 2 * k; const g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = 'rgba(214,186,140,.5)'; g.fillRect(0, 0, c.width, c.height); for (const b of this.world.solids) { if (b[1] > 1) continue; g.fillStyle = b[4] > 2 ? 'rgba(38,30,22,.92)' : 'rgba(80,62,42,.75)'; g.fillRect((b[0] + HALF) * k, (b[2] + HALF) * k, (b[3] - b[0]) * k, (b[5] - b[2]) * k); } return c; }
  hud(force) {
    const p = this.player, g = GUNS[p.gun], set = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; }; set('ammo', String(p.ammo)); set('magSize', String(g.mag)); set('gunName', p.reload > 0 ? 'Reloading' : g.name); $('ammoBox').classList.toggle('low', p.ammo <= g.mag * .25); set('hpNum', String(Math.ceil(p.hp))); $('hpBar').style.transform = `scaleX(${p.hp / 100})`; $('hp').classList.toggle('low', p.hp < 35);
    const t = Math.ceil(this.clock); set('clock', `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`); if (this.mode === 'team') { set('sA', String(this.score.blue)); set('sB', String(this.score.red)); } else { set('sA', String(p.kills)); set('sB', String(Math.max(...this.actors.filter(a => a !== p).map(a => a.kills)))); } if (!p.alive) set('respawn', `Back in ${Math.max(1, Math.ceil(p.respawn))}`);
    const gap = 5 + Math.tan(this.spread || .02) / Math.tan(this.cam.fov * Math.PI / 360) * innerHeight / 2, x = $('cross'); x.style.setProperty('--g', gap.toFixed(1) + 'px'); x.style.opacity = p.alive && !this.running ? clamp(1 - this.ads * 1.6, 0, 1) : 0; this.hurtFlash = Math.max(0, (this.hurtFlash || 0) - .035); $('hurt').style.opacity = Math.max(this.hurtFlash * .7, p.alive ? clamp((45 - p.hp) / 60, 0, .7) : .4); const dir = $('hurtDir'); if (p.hurtBy && p.hurtAge < 1.4 && p.alive) { const b = p.hurtBy.pos, a = Math.atan2(p.pos.x - b.x, p.pos.z - b.z) - p.yaw; dir.style.opacity = 1 - p.hurtAge / 1.4; dir.style.transform = `rotate(${-a}rad)`; } else dir.style.opacity = 0;
    if (this.frame % 2 && !force) return; const c = $('mini'), m = c.getContext('2d'), S = c.width, z = S / 46; m.clearRect(0, 0, S, S); m.save(); m.beginPath(); m.arc(S / 2, S / 2, S / 2 - 2, 0, 7); m.clip(); m.fillStyle = 'rgba(20,16,12,.7)'; m.fillRect(0, 0, S, S); m.translate(S / 2, S / 2); m.rotate(p.yaw); m.scale(z, z); m.translate(-p.pos.x, -p.pos.z); m.drawImage(this.raster, -HALF, -HALF, HALF * 2, HALF * 2); for (const a of this.actors) { if (a === p || !a.alive) continue; const foe = this.hostile(p, a); if (foe && a.firedAge > 1.6) continue; m.fillStyle = foe ? '#ff5a3c' : '#6cc4ff'; m.beginPath(); m.arc(a.pos.x, a.pos.z, 1, 0, 7); m.fill(); } m.restore(); m.fillStyle = '#fff'; m.beginPath(); m.moveTo(S / 2, S / 2 - 9); m.lineTo(S / 2 + 6, S / 2 + 7); m.lineTo(S / 2, S / 2 + 3); m.lineTo(S / 2 - 6, S / 2 + 7); m.fill();
  }
  loop() {
    const now = performance.now(), raw = (now - this.last) / 1000; this.last = now; const dt = Math.min(raw, .1); this.frame++;
    if (this.state === 'play') { const n = Math.ceil(dt / .034); for (let i = 0; i < n && this.state === 'play'; i++) this.step(dt / n); }
    if (this.state !== 'pause') { for (const a of this.actors) a.body?.update(a, dt); this.fx(dt); this.camera(dt); } if (this.state === 'play') this.hud();
    // drop resolution rather than frame rate on slower devices
    this.avg = (this.avg || .016) * .95 + raw * .05; if (this.frame % 60 === 0 && this.frame > 120 && !document.hidden) { const q = this.avg > .024 ? Math.max(.7, this.pr * .85) : this.avg < .0175 ? Math.min(this.maxPR, this.pr * 1.08) : this.pr; if (Math.abs(q - this.pr) > .02) { this.pr = q; this.r.setPixelRatio(q); this.resize(); } }
    const r = this.r; if (!touch || this.frame % 2) r.shadowMap.needsUpdate = true; r.clear(); r.render(this.scene, this.cam); if (this.state !== 'menu' && this.player?.alive) { r.clearDepth(); r.render(this.gunScene, this.gunCam); }
  }
}
try { const g = new Game(); document.body.dataset.state = 'menu'; if (new URLSearchParams(location.search).has('debug')) window.__g = g; } catch (e) { console.error(e); document.body.dataset.state = 'fail'; }
