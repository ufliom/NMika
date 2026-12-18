/* BeatPath — moteur audio (Web Audio, 100 % synthétisé, aucun sample externe) */
const Sound = (() => {
  let ctx = null, master, comp, reverb, reverbIn, noiseBuf;
  let enabled = true;

  function init() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => { }); return ctx; }
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 4;
    master = ctx.createGain(); master.gain.value = 0.75;
    master.connect(comp); comp.connect(ctx.destination);
    reverb = ctx.createConvolver(); reverb.buffer = impulse(2.4, 2.5);
    reverbIn = ctx.createGain(); reverbIn.gain.value = 1;
    reverbIn.connect(reverb); reverb.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }

  /* Déverrouillage audio (Android/iOS) : à appeler dans un vrai geste (touchend / click) */
  function unlock() {
    init();
    if (ctx.state !== 'running') ctx.resume().catch(() => { });
    try { const b = ctx.createBuffer(1, 1, 22050), s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start(0); } catch (e) { }
  }
  ['touchend', 'click', 'keydown'].forEach(ev => document.addEventListener(ev, () => { if (!ctx || ctx.state !== 'running') unlock(); }, true));

  function impulse(sec, decay) {
    const len = ctx.sampleRate * sec, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const ch = buf.getChannelData(c);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
  }

  const now = () => (init(), ctx.currentTime);
  const mtof = m => 440 * Math.pow(2, (m - 69) / 12);

  function env(g, t, a, peak, dec, sustain = 0.0001) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), t + a);
    g.gain.exponentialRampToValueAtTime(Math.max(sustain, 0.0001), t + a + dec);
  }

  function noise(t, dur) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    return s;
  }

  /* ---- Instruments ---- (dest = nœud de sortie, par défaut le master) */
  const inst = {
    kick(t, o) {
      const osc = ctx.createOscillator(), g = ctx.createGain();
      osc.frequency.setValueAtTime(160, t);
      osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
      env(g, t, 0.002, 1.0 * o.vel, 0.38);
      osc.connect(g); g.connect(o.dest); osc.start(t); osc.stop(t + 0.45);
      const c = ctx.createOscillator(), cg = ctx.createGain();
      c.type = 'square'; c.frequency.value = 900;
      env(cg, t, 0.001, 0.12 * o.vel, 0.012);
      c.connect(cg); cg.connect(o.dest); c.start(t); c.stop(t + 0.03);
    },
    snare(t, o) {
      const n = noise(t, 0.25), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.8;
      env(g, t, 0.002, 0.7 * o.vel, 0.2);
      n.connect(f); f.connect(g); g.connect(o.dest);
      const osc = ctx.createOscillator(), og = ctx.createGain();
      osc.type = 'triangle'; osc.frequency.setValueAtTime(240, t);
      osc.frequency.exponentialRampToValueAtTime(160, t + 0.1);
      env(og, t, 0.002, 0.5 * o.vel, 0.1);
      osc.connect(og); og.connect(o.dest); osc.start(t); osc.stop(t + 0.2);
    },
    clap(t, o) {
      const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 1.2;
      f.connect(o.dest);
      [0, 0.011, 0.022, 0.034].forEach((dt, i) => {
        const n = noise(t + dt, i === 3 ? 0.25 : 0.02), g = ctx.createGain();
        env(g, t + dt, 0.001, 0.9 * o.vel, i === 3 ? 0.2 : 0.012);
        n.connect(g); g.connect(f);
      });
    },
    hat(t, o) {
      const n = noise(t, 0.08), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'highpass'; f.frequency.value = 7500;
      env(g, t, 0.001, 0.35 * o.vel, 0.045);
      n.connect(f); f.connect(g); g.connect(o.dest);
    },
    openhat(t, o) {
      const n = noise(t, 0.4), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'highpass'; f.frequency.value = 6500;
      env(g, t, 0.002, 0.3 * o.vel, 0.32);
      n.connect(f); f.connect(g); g.connect(o.dest);
    },
    rim(t, o) {
      const osc = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
      osc.type = 'square'; osc.frequency.value = 1700;
      f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 4;
      env(g, t, 0.001, 0.5 * o.vel, 0.035);
      osc.connect(f); f.connect(g); g.connect(o.dest); osc.start(t); osc.stop(t + 0.06);
    },
    shaker(t, o) {
      const n = noise(t, 0.1), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'bandpass'; f.frequency.value = 5000; f.Q.value = 1.5;
      env(g, t, 0.015, 0.25 * o.vel, 0.06);
      n.connect(f); f.connect(g); g.connect(o.dest);
    },
    bass808(t, o) {
      const dur = o.dur || 0.6, osc = ctx.createOscillator(), g = ctx.createGain(), sh = ctx.createWaveShaper();
      const fr = mtof(o.note ?? 36);
      osc.frequency.setValueAtTime(fr * 1.6, t);
      osc.frequency.exponentialRampToValueAtTime(fr, t + 0.06);
      sh.curve = drive(2.5);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.8 * o.vel, t + 0.005);
      g.gain.setValueAtTime(0.8 * o.vel, t + Math.max(0.01, dur - 0.08));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.15);
      osc.connect(sh); sh.connect(g); g.connect(o.dest); osc.start(t); osc.stop(t + dur + 0.2);
    },
    synth(t, o) { // lead / pluck pour le piano roll
      const dur = o.dur || 0.25, fr = mtof(o.note ?? 60);
      const f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'lowpass'; f.Q.value = 3;
      f.frequency.setValueAtTime(400, t);
      f.frequency.exponentialRampToValueAtTime(3800, t + 0.02);
      f.frequency.exponentialRampToValueAtTime(900, t + 0.3);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.22 * o.vel, t + 0.01);
      g.gain.setValueAtTime(0.18 * o.vel, t + Math.max(0.02, dur - 0.03));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);
      [-6, 6].forEach(det => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth'; osc.frequency.value = fr; osc.detune.value = det;
        osc.connect(f); osc.start(t); osc.stop(t + dur + 0.3);
      });
      f.connect(g); g.connect(o.dest);
    },
    keys(t, o) { // son doux pour accords
      const dur = o.dur || 0.6, fr = mtof(o.note ?? 60), g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.2 * o.vel, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.09 * o.vel, t + 0.25);
      g.gain.setValueAtTime(0.09 * o.vel, t + Math.max(0.26, dur));
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.5);
      [[1, 'triangle', 1], [2, 'sine', 0.35], [3, 'sine', 0.1]].forEach(([m, type, a]) => {
        const osc = ctx.createOscillator(), og = ctx.createGain();
        osc.type = type; osc.frequency.value = fr * m; og.gain.value = a;
        osc.connect(og); og.connect(g); osc.start(t); osc.stop(t + dur + 0.6);
      });
      g.connect(o.dest);
    },
  };

  function drive(k) {
    const n = 1024, c = new Float32Array(n);
    for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); }
    return c;
  }

  function play(name, t, o = {}) {
    if (!enabled) return;
    init();
    if (t != null && t < ctx.currentTime) t = ctx.currentTime;
    const opts = Object.assign({ vel: 1 }, o);
    if (!opts.dest) opts.dest = master;
    (inst[name] || inst.synth)(t ?? ctx.currentTime, opts);
  }

  /* ---- Tranche de console de mixage ---- */
  function channel({ vol = 0.8, pan = 0, reverbSend = 0, hp = 20 } = {}) {
    init();
    const input = ctx.createGain(), filt = ctx.createBiquadFilter(), gain = ctx.createGain(),
      panner = ctx.createStereoPanner(), send = ctx.createGain(), analyser = ctx.createAnalyser();
    filt.type = 'highpass'; filt.frequency.value = hp;
    gain.gain.value = vol; panner.pan.value = pan; send.gain.value = reverbSend;
    analyser.fftSize = 256;
    input.connect(filt); filt.connect(gain); gain.connect(panner); panner.connect(master);
    panner.connect(analyser); gain.connect(send); send.connect(reverbIn);
    const data = new Uint8Array(analyser.fftSize);
    return {
      input,
      set vol(v) { gain.gain.setTargetAtTime(v, ctx.currentTime, 0.02); },
      set pan(v) { panner.pan.setTargetAtTime(v, ctx.currentTime, 0.02); },
      set reverb(v) { send.gain.setTargetAtTime(v, ctx.currentTime, 0.02); },
      set hp(v) { filt.frequency.setTargetAtTime(v, ctx.currentTime, 0.02); },
      level() {
        analyser.getByteTimeDomainData(data);
        let peak = 0;
        for (let i = 0; i < data.length; i++) peak = Math.max(peak, Math.abs(data[i] - 128) / 128);
        return peak;
      },
      disconnect() { try { panner.disconnect(); send.disconnect(); } catch (e) { } },
    };
  }

  /* ---- Transport : séquenceur à anticipation (lookahead) ---- */
  const Transport = (() => {
    let timer = null, step = 0, nextTime = 0, cfg = null, visTimers = [];
    function stepDur() { return 60 / cfg.bpm / 4; } // double-croche
    function tick() {
      if (ctx.state !== 'running') return;          // horloge figée : on attend la reprise
      if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.03;
      while (nextTime < ctx.currentTime + 0.12) {
        const s = step, t = nextTime;
        cfg.schedule(s, t, stepDur());
        if (cfg.onStep) {
          const id = setTimeout(() => cfg && cfg.onStep(s), Math.max(0, (t - ctx.currentTime) * 1000));
          visTimers.push(id);
          if (visTimers.length > 64) visTimers.splice(0, 32);
        }
        nextTime += stepDur();
        step++;
        if (step >= cfg.length) {
          if (cfg.loop) step = 0;
          else {
            const end = (nextTime - ctx.currentTime) * 1000 + 300;
            const done = cfg.onEnd;
            clearInterval(timer); timer = null;
            visTimers.push(setTimeout(() => { cfg = null; done && done(); }, end));
            return;
          }
        }
      }
    }
    return {
      start(c) {
        init(); this.stop(true);
        cfg = Object.assign({ bpm: 120, length: 16, loop: true }, c);
        step = 0; nextTime = ctx.currentTime + 0.06;
        if (ctx.state !== 'running') ctx.resume().catch(() => { });
        tick(); timer = setInterval(tick, 25);
      },
      stop(silent) {
        if (timer) clearInterval(timer);
        timer = null; visTimers.forEach(clearTimeout); visTimers = [];
        const c = cfg; cfg = null;
        if (c && c.onStop && !silent) c.onStop();
        if (c && c.onStop && silent) c.onStop();
      },
      setBpm(b) { if (cfg) cfg.bpm = b; },
      get playing() { return !!timer; },
      get owner() { return cfg && cfg.owner; },
    };
  })();

  /* ---- Lecture d'une « spec » audio (pour les questions d'écoute) ----
     {type:'pattern', bpm, bars, steps:{kick:[1,5,9,13], ...}}
     {type:'notes', bpm, inst, notes:[{p,s,l}], length}
     {type:'chord', notes:[60,64,67]}                           */
  function playSpec(spec, onEnd) {
    init();
    if (spec.type === 'chord') {
      Transport.stop();
      const t = ctx.currentTime + 0.02;
      spec.notes.forEach(n => play(spec.inst || 'keys', t, { note: n, dur: 1.2 }));
      if (onEnd) setTimeout(onEnd, 1500);
      return;
    }
    const bpm = spec.bpm || 120;
    const bars = spec.bars || 1;
    const length = spec.length || 16 * bars;
    const fx = spec.reverb ? channel({ vol: 0.9, reverbSend: spec.reverb }) : null;
    const hp = spec.hp ? channel({ vol: 0.9, hp: spec.hp }) : null;
    const dest = (fx || hp) ? (fx || hp).input : undefined;
    Transport.start({
      bpm, length, loop: false, owner: 'spec',
      schedule(s, t, d) {
        if (spec.steps) {
          const local = (s % 16) + 1;
          for (const k in spec.steps) if (spec.steps[k].includes(local)) play(k, t, { dest });
        }
        if (spec.notes) {
          spec.notes.forEach(n => {
            if (n.s === s) play(spec.inst || 'synth', t, { note: n.p, dur: (n.l || 1) * d, dest });
          });
        }
      },
      onEnd: () => { fx && setTimeout(() => fx.disconnect(), 3000); onEnd && onEnd(); },
      onStop: () => { onEnd && onEnd(); },
    });
  }

  /* ---- Petits sons d'interface ---- */
  function ui(kind) {
    if (!enabled) return;
    init();
    const t = ctx.currentTime + 0.01;
    if (kind === 'good') {
      play('keys', t, { note: 76, dur: 0.12, vel: 1.2 });
      play('keys', t + 0.09, { note: 83, dur: 0.3, vel: 1.2 });
    } else if (kind === 'bad') {
      [0, 0.12].forEach(dt => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = 'square'; o.frequency.value = 150;
        env(g, t + dt, 0.005, 0.12, 0.1);
        o.connect(g); g.connect(master); o.start(t + dt); o.stop(t + dt + 0.15);
      });
    } else if (kind === 'tap') {
      play('rim', t, { vel: 0.35 });
    } else if (kind === 'win') {
      [72, 76, 79, 84].forEach((n, i) => play('keys', t + i * 0.1, { note: n, dur: 0.5, vel: 1.1 }));
    }
  }

  return {
    init, unlock, play, channel, Transport, playSpec, ui, mtof, now,
    get enabled() { return enabled; },
    set enabled(v) { enabled = v; if (!v) Transport.stop(); },
    get ctx() { return init(); },
    get state() { return ctx ? ctx.state : 'non créé'; },
  };
})();
