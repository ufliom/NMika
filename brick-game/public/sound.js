// Effets sonores synthétisés (aucun fichier audio à fournir).

let ctx = null;
let master = null;

export function unlockAudio() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume();
}

function tone(freq, { at = 0, dur = 0.15, type = "sine", vol = 0.5, slide = 0 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise({ at = 0, dur = 0.3, vol = 0.3, filter = 1200 } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = "bandpass";
  f.frequency.value = filter;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t);
}

export const sfx = {
  tick: () => tone(1200, { dur: 0.05, type: "square", vol: 0.15 }),
  beep: () => tone(880, { dur: 0.18, type: "square", vol: 0.25 }),
  go: () => { tone(660, { dur: 0.12, type: "square", vol: 0.3 }); tone(990, { at: 0.12, dur: 0.35, type: "square", vol: 0.3 }); },
  pop: (i = 0) => tone(500 + (i % 8) * 60, { dur: 0.09, type: "triangle", vol: 0.35, slide: 200 }),
  whoosh: () => noise({ dur: 0.5, vol: 0.25, filter: 800 }),
  stop: () => { tone(300, { dur: 0.6, type: "sawtooth", vol: 0.3, slide: -200 }); noise({ dur: 0.25, vol: 0.4, filter: 300 }); },
  drumroll: (secs = 1.6) => { for (let t = 0; t < secs; t += 0.05) noise({ at: t, dur: 0.05, vol: 0.12 + t * 0.08, filter: 250 }); },
  fanfare: () => {
    const notes = [523, 659, 784, 1047, 784, 1047];
    const at = [0, 0.13, 0.26, 0.42, 0.62, 0.75];
    notes.forEach((n, i) => tone(n, { at: at[i], dur: i === 5 ? 0.6 : 0.16, type: "triangle", vol: 0.35 }));
  },
  ding: () => { tone(1320, { dur: 0.4, vol: 0.3 }); tone(1760, { at: 0.08, dur: 0.5, vol: 0.2 }); },
  scoreUp: (i = 0) => tone(400 + i * 40, { dur: 0.06, type: "square", vol: 0.12 }),
};
