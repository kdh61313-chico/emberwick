// All sound is synthesised here: noise-based foley, a small room echo, and a score that is composed as you climb.
const mtof = m => 440 * 2 ** ((m - 69) / 12), R = Math.random;
// per zone: tempo, chords (midi notes) and a scale for the wandering melody
const SCORE = [
  { bpm: 84, ch: [[50, 57, 62, 66], [47, 54, 62, 66], [43, 55, 59, 66], [45, 52, 61, 64]], sc: [62, 64, 66, 69, 71, 74, 76] },
  { bpm: 92, ch: [[52, 59, 62, 67], [48, 55, 64, 67], [45, 57, 60, 64], [47, 54, 59, 64]], sc: [64, 67, 69, 71, 74, 76, 79] },
  { bpm: 72, ch: [[49, 56, 61, 68], [45, 57, 61, 68], [54, 57, 61, 66], [47, 54, 63, 68]], sc: [68, 69, 73, 75, 76, 80, 81] },
  { bpm: 98, ch: [[45, 52, 60, 67], [41, 53, 57, 64], [43, 55, 59, 62], [40, 52, 59, 67]], sc: [69, 71, 72, 76, 79, 81, 84] }];
export class Sound {
  constructor(ctx) {
    const c = this.c = ctx; this.mute = false; this.out = c.createGain(); this.out.gain.value = .8; const lim = c.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; this.out.connect(lim).connect(c.destination);
    this.nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate); const d = this.nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = R() * 2 - 1;
    const ir = c.createBuffer(2, c.sampleRate * 2.2, c.sampleRate); for (let k = 0; k < 2; k++) { const b = ir.getChannelData(k); for (let i = 0; i < b.length; i++) b[i] = (R() * 2 - 1) * (1 - i / b.length) ** 3.2; }
    this.echo = c.createConvolver(); this.echo.buffer = ir; const wet = c.createGain(); wet.gain.value = .3; this.echo.connect(wet).connect(this.out);
    this.fx = c.createGain(); this.fx.connect(this.out); const send = c.createGain(); send.gain.value = .25; this.fx.connect(send).connect(this.echo);
    this.mus = c.createGain(); this.mus.gain.value = .55; this.mus.connect(this.out); this.mus.connect(this.echo);
    this.amb = c.createGain(); this.amb.connect(this.out);
    const bed = (type, q) => { const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; s.loop = true; f.type = type; f.Q.value = q; g.gain.value = 0; s.connect(f).connect(g).connect(this.amb); s.start(); return { f: f.frequency, g: g.gain }; };
    this.wind = bed('bandpass', .7); this.rain = bed('highpass', .2); this.rain.f.value = 2600; this.water = bed('bandpass', .35); this.water.f.value = 1100; this.deep = bed('lowpass', 2); this.deep.f.value = 90; this.next = c.currentTime + .3; this.beat = 0; this.heart = 0;
  }
  volume(music, fx) { const t = this.c.currentTime; this.mus.gain.setTargetAtTime(.55 * music, t, .05); this.fx.gain.setTargetAtTime(fx, t, .05); this.amb.gain.setTargetAtTime(fx, t, .05); }
  tone(m, d, v, { type = 'sine', to = 0, at = 0, bus = this.fx, att = .006, cut = 0 } = {}) { const c = this.c, t = (this.when ?? c.currentTime) + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(m, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + d); let n = o; if (cut) { n = c.createBiquadFilter(); n.frequency.setValueAtTime(cut, t); n.frequency.exponentialRampToValueAtTime(Math.max(200, cut * .3), t + d); o.connect(n); } n.connect(g).connect(bus); o.start(t); o.stop(t + d + .03); }
  noise(d, v, f, { q = 1, to = 0, at = 0, type = 'bandpass', att = .002, bus = this.fx } = {}) { v *= 3.2; const c = this.c, t = (this.when ?? c.currentTime) + at, s = c.createBufferSource(), b = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f, t); if (to) b.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(bus); s.start(t, R() * 1.5); s.stop(t + d + .03); }
  chime(ns, gap, d, v) { ns.forEach((n, i) => { this.tone(mtof(n), d, v, { at: i * gap }); this.tone(mtof(n) * 2.76, d * .35, v * .3, { at: i * gap }); }); }
  note(n, inst, v = 1) { if (this.mute) return; const f = mtof([62, 64, 66, 69, 71][n] + (inst == 1 ? 12 : 0)); // four fireside instruments
    if (inst == 0) { this.tone(f, 1.3, .22 * v); this.tone(f * 5.4, .12, .05 * v); } else if (inst == 1) { this.tone(f, .7, .13 * v, { att: .07 }); this.noise(.5, .02 * v, f, { q: 6, att: .05 }); } else if (inst == 2) { this.tone(f, 1, .2 * v, { type: 'triangle', cut: 2600 }); this.tone(f / 2, .8, .1 * v, { type: 'triangle', cut: 1200 }); } else { this.tone(f * 2, 2, .11 * v); this.tone(f * 5.52, .8, .035 * v); } }
  play(k, zone = 0, v = 0) {
    if (this.mute) return; const j = .88 + R() * .24, snow = zone == 2;
    switch (k) {
      case 'hold': this.noise(.07, .5, 900 * j, { q: .8, to: 350 }); this.tone(150 * j, .07, .22, { to: 80 }); if (R() < .3) this.noise(.25, .08, 3200 * j, { q: 2, at: .06, to: 1500 }); break;
      case 'step': snow ? this.noise(.12, .22, 1700 * j, { q: .7, to: 700, att: .02 }) : this.noise(.07, .22, 520 * j, { q: .9, to: 240 }); break;
      case 'grab': this.noise(.1, .7, 700, { q: .7, to: 250 }); this.tone(120, .1, .35, { to: 60 }); break;
      case 'jump': this.noise(.2, .22, 500, { q: .8, to: 1700, att: .04 }); break;
      case 'up': this.noise(.22, .3, 420, { q: .8, to: 1100, att: .05 }); this.noise(.08, .3, 500, { at: .24, to: 220 }); break;
      case 'land': this.noise(.14, .6, 300, { q: .6, to: 120 }); this.tone(85, .16, .5, { to: 42 }); break;
      case 'hurt': this.noise(.25, .8, 260, { q: .6, to: 90 }); this.tone(95, .35, .7, { to: 34 }); this.tone(310 * j, .18, .12, { type: 'triangle', to: 170, at: .03 }); break;
      case 'rumble': this.noise(1.1, .8, 90 * j, { q: .6, to: 45, att: .15 }); this.tone(38, 1, .25); break;
      case 'rail': [0, .07].forEach(at => this.noise(.05, .3, 900 * j, { q: 3, to: 500, at })); break;
      case 'goat': for (let i = 0; i < 7; i++) this.tone((i % 2 ? 330 : 296) * j, .09, .13, { type: 'sawtooth', at: i * .07, cut: 1300 }); break;
      case 'crack': [0, .09, .26].forEach(at => this.noise(.06, .7, 1500 * j, { q: 1.4, to: 600, at })); break;
      case 'fall': for (let i = 0; i < 7; i++) this.noise(.2, .4, 200 + R() * 500, { q: .8, at: i * .07 * R() * 2, to: 120 }); break;
      case 'tick': [0, .22, .44].forEach(at => { this.noise(.08, .5, 380, { q: 4, at }); this.tone(190, .09, .2, { at, to: 140 }); }); break;
      case 'bell': [[1, 4, .3], [2.0, 3, .16], [2.76, 2.2, .14], [5.4, 1, .07]].forEach(([k, d, v]) => { this.tone(196 * k, d, v); this.tone(196.9 * k, d, v * .5, { at: .01 }); }); this.noise(.05, .3, 2400); break;
      case 'sip': for (let i = 0; i < 4; i++) this.tone(420 + i * 130, .12, .07, { to: 760 + i * 170, at: i * .1 }); this.noise(.5, .05, 1800, { to: 900 }); break;
      case 'flap': for (let i = 0; i < 5; i++) this.noise(.05, .12, 700 * j, { q: 1.5, at: i * .06, to: 400 }); break;
      case 'latch': this.noise(.3, .3, 1800, { q: 3, to: 500 }); this.tone(233, .5, .13, { type: 'triangle', to: 196 }); break;
      case 'shoo': this.noise(.25, .4, 600, { q: .8, to: 2400, att: .03 }); this.chime([74, 81], .06, .5, .1); break;
      case 'beat': this.noise(.06, .5, 900, { q: .8, to: 300 }); this.chime([[62, 64, 66, 69, 71, 74, 76, 78, 81][v]], .05, .45, .16); break;
      case 'slipb': this.noise(.18, .4, 320, { q: .6, to: 140 }); break;
      case 'get': this.chime([76, 83], .07, .5, .13); break;
      case 'spark': this.chime([74, 78, 81, 86], .07, .9, .12); break;
      case 'camp': this.noise(.9, .3, 400, { q: .5, to: 1500, att: .15 }); this.chime([62, 66, 69, 74], .11, 1.5, .14); break;
      case 'chest': this.noise(.3, .4, 260, { q: 3, to: 520, att: .1 }); this.chime([67, 71, 74, 79, 83], .09, 1.8, .13); break;
      case 'die': [62, 58, 55, 50].forEach((n, i) => this.tone(mtof(n), 1.2, .2, { type: 'triangle', at: i * .2, cut: 900 })); break;
      case 'win': [50, 57, 62, 66, 69, 74, 78, 81].forEach((n, i) => { this.tone(mtof(n), 4, .13, { at: i * .16, att: .03 }); this.tone(mtof(n + 12), 3, .05, { at: i * .16 + .08 }); }); break;
    } }
  // s: play, y (0..1), wind, air, ink (0..1 closeness), rain (0..1), zone, climb, tired (0..1)
  update(s) {
    const c = this.c, t = c.currentTime, on = s.play && !this.mute ? 1 : 0; this.wind.g.setTargetAtTime(on * (.03 + s.y * .08 + s.wind * .3 + s.air * .35), t, .15); this.wind.f.setTargetAtTime(300 + s.wind * 500 + s.air * 700 + Math.sin(t * .4) * 90, t, .2); this.rain.g.setTargetAtTime(on * s.rain * .09, t, .8); this.deep.g.setTargetAtTime(on * s.ink * .9, t, .4);
    if (!on) { this.next = t + .2; return; }
    if (s.tired > .35 && t > this.heart) { this.heart = t + .95 - s.tired * .4; this.tone(58, .13, .55 * s.tired, { to: 40 }); this.tone(52, .15, .4 * s.tired, { to: 36, at: .17 }); }
    while (this.next < t + .25) { this.when = this.next; this.bar(s); this.when = undefined; this.next += 30 / SCORE[s.zone].bpm; this.beat++; } }
  bar(s) { // one eighth note
    const Z = SCORE[s.zone], b = this.beat % 64, ch = Z.ch[(b >> 4) % 4], m = { bus: this.mus }, len = 60 / Z.bpm;
    if (b % 16 == 0) ch.forEach((n, i) => { this.tone(mtof(n), len * 9, .075, { ...m, type: 'triangle', att: 1.2, cut: 700 + s.y * 900 }); this.tone(mtof(n) * 1.004, len * 9, .04, { ...m, type: 'sawtooth', att: 1.6, cut: 420 }); });
    if (s.climb && [0, 3, 6, 10, 12].includes(b % 16)) this.tone(mtof(ch[0] - 12), .3, .22, { ...m, type: 'triangle', cut: 500 });
    if (s.climb && b % 4 == 2) this.noise(.05, .07, 5200, { q: .6, type: 'highpass', bus: this.mus });
    if ((b % 2 == 0 ? R() < .5 : R() < .16) && b % 32 < 26) { this.step = Math.max(0, Math.min(6, (this.step ?? 3) + Math.round(R() * 4 - 2))); const f = mtof(Z.sc[this.step]); this.tone(f, .9, .1, { ...m, type: 'triangle', cut: 2600 }); this.tone(f * 2, .4, .03, m); }
    if (s.ink > .4 && b % 8 == 0) this.tone(mtof(ch[0] - 12) * 1.06, len * 3, .12 * s.ink, { ...m, type: 'sawtooth', cut: 300, att: .2 }); }
}
