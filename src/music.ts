// Vamshavali's own background music, made on the spot with Web Audio, so it is free
// to use and share anywhere. A warm, festive family tune in Mohanam (a happy,
// auspicious five-note raga): soft strings, a bamboo-flute melody, harp-like
// plucks, gentle tabla, and a bell chime that greets the logo at the start.

const midiHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function playVamshavaliMusic(ctx: BaseAudioContext, dest: AudioNode, seconds: number, introSec = 0) {
  const T0 = ctx.currentTime;
  const end = T0 + seconds;

  // ---- mix bus: compressor, reverb, master fade ----
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, T0);
  master.gain.exponentialRampToValueAtTime(0.9, T0 + 0.8);
  master.gain.setValueAtTime(0.9, Math.max(T0 + 0.9, end - 2.2));
  master.gain.exponentialRampToValueAtTime(0.0001, end);
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.ratio.value = 3;
  comp.attack.value = 0.01;
  comp.release.value = 0.25;
  master.connect(comp).connect(dest);

  const dry = ctx.createGain();
  dry.gain.value = 0.85;
  dry.connect(master);
  const verb = ctx.createConvolver();
  const len = Math.floor(ctx.sampleRate * 2.4);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3);
  }
  verb.buffer = ir;
  const wet = ctx.createGain();
  wet.gain.value = 0.32;
  verb.connect(wet).connect(master);
  const bus = ctx.createGain();
  bus.connect(dry);
  bus.connect(verb);

  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;

  const env = (g: GainNode, t: number, a: number, peak: number, hold: number, rel: number) => {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.setValueAtTime(peak, t + a + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + rel);
  };
  const ok = (t: number) => t < end - 0.05;

  // ---- instruments ----
  const pad = (t: number, dur: number, notes: number[], level = 0.03) => {
    if (!ok(t)) return;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1100;
    f.Q.value = 0.4;
    const g = ctx.createGain();
    env(g, t, Math.min(0.7, dur * 0.3), level, Math.max(0, dur - 0.9), 0.9);
    f.connect(g).connect(bus);
    for (const m of notes)
      for (const det of [-7, 7]) {
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = midiHz(m);
        o.detune.value = det;
        o.connect(f);
        o.start(t);
        o.stop(Math.min(end, t + dur + 1));
      }
  };
  const bass = (t: number, dur: number, m: number) => {
    if (!ok(t)) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = midiHz(m);
    const g = ctx.createGain();
    env(g, t, 0.02, 0.22, dur * 0.5, dur * 0.5);
    o.connect(g).connect(dry);
    o.start(t);
    o.stop(Math.min(end, t + dur + 0.2));
  };
  const pluck = (t: number, m: number, level = 0.07) => {
    if (!ok(t)) return;
    const g = ctx.createGain();
    env(g, t, 0.004, level, 0, 1.1);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(5000, t);
    f.frequency.exponentialRampToValueAtTime(900, t + 0.6);
    f.connect(g).connect(bus);
    for (const [type, mult, lv] of [['triangle', 1, 1], ['sine', 2, 0.35]] as [OscillatorType, number, number][]) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = midiHz(m) * mult;
      const og = ctx.createGain();
      og.gain.value = lv;
      o.connect(og).connect(f);
      o.start(t);
      o.stop(Math.min(end, t + 1.3));
    }
  };
  const flute = (t: number, dur: number, m: number) => {
    if (!ok(t)) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = midiHz(m);
    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = midiHz(m) * 2;
    const o2g = ctx.createGain();
    o2g.gain.value = 0.08;
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.2;
    const vg = ctx.createGain();
    vg.gain.setValueAtTime(0, t);
    vg.gain.linearRampToValueAtTime(dur > 0.6 ? 6 : 0, t + Math.min(0.35, dur));
    vib.connect(vg);
    vg.connect(o.detune);
    vg.connect(o2.detune);
    const g = ctx.createGain();
    env(g, t, 0.06, 0.15, Math.max(0, dur - 0.12), 0.18);
    o.connect(g);
    o2.connect(o2g).connect(g);
    g.connect(bus);
    // a breath of air at the start of each note
    const n = ctx.createBufferSource();
    n.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = midiHz(m) * 2;
    bp.Q.value = 3;
    const ng = ctx.createGain();
    env(ng, t, 0.02, 0.025, 0.02, 0.12);
    n.connect(bp).connect(ng).connect(bus);
    for (const x of [o, o2, vib]) {
      x.start(t);
      x.stop(Math.min(end, t + dur + 0.3));
    }
    n.start(t);
    n.stop(t + 0.2);
  };
  const bell = (t: number, m: number, level = 0.09) => {
    if (!ok(t)) return;
    for (const [mult, lv, dec] of [[1, 1, 2.6], [2.76, 0.45, 1.4], [5.4, 0.2, 0.8]]) {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = midiHz(m) * mult;
      const g = ctx.createGain();
      env(g, t, 0.003, level * lv, 0, dec);
      o.connect(g).connect(bus);
      o.start(t);
      o.stop(Math.min(end, t + dec + 0.1));
    }
  };
  const dha = (t: number, level = 0.3) => {
    if (!ok(t)) return;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(62, t + 0.18);
    const g = ctx.createGain();
    env(g, t, 0.003, level, 0, 0.35);
    o.connect(g).connect(dry);
    o.start(t);
    o.stop(t + 0.4);
    na(t, level * 0.25);
  };
  const na = (t: number, level = 0.08) => {
    if (!ok(t)) return;
    const n = ctx.createBufferSource();
    n.buffer = noise;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 6;
    const g = ctx.createGain();
    env(g, t, 0.002, level, 0, 0.09);
    n.connect(bp).connect(g).connect(bus);
    n.start(t, Math.random() * 0.5);
    n.stop(t + 0.12);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.value = 520;
    const og = ctx.createGain();
    env(og, t, 0.002, level * 0.6, 0, 0.12);
    o.connect(og).connect(bus);
    o.start(t);
    o.stop(t + 0.15);
  };

  // D major / Mohanam: D E F# A B
  const D = 62;
  // ---- the logo greeting: strings swell, harp rises as the tree grows, bells for the name ----
  if (introSec > 0) {
    pad(T0, introSec + 0.6, [D - 12, D, D + 4, D + 9], 0.028);
    bass(T0 + 0.1, introSec, D - 24);
    [0, 4, 7, 12, 14, 16, 19, 21, 24].forEach((iv, i) => pluck(T0 + 0.5 + i * 0.2, D + iv, 0.06));
    bell(T0 + introSec * 0.48, D + 24, 0.08);
    bell(T0 + introSec * 0.48 + 0.18, D + 19, 0.06);
    bell(T0 + introSec * 0.7, D + 28, 0.05);
    for (let i = 0; i < 6; i++) pluck(T0 + introSec * 0.7 + i * 0.07, D + 24 + [0, 2, 4, 7, 9, 12][i], 0.025);
  }

  // ---- the family tune ----
  const bpm = 84;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const start = T0 + introSec;
  const chords: [number, number[]][] = [
    [D - 24, [D - 12, D - 8, D - 5]], // D
    [D - 27, [D - 15, D - 10, D - 6]], // Bm
    [D - 31, [D - 17, D - 13, D - 10]], // G
    [D - 29, [D - 15, D - 11, D - 8]], // A
  ];
  // melody: [beats, midi or 0 for rest], two 4-bar phrases
  const tune: [number, number][] = [
    [1, 78], [0.5, 76], [0.5, 74], [1, 76], [1, 69],
    [1.5, 71], [0.5, 74], [1, 78], [1, 76],
    [1, 74], [1, 71], [0.5, 74], [0.5, 76], [1, 78],
    [3, 76], [1, 0],
    [0.5, 78], [0.5, 81], [1, 78], [1, 76], [1, 74],
    [1, 78], [0.5, 76], [0.5, 74], [2, 71],
    [1, 74], [1, 76], [1, 78], [1, 81],
    [1.5, 78], [0.5, 76], [2, 74],
  ];
  const tuneBeats = tune.reduce((s, [b]) => s + b, 0);
  const bars = Math.ceil((end - start) / bar);
  for (let b = 0; b < bars; b++) {
    const t = start + b * bar;
    const [root, triad] = chords[b % 4];
    pad(t, bar + 0.1, triad.map((m) => m + 12), 0.022);
    bass(t, beat * 1.6, root + 12);
    bass(t + beat * 2, beat * 1.6, root + 19);
    // harp arpeggio in eighths
    const arp = [triad[0] + 24, triad[1] + 24, triad[2] + 24, triad[1] + 36, triad[2] + 24, triad[1] + 24, triad[0] + 36, triad[2] + 24];
    arp.forEach((m, i) => pluck(t + (i * beat) / 2, m, b === 0 ? 0.035 : 0.045));
    // gentle tabla from the second bar
    if (b >= 1) {
      dha(t);
      na(t + beat);
      dha(t + beat * 1.5, 0.18);
      na(t + beat * 2);
      dha(t + beat * 2.5, 0.22);
      na(t + beat * 3);
      na(t + beat * 3.5, 0.05);
    }
  }
  // flute melody from the second bar, repeating
  let t = start + bar;
  let i = 0;
  while (t < end - 2.5) {
    const [beats, m] = tune[i % tune.length];
    if (m) flute(t, beats * beat * 0.95, m);
    t += beats * beat;
    i++;
    if (i % tune.length === 0) t += 0; // phrases follow straight on
  }
  void tuneBeats;
  // a last chime as the video ends
  bell(end - 2.0, D + 24, 0.07);
  bell(end - 1.8, D + 16, 0.05);
}
