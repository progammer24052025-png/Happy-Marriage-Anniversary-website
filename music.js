// Original, copyright-free romantic music made live with the Web Audio API:
// warm pads + music-box arpeggios + a soft bell melody, with reverb.
// To use your own song instead, put an MP3 at assets/music.mp3 and set
// MUSIC_FILE in main.js to "assets/music.mp3".

const BPM = 66;
const BEAT = 60 / BPM;
const BAR = BEAT * 4;

// Chord progression (MIDI notes): Cmaj7 – Am7 – Fmaj7 – Gsus/G, twice
const CHORDS = [
  { root: 48, notes: [60, 64, 67, 71] }, // Cmaj7
  { root: 45, notes: [57, 60, 64, 67] }, // Am7
  { root: 41, notes: [57, 60, 65, 69] }, // Fmaj7
  { root: 43, notes: [55, 59, 62, 67] }, // G
  { root: 48, notes: [60, 64, 67, 72] }, // C
  { root: 45, notes: [57, 60, 64, 69] }, // Am
  { root: 41, notes: [57, 60, 65, 69] }, // F
  { root: 43, notes: [55, 59, 62, 65] }, // G7
];

// Original melody: [midi | null, beats] – each bar adds up to 4 beats
const MELODY = [
  [[76, 1.5], [74, 0.5], [72, 1], [67, 1]],
  [[69, 1.5], [72, 0.5], [76, 2]],
  [[77, 1], [76, 1], [74, 1], [72, 1]],
  [[74, 3], [null, 1]],
  [[76, 1.5], [79, 0.5], [79, 1], [76, 1]],
  [[81, 1.5], [79, 0.5], [76, 2]],
  [[77, 1], [76, 0.5], [74, 0.5], [72, 1], [69, 1]],
  [[71, 1], [74, 1], [72, 2]],
];

const ARP = [0, 1, 2, 3, 2, 1, 2, 3]; // eighth-note pattern over chord tones

const hz = (m) => 440 * Math.pow(2, (m - 69) / 12);

export class RomanticMusic {
  constructor() {
    this.ctx = null;
    this.loop = 0;
    this.nextLoopAt = 0;
    this.timer = null;
    this.muted = false;
  }

  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    const ctx = (this.ctx = new AC());

    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);

    // gentle compression to keep everything soft and even
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 3;
    comp.connect(this.master);

    this.dry = ctx.createGain();
    this.dry.gain.value = 0.75;
    this.dry.connect(comp);

    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(3.8, 2.6);
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    this.reverb.connect(wet);
    wet.connect(comp);

    this.bus = ctx.createGain();
    this.bus.connect(this.dry);
    this.bus.connect(this.reverb);

    this.master.gain.linearRampToValueAtTime(0.9, ctx.currentTime + 4);

    this.nextLoopAt = ctx.currentTime + 0.15;
    this.schedule();
    this.timer = setInterval(() => this.schedule(), 400);

    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else if (!this.muted) this.ctx.resume();
    });
  }

  toggle() {
    if (!this.ctx) return false;
    this.muted = !this.muted;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setValueAtTime(this.master.gain.value, t);
    this.master.gain.linearRampToValueAtTime(this.muted ? 0 : 0.9, t + 0.6);
    return this.muted;
  }

  impulse(seconds, decay) {
    const rate = this.ctx.sampleRate;
    const len = Math.floor(rate * seconds);
    const buf = this.ctx.createBuffer(2, len, rate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  schedule() {
    const ctx = this.ctx;
    // schedule a whole 8-bar loop ~3 s before it is due
    while (this.nextLoopAt < ctx.currentTime + 3) {
      this.scheduleLoop(this.nextLoopAt, this.loop);
      this.nextLoopAt += BAR * CHORDS.length;
      this.loop++;
    }
  }

  scheduleLoop(t0, loopIndex) {
    const withMelody = loopIndex % 2 === 1 || loopIndex > 2;
    // every 4th loop the melody drops an octave for variety
    const shift = loopIndex % 4 === 3 ? -12 : 0;
    CHORDS.forEach((ch, b) => {
      const tb = t0 + b * BAR;
      this.pad(ch.notes, tb, BAR * 1.05);
      this.bass(ch.root, tb, BAR * 0.95);
      for (let i = 0; i < 8; i++) {
        const note = ch.notes[ARP[i]] + 12;
        this.musicBox(note, tb + i * (BEAT / 2), i % 4 === 0 ? 0.05 : 0.035);
      }
      if (withMelody) {
        let tm = tb;
        for (const [n, beats] of MELODY[b]) {
          if (n !== null) this.bell(n + shift, tm, beats * BEAT);
          tm += beats * BEAT;
        }
      }
    });
  }

  pad(notes, t, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1100;
    f.Q.value = 0.4;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.045, t + 1.2);
    g.gain.setValueAtTime(0.045, t + dur - 0.8);
    g.gain.linearRampToValueAtTime(0, t + dur + 0.6);
    f.connect(g);
    g.connect(this.bus);
    for (const n of notes) {
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = hz(n);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(t + dur + 0.7);
      }
    }
  }

  bass(root, t, dur) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = 'sine';
    o.frequency.value = hz(root);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.12, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.04, t + dur * 0.8);
    g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g);
    g.connect(this.dry);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  musicBox(n, t, vol) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 1.6);
    g.connect(this.bus);
    [[1, 1], [4, 0.12]].forEach(([mult, amp]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = hz(n) * mult;
      og.gain.value = amp;
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + 1.7);
    });
  }

  bell(n, t, dur) {
    const ctx = this.ctx;
    const g = ctx.createGain();
    const len = Math.max(dur, 0.6) + 1.2;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.09, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.03, t + Math.min(dur, 1.2));
    g.gain.exponentialRampToValueAtTime(0.0008, t + len);
    g.connect(this.bus);
    [[1, 1, 'sine'], [2, 0.25, 'sine'], [3, 0.06, 'triangle']].forEach(([mult, amp, type]) => {
      const o = ctx.createOscillator();
      const og = ctx.createGain();
      o.type = type;
      o.frequency.value = hz(n) * mult;
      og.gain.value = amp;
      o.connect(og);
      og.connect(g);
      o.start(t);
      o.stop(t + len + 0.05);
    });
  }
}
