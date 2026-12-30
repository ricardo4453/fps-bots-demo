// All sounds are synthesised with WebAudio.
export class Sound {
  start() {
    if (this.c) { this.c.resume(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C();
    this.out = c.createDynamicsCompressor(); this.vol = c.createGain(); this.vol.gain.value = .7; this.out.connect(this.vol).connect(c.destination);
    const b = this.buf = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const w = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); w.buffer = b; w.loop = true; f.type = 'lowpass'; f.frequency.value = 260; g.gain.value = .035; w.connect(f).connect(g).connect(this.out); w.start();
  }
  mute(m) { if (this.vol) this.vol.gain.value = m ? 0 : .7; }
  n(dur, freq, gain, { type = 'lowpass', to = freq, q = .7, pan = 0, at = 0 } = {}) {
    if (!this.c || gain < .002) return; const c = this.c, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), p = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); if (p.pan) p.pan.value = pan;
    s.buffer = this.buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); s.connect(f).connect(g).connect(p).connect(this.out); s.start(t, Math.random()); s.stop(t + dur);
  }
  tone(f0, f1, dur, gain, type = 'sine', at = 0) { if (!this.c || gain < .002) return; const c = this.c, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(.0008, t + dur); o.connect(g).connect(this.out); o.start(t); o.stop(t + dur); }
  shot(dist, pan, pistol) { const k = 1 / (1 + dist * .11), hi = 5200 / (1 + dist * .06); this.n(.09, hi, .85 * k, { to: 700, pan }); this.n(.42, 900, .32 * k, { to: 120, pan }); if (dist < 25) this.tone(pistol ? 190 : 150, 45, .12, .55 * k, 'triangle'); }
  click(at = 0, f = 2600) { this.n(.035, f, .22, { type: 'bandpass', q: 3, at }); }
  reload(d) { this.click(0); this.click(d * .35, 1500); this.click(d * .72, 1900); this.click(d * .9, 3200); }
  step(k, pan = 0) { this.n(.09, 480, .13 * k, { to: 160, pan }); }
  hit(head) { this.tone(head ? 1500 : 980, head ? 1300 : 820, .06, .16, 'square'); } kill() { this.tone(700, 1050, .1, .16, 'triangle'); this.tone(1050, 1400, .14, .14, 'triangle', .08); }
  hurt() { this.n(.16, 320, .5, { to: 90 }); } end(win) { (win ? [392, 494, 587, 784] : [392, 349, 311, 262]).forEach((f, i) => this.tone(f, f, .4, .16, 'triangle', i * .16)); }
}
