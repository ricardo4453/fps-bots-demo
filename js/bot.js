import * as THREE from 'three';
export const LEVELS = { easy: { react: .75, err: .075, turn: 5, dmg: .32, burst: 3 }, normal: { react: .45, err: .046, turn: 8, dmg: .45, burst: 5 }, hard: { react: .24, err: .026, turn: 13, dmg: .65, burst: 7 } };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), R = (a, b) => a + Math.random() * (b - a);
// See -> react -> burst fire and strafe; lose sight -> hunt last known position; otherwise patrol toward the action.
export class Brain {
  constructor(a, game) { this.a = a; this.g = game; this.reset(); }
  reset() { this.target = null; this.last = null; this.lastAge = 99; this.path = []; this.think = Math.random() * .2; this.react = 0; this.shots = 0; this.pause = 0; this.strafe = 1; this.strafeT = 0; this.stuck = 0; this.ex = this.ey = 0; this.errT = 0; this.idle = 0; this.wantCrouch = false; this.look = this.a.yaw; }
  heard(pos) { if (!this.target && this.lastAge > 2.5) { this.last = pos.clone(); this.lastAge = 0; this.path = []; } }
  sense(L) {
    const a = this.a, eye = a.eye(), hold = this.target; let best = null, bd = 1e9;
    for (const e of this.g.actors) { if (!e.alive || !this.g.hostile(a, e) || e.shield > 0) continue; const d = a.pos.distanceTo(e.pos); if (d > 60) continue; const ang = Math.abs(wrap(Math.atan2(a.pos.x - e.pos.x, a.pos.z - e.pos.z) - a.yaw)); if (ang > 1.05 && d > 4 && e !== hold && !(a.hurtBy === e && a.hurtAge < 1.5)) continue; const s = d * (e === hold ? .6 : 1); if (s < bd && this.g.world.sees(eye, e.chest())) { bd = s; best = e; } }
    if (best !== this.target) { if (best) { this.react = L.react * R(.7, 1.4) * (this.lastAge < 3 ? .6 : 1); this.shots = 0; this.wantCrouch = Math.random() < .3; } this.target = best; }
    if (!best && a.hurtBy?.alive && a.hurtAge < .4) this.heard(a.hurtBy.pos);
  }
  go(to) { this.path = this.g.world.path(this.a.pos, to); }
  update(dt) {
    const a = this.a, L = this.g.level, w = this.g.world; this.lastAge += dt; if ((this.think -= dt) <= 0) { this.think = .14; this.sense(L); }
    let mx = 0, mz = 0, speed = 3.9; const t = this.target?.alive ? this.target : null; if (!t) this.target = null;
    if (t) {
      const aim = t.chest(), eye = a.eye(), dx = aim.x - eye.x, dz = aim.z - eye.z, d = Math.hypot(dx, dz); this.last = t.pos.clone(); this.lastAge = 0; this.path = []; this.react -= dt;
      if ((this.errT -= dt) <= 0) { this.errT = R(.2, .5); const k = L.err * (1 + Math.hypot(t.vel.x, t.vel.z) * .09); this.ex = R(-k, k); this.ey = R(-k, k) * .7; }
      const y = Math.atan2(-dx, -dz) + this.ex, p = Math.atan2(aim.y - eye.y, d) + this.ey, k = 1 - Math.exp(-L.turn * dt); a.yaw += wrap(y - a.yaw) * k; a.pitch += (p - a.pitch) * k;
      if ((this.pause -= dt) <= 0 && this.react < 0 && Math.abs(wrap(y - a.yaw)) < .1 && a.ammo > 0 && a.reload <= 0 && a.cool <= 0) { this.g.fire(a, L.err * .35); if (++this.shots >= L.burst) { this.shots = 0; this.pause = R(.35, .9); } }
      if ((this.strafeT -= dt) <= 0) { this.strafeT = R(.5, 1.4); this.strafe = [-1, 1, 0][Math.floor(Math.random() * 3)]; }
      const fx = dx / d, fz = dz / d, f = a.hp < 35 || a.reload > 0 ? -.8 : d > 20 ? .8 : d < 6 ? -.6 : 0; mx = -fz * this.strafe + fx * f; mz = fx * this.strafe + fz * f; speed = this.wantCrouch ? 1.6 : 2.7; const l = Math.hypot(mx, mz);
      if (l > 0) { mx /= l; mz /= l; if (!w.canStand(a.pos.x + mx * .8, a.pos.z + mz * .8)) { mx = mz = 0; this.strafe *= -1; } }
    } else {
      this.wantCrouch = false; if (a.ammo < 12 && a.reload <= 0) this.g.reload(a);
      if (!this.path.length && (this.idle -= dt) <= 0) {
        if (this.last && this.lastAge < 7) { this.go(this.last); this.last = null; }
        else { const foes = this.g.actors.filter(e => e.alive && this.g.hostile(a, e)); const f = foes[Math.floor(Math.random() * foes.length)]; let to = w.randomOpen(); if (f && Math.random() < .65) to = f.pos.clone().add(new THREE.Vector3(R(-9, 9), 0, R(-9, 9))); this.go(to); if (Math.random() < .25) this.idle = R(.3, 1.2); }
      }
      const n = this.path[0]; if (n) { const dx = n.x - a.pos.x, dz = n.z - a.pos.z, d = Math.hypot(dx, dz); if (d < .4) this.path.shift(); else { mx = dx / d; mz = dz / d; this.look = Math.atan2(-dx, -dz); } speed = 4.3; }
      a.yaw += wrap(this.look + Math.sin(this.g.time * 1.1 + a.id) * .3 - a.yaw) * (1 - Math.exp(-6 * dt)); a.pitch *= 1 - Math.min(1, 5 * dt);
    }
    for (const o of this.g.actors) if (o !== a && o.alive) { const dx = a.pos.x - o.pos.x, dz = a.pos.z - o.pos.z, d = Math.hypot(dx, dz); if (d < .9 && d > .01) { mx += dx / d * (.9 - d) * 1.6; mz += dz / d * (.9 - d) * 1.6; } }
    a.crouch += ((this.wantCrouch ? 1 : 0) - a.crouch) * Math.min(1, dt * 8); const k = 1 - Math.exp(-10 * dt); a.vel.x += (mx * speed - a.vel.x) * k; a.vel.z += (mz * speed - a.vel.z) * k; const ox = a.pos.x, oz = a.pos.z; w.move(a, dt);
    if (this.path.length && Math.hypot(a.pos.x - ox, a.pos.z - oz) < speed * dt * .25) { if ((this.stuck += dt) > .7) { this.stuck = 0; this.path = []; this.go(w.randomOpen()); } } else this.stuck = 0;
  }
}
