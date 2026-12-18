/* BeatPath — composants « mini-DAW » tactiles : step sequencer, piano roll, playlist, mixer */

/* Petit constructeur DOM : h('div.card#id', {onclick}, enfants...) */
function h(sel, attrs, ...kids) {
  const m = sel.match(/^([a-z0-9]+)?((?:[.#][\w-]+)*)$/i);
  const el = document.createElement(m[1] || 'div');
  (m[2].match(/[.#][\w-]+/g) || []).forEach(p => p[0] === '.' ? el.classList.add(p.slice(1)) : (el.id = p.slice(1)));
  if (attrs != null && (typeof attrs !== 'object' || attrs instanceof Node || Array.isArray(attrs))) { kids.unshift(attrs); attrs = null; }
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') for (const s in v) s.startsWith('--') ? el.style.setProperty(s, v[s]) : (el.style[s] = v[s]);
    else if (k === 'html') el.innerHTML = v;
    else if (v !== false && v != null) el.setAttribute(k, v === true ? '' : v);
  }
  kids.flat(Infinity).forEach(k => { if (k != null && k !== false) el.append(k instanceof Node ? k : document.createTextNode(k)); });
  return el;
}

const INSTRUMENTS = {
  kick: { name: 'Kick', color: '#ff5d73' },
  snare: { name: 'Snare', color: '#ffb547' },
  clap: { name: 'Clap', color: '#ffd84a' },
  hat: { name: 'Hi-hat', color: '#4ee6c4' },
  openhat: { name: 'Open hat', color: '#4cc3ff' },
  rim: { name: 'Rim', color: '#b48cff' },
  shaker: { name: 'Shaker', color: '#8ef06b' },
  bass808: { name: '808', color: '#ff7ad9' },
};

const NOTE_EN = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const NOTE_FR = ['Do', 'Do#', 'Ré', 'Ré#', 'Mi', 'Fa', 'Fa#', 'Sol', 'Sol#', 'La', 'La#', 'Si'];
const isBlack = m => [1, 3, 6, 8, 10].includes(m % 12);
/* Convention FL Studio : le Do central (MIDI 60) s'appelle C5 */
const noteName = m => NOTE_EN[m % 12] + Math.floor(m / 12);
const noteFr = m => NOTE_FR[m % 12];

function vibrate(ms = 10) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { } }

function playButton(onToggle) {
  const b = h('button.btn-play', { 'aria-label': 'Lecture' }, h('span.ic', '▶'));
  b.set = on => { b.classList.toggle('on', on); b.firstChild.textContent = on ? '■' : '▶'; };
  b.onclick = () => onToggle(!b.classList.contains('on'));
  return b;
}

/* =========================================================
   STEP SEQUENCER (façon « Channel Rack »)
   pattern = { kick:[1,5,9,13], ... } — pas numérotés de 1 à 16
   ========================================================= */
function StepGrid(el, opts) {
  const o = Object.assign({ steps: 16, pattern: {}, locked: [], bpm: 120, onChange: null, toolbar: true }, opts);
  const pat = {};
  o.rows.forEach(r => pat[r] = new Set(o.pattern[r] || []));
  const pads = {};
  let playing = false;

  const root = h('div.sg');
  const btn = playButton(on => on ? start() : stop());
  if (o.toolbar) root.append(h('div.toolbar', btn, h('div.bpm-chip', `${o.bpm} BPM`), h('div.hint', 'Touche les pads')));

  const grid = h('div.sg-grid');
  o.rows.forEach(r => {
    const info = INSTRUMENTS[r];
    const locked = o.locked.includes(r);
    const row = h('div.sg-row' + (locked ? '.locked' : ''));
    const label = h('button.sg-label', { style: { '--c': info.color }, onclick: () => Sound.play(r) },
      h('span.dot'), info.name, locked ? h('span.lock', '🔒') : null);
    const padWrap = h('div.sg-pads');
    pads[r] = [];
    for (let s = 1; s <= o.steps; s++) {
      const p = h('button.pad' + (Math.floor((s - 1) / 4) % 2 ? '.alt' : ''), { style: { '--c': info.color }, 'aria-label': `${info.name} pas ${s}` });
      if (pat[r].has(s)) p.classList.add('on');
      p.onclick = () => {
        if (locked) { root.classList.add('shake'); setTimeout(() => root.classList.remove('shake'), 300); return; }
        if (pat[r].has(s)) pat[r].delete(s); else { pat[r].add(s); if (!playing) Sound.play(r); }
        p.classList.toggle('on', pat[r].has(s));
        vibrate(8);
        o.onChange && o.onChange(api.pattern);
      };
      pads[r].push(p); padWrap.append(p);
    }
    row.append(label, padWrap); grid.append(row);
  });
  const nums = h('div.sg-nums');
  for (let s = 1; s <= o.steps; s++) nums.append(h('span' + ((s - 1) % 4 === 0 ? '.beat' : ''), (s - 1) % 4 === 0 ? String((s - 1) / 4 + 1) : '·'));
  grid.append(h('div.sg-row.nums', h('div.sg-label.ghost', 'temps'), nums));
  root.append(grid);
  el.append(root);

  let last = -1;
  function start() {
    playing = true; btn.set(true);
    Sound.Transport.start({
      bpm: o.bpm, length: o.steps, owner: api,
      schedule(s, t) { o.rows.forEach(r => pat[r].has(s + 1) && Sound.play(r, t)); },
      onStep(s) {
        o.rows.forEach(r => { pads[r][last] && pads[r][last].classList.remove('now'); pads[r][s].classList.add('now'); });
        last = s;
      },
      onStop() { playing = false; btn.set(false); o.rows.forEach(r => pads[r][last] && pads[r][last].classList.remove('now')); },
    });
  }
  function stop() { if (Sound.Transport.owner === api) Sound.Transport.stop(); }

  const api = {
    get pattern() { const r = {}; o.rows.forEach(k => r[k] = [...pat[k]].sort((a, b) => a - b)); return r; },
    setPattern(p) { o.rows.forEach(r => { pat[r] = new Set(p[r] || []); pads[r].forEach((pd, i) => pd.classList.toggle('on', pat[r].has(i + 1))); }); },
    setBpm(b) { o.bpm = b; Sound.Transport.owner === api && Sound.Transport.setBpm(b); const c = root.querySelector('.bpm-chip'); c && (c.textContent = `${b} BPM`); },
    start, stop, destroy: stop,
    markRow(r, cls) { pads[r] && pads[r].forEach(p => p.classList.add(cls)); },
    highlight(s) {
      o.rows.forEach(r => { pads[r][last] && pads[r][last].classList.remove('now'); s != null && pads[r][s] && pads[r][s].classList.add('now'); });
      last = s == null ? -1 : s;
    },
  };
  return api;
}

/* =========================================================
   PIANO ROLL simplifié
   notes = [{p: midi, s: colonne (0..), l: longueur en colonnes}]
   ========================================================= */
function PianoRoll(el, opts) {
  const o = Object.assign({ low: 60, high: 72, cols: 8, notes: [], bpm: 110, lengths: null, length: 1, inst: 'synth', colSteps: 2, onChange: null, readOnly: false, ghost: [] }, opts);
  let notes = o.notes.map(n => Object.assign({ l: 1 }, n));
  let curLen = o.length, playing = false;
  const ROWH = o.rowH || (o.high - o.low > 14 ? 24 : 28);
  const pitches = []; for (let m = o.high; m >= o.low; m--) pitches.push(m);

  const root = h('div.pr-wrap');
  const btn = playButton(on => on ? start() : stop());
  const tb = o.toolbar === false ? h('div.toolbar') : h('div.toolbar', btn, h('div.bpm-chip', `${o.bpm} BPM`));
  if (o.lengths) {
    const seg = h('div.seg');
    o.lengths.forEach(L => {
      const b = h('button' + (L === curLen ? '.on' : ''), { onclick: () => { curLen = L; [...seg.children].forEach(c => c.classList.toggle('on', c === b)); } },
        h('span.len-ic', { style: { width: (8 + L * 7) + 'px' } }), L === 1 ? 'Courte' : L === 2 ? 'Moyenne' : 'Longue');
      seg.append(b);
    });
    tb.append(seg);
  } else tb.append(h('div.hint', 'Touche la grille'));
  root.append(tb);

  const pr = h('div.pr', { style: { '--rowh': ROWH + 'px', '--cols': o.cols } });
  const keys = h('div.pr-keys');
  pitches.forEach(m => {
    const k = h('button.pr-key' + (isBlack(m) ? '.black' : '') + (m % 12 === 0 ? '.c' : ''), { onclick: () => Sound.play(o.inst, null, { note: m, dur: 0.3 }) },
      isBlack(m) ? '' : h('span', noteFr(m), h('small', m % 12 === 0 ? noteName(m) : NOTE_EN[m % 12])));
    keys.append(k);
  });
  const area = h('div.pr-area');
  pitches.forEach(m => area.append(h('div.pr-row' + (isBlack(m) ? '.black' : '') + (m % 12 === 0 ? '.c' : ''))));
  const colsEl = h('div.pr-cols');
  for (let c = 0; c < o.cols; c++) colsEl.append(h('div.pr-col' + ((c * o.colSteps) % 4 === 0 ? '.beat' : '') + ((c * o.colSteps) % 16 === 0 ? '.bar' : '')));
  area.append(colsEl);
  const head = h('div.pr-head'); area.append(head);
  const ghostLayer = h('div.pr-layer'), noteLayer = h('div.pr-layer');
  area.append(ghostLayer, noteLayer);
  pr.append(keys, area);
  root.append(pr);
  el.append(root);

  function draw() {
    noteLayer.innerHTML = ''; ghostLayer.innerHTML = '';
    const place = (n, cls) => {
      const i = pitches.indexOf(n.p); if (i < 0) return null;
      return h('div.pr-note' + cls, {
        style: { top: i * ROWH + 'px', height: ROWH + 'px', left: `calc(${n.s} * 100% / ${o.cols})`, width: `calc(${n.l} * 100% / ${o.cols})` },
      }, h('span', noteFr(n.p)));
    };
    o.ghost.forEach(n => { const g = place(n, '.ghost'); g && ghostLayer.append(g); });
    notes.forEach(n => {
      const d = place(n, ''); if (!d) return;
      d.onpointerdown = e => {
        e.stopPropagation();
        if (o.readOnly) return;
        notes = notes.filter(x => x !== n); draw(); vibrate(6); changed();
      };
      noteLayer.append(d);
    });
  }
  function changed() { o.onChange && o.onChange(api.notes); }

  area.addEventListener('pointerdown', e => {
    if (o.readOnly) return;
    const r = area.getBoundingClientRect();
    const col = Math.floor((e.clientX - r.left) / r.width * o.cols);
    const row = Math.floor((e.clientY - r.top) / ROWH);
    if (col < 0 || col >= o.cols || row < 0 || row >= pitches.length) return;
    const p = pitches[row];
    const L = Math.min(curLen, o.cols - col);
    // une note de même hauteur qui chevauche est remplacée
    notes = notes.filter(n => !(n.p === p && n.s < col + L && col < n.s + n.l));
    notes.push({ p, s: col, l: L });
    if (!playing) Sound.play(o.inst, null, { note: p, dur: 0.25 * L });
    vibrate(8); draw(); changed();
  });

  function start() {
    playing = true; btn.set(true);
    const stepsTotal = o.cols * o.colSteps;
    head.style.display = 'block';
    Sound.Transport.start({
      bpm: o.bpm, length: stepsTotal, owner: api,
      schedule(s, t, d) {
        if (s % o.colSteps) return;
        const c = s / o.colSteps;
        notes.forEach(n => n.s === c && Sound.play(o.inst, t, { note: n.p, dur: n.l * o.colSteps * d * 0.95 }));
        (o.backing || []).forEach(b => b.s === c && Sound.play(b.inst, t, { note: b.p, dur: (b.l || 1) * o.colSteps * d }));
      },
      onStep(s) { head.style.left = `calc(${s / o.colSteps} * 100% / ${o.cols})`; },
      onStop() { playing = false; btn.set(false); head.style.display = 'none'; },
    });
  }
  function stop() { if (Sound.Transport.owner === api) Sound.Transport.stop(); }

  draw();
  const api = {
    get notes() { return notes.map(n => ({ ...n })).sort((a, b) => a.s - b.s || a.p - b.p); },
    setNotes(n) { notes = n.map(x => ({ l: 1, ...x })); draw(); },
    setGhost(g) { o.ghost = g; draw(); },
    showHead(c) { head.style.display = c == null ? 'none' : 'block'; if (c != null) head.style.left = `calc(${c} * 100% / ${o.cols})`; },
    start, stop, destroy: stop,
  };
  return api;
}

/* =========================================================
   PLAYLIST (arrangement) : pistes × mesures, on pose des blocs
   ========================================================= */
const LANE_PATTERNS = {
  drums: { name: 'Batterie', color: '#ff5d73', steps: { kick: [1, 5, 9, 13], clap: [5, 13], hat: [3, 7, 11, 15] } },
  bass: { name: 'Basse', color: '#ff7ad9', inst: 'bass808', notes: [{ p: 33, s: 0, l: 6 }, { p: 33, s: 7, l: 2 }, { p: 36, s: 10, l: 6 }] },
  melody: { name: 'Mélodie', color: '#4cc3ff', inst: 'synth', notes: [{ p: 69, s: 0, l: 2 }, { p: 72, s: 3, l: 2 }, { p: 76, s: 6, l: 2 }, { p: 74, s: 10, l: 4 }] },
  chords: { name: 'Accords', color: '#8ef06b', inst: 'keys', notes: [{ p: 57, s: 0, l: 16 }, { p: 60, s: 0, l: 16 }, { p: 64, s: 0, l: 16 }] },
  hats: { name: 'Hi-hats', color: '#4ee6c4', steps: { hat: [1, 3, 5, 7, 9, 11, 13, 15], openhat: [15] } },
};

function Playlist(el, opts) {
  const o = Object.assign({ bars: 8, blocks: {}, locked: [], bpm: 124, onChange: null }, opts);
  const blocks = {};
  o.lanes.forEach(l => blocks[l] = new Set(o.blocks[l] || []));
  const cells = {};
  const root = h('div.pl-wrap');
  const btn = playButton(on => on ? start() : stop());
  root.append(h('div.toolbar', btn, h('div.bpm-chip', `${o.bpm} BPM`), h('div.hint', 'Touche une case pour poser un pattern')));
  const grid = h('div.pl', { style: { '--bars': o.bars } });
  const ruler = h('div.pl-row.ruler', h('div.pl-name'));
  const rc = h('div.pl-cells');
  for (let b = 1; b <= o.bars; b++) rc.append(h('div.pl-num', String(b)));
  ruler.append(rc); grid.append(ruler);
  const head = h('div.pl-head');
  o.lanes.forEach(l => {
    const lp = LANE_PATTERNS[l];
    const row = h('div.pl-row', h('div.pl-name', { style: { '--c': lp.color } }, lp.name));
    const cs = h('div.pl-cells');
    cells[l] = [];
    for (let b = 1; b <= o.bars; b++) {
      const c = h('button.pl-cell', { style: { '--c': lp.color } });
      c.classList.toggle('on', blocks[l].has(b));
      c.onclick = () => {
        if (o.locked.includes(l)) return;
        blocks[l].has(b) ? blocks[l].delete(b) : blocks[l].add(b);
        c.classList.toggle('on', blocks[l].has(b)); vibrate(8);
        o.onChange && o.onChange(api.blocks);
      };
      cells[l].push(c); cs.append(c);
    }
    row.append(cs); grid.append(row);
  });
  const headWrap = h('div.pl-headwrap', head);
  grid.append(headWrap);
  root.append(grid); el.append(root);

  function start() {
    btn.set(true); head.style.display = 'block';
    Sound.Transport.start({
      bpm: o.bpm, length: o.bars * 16, owner: api, loop: false,
      schedule(s, t, d) {
        const bar = Math.floor(s / 16) + 1, st = s % 16;
        o.lanes.forEach(l => {
          if (!blocks[l].has(bar)) return;
          const lp = LANE_PATTERNS[l];
          if (lp.steps) for (const k in lp.steps) lp.steps[k].includes(st + 1) && Sound.play(k, t);
          if (lp.notes) lp.notes.forEach(n => n.s === st && Sound.play(lp.inst, t, { note: n.p, dur: n.l * d }));
        });
      },
      onStep(s) { head.style.left = `calc(${s / 16} * 100% / ${o.bars})`; },
      onEnd() { btn.set(false); head.style.display = 'none'; },
      onStop() { btn.set(false); head.style.display = 'none'; },
    });
  }
  function stop() { if (Sound.Transport.owner === api) Sound.Transport.stop(); }
  const api = {
    get blocks() { const r = {}; o.lanes.forEach(l => r[l] = [...blocks[l]].sort((a, b) => a - b)); return r; },
    start, stop, destroy: stop,
  };
  return api;
}

/* =========================================================
   MIXER : faders verticaux, knobs de panoramique / reverb, vumètres
   ========================================================= */
function Fader(el, { value = 0.8, onInput }) {
  const track = h('div.fader'), fill = h('div.fader-fill'), thumb = h('div.fader-thumb');
  track.append(fill, thumb); el.append(track);
  let v = value;
  const set = x => { v = Math.max(0, Math.min(1, x)); thumb.style.bottom = `calc(${v} * (100% - 22px))`; fill.style.height = `calc(${v} * (100% - 22px) + 11px)`; };
  const fromEvent = e => { const r = track.getBoundingClientRect(); set(1 - (e.clientY - r.top - 11) / (r.height - 22)); onInput && onInput(v); };
  track.addEventListener('pointerdown', e => { track.setPointerCapture(e.pointerId); fromEvent(e); vibrate(5); });
  track.addEventListener('pointermove', e => { if (track.hasPointerCapture(e.pointerId)) fromEvent(e); });
  set(v);
  return { get value() { return v; }, set };
}

function Knob(el, { value = 0, min = -1, max = 1, onInput, label }) {
  const k = h('div.knob', h('div.knob-ind')), lab = h('div.knob-val');
  el.append(h('div.knob-wrap', k, lab));
  let v = value, startY = 0, startV = 0, lastTap = 0;
  const set = x => { v = Math.max(min, Math.min(max, x)); k.style.setProperty('--a', ((v - min) / (max - min) * 270 - 135) + 'deg'); lab.textContent = label(v); };
  k.addEventListener('pointerdown', e => {
    k.setPointerCapture(e.pointerId); startY = e.clientY; startV = v;
    const t = Date.now(); if (t - lastTap < 300) { set(min < 0 ? 0 : min); onInput && onInput(v); } lastTap = t;
  });
  k.addEventListener('pointermove', e => { if (!k.hasPointerCapture(e.pointerId)) return; set(startV + (startY - e.clientY) / 120 * (max - min)); onInput && onInput(v); });
  set(v);
  return { get value() { return v; }, set };
}

const panLabel = v => Math.abs(v) < 0.05 ? 'C' : (v < 0 ? 'G ' : 'D ') + Math.round(Math.abs(v) * 100);
const volLabel = v => v <= 0.001 ? '-∞' : (20 * Math.log10(v / 0.8)).toFixed(1) + ' dB';

function Mixer(el, opts) {
  const o = Object.assign({ bpm: 120, values: {}, controls: ['vol'], onChange: null }, opts);
  const vals = {};
  o.channels.forEach(c => vals[c.id] = Object.assign({ vol: 0.8, pan: 0, rev: 0, hp: 20 }, o.values[c.id]));
  const strips = {}, chans = {};
  let raf = 0;
  const root = h('div.mx-wrap');
  const btn = playButton(on => on ? start() : stop());
  root.append(h('div.toolbar', btn, h('div.bpm-chip', `${o.bpm} BPM`), h('div.hint', 'Glisse les faders')));
  const mx = h('div.mx');
  o.channels.forEach(c => {
    const info = INSTRUMENTS[c.inst] || { color: '#aaa' };
    const s = h('div.mx-strip', { style: { '--c': info.color } });
    s.append(h('div.mx-name', c.name));
    const vol = h('div.mx-vol'), db = h('div.mx-db', volLabel(vals[c.id].vol));
    const meter = h('div.meter', h('div.meter-fill'));
    const fz = h('div.mx-fz', meter, vol);
    s.append(fz, db);
    Fader(vol, { value: vals[c.id].vol, onInput: v => { vals[c.id].vol = v; db.textContent = volLabel(v); chans[c.id] && (chans[c.id].vol = v); changed(); } });
    if (o.controls.includes('pan')) {
      const pk = h('div.mx-knob', h('small', 'PAN'));
      Knob(pk, { value: vals[c.id].pan, onInput: v => { vals[c.id].pan = v; chans[c.id] && (chans[c.id].pan = v); changed(); }, label: panLabel });
      s.append(pk);
    }
    if (o.controls.includes('rev')) {
      const rk = h('div.mx-knob', h('small', 'REVERB'));
      Knob(rk, { value: vals[c.id].rev, min: 0, max: 1, onInput: v => { vals[c.id].rev = v; chans[c.id] && (chans[c.id].reverb = v); changed(); }, label: v => Math.round(v * 100) + '%' });
      s.append(rk);
    }
    if (o.controls.includes('hp')) {
      const hk = h('div.mx-knob', h('small', 'LOW CUT'));
      const toHz = v => Math.round(20 * Math.pow(50, v));
      Knob(hk, { value: Math.log(vals[c.id].hp / 20) / Math.log(50), min: 0, max: 1, onInput: v => { vals[c.id].hp = toHz(v); chans[c.id] && (chans[c.id].hp = toHz(v)); changed(); }, label: v => toHz(v) + ' Hz' });
      s.append(hk);
    }
    strips[c.id] = { meter: meter.firstChild, el: s };
    mx.append(s);
  });
  root.append(mx); el.append(root);
  function changed() { o.onChange && o.onChange(api.values); }

  function start() {
    btn.set(true);
    o.channels.forEach(c => { const v = vals[c.id]; chans[c.id] = Sound.channel({ vol: v.vol, pan: v.pan, reverbSend: v.rev, hp: v.hp }); });
    Sound.Transport.start({
      bpm: o.bpm, length: 16, owner: api,
      schedule(s, t, d) {
        o.channels.forEach(c => {
          if (c.steps && c.steps.includes(s + 1)) Sound.play(c.inst, t, { dest: chans[c.id].input });
          if (c.notes) c.notes.forEach(n => n.s === s && Sound.play(c.inst, t, { note: n.p, dur: n.l * d, dest: chans[c.id].input }));
        });
      },
      onStop() {
        btn.set(false); cancelAnimationFrame(raf);
        const old = { ...chans }; setTimeout(() => Object.values(old).forEach(ch => ch.disconnect()), 2500);
        o.channels.forEach(c => { delete chans[c.id]; strips[c.id].meter.style.height = '0%'; });
      },
    });
    const loop = () => {
      o.channels.forEach(c => {
        const ch = chans[c.id]; if (!ch) return;
        const lv = ch.level(), m = strips[c.id].meter;
        m.style.height = Math.min(100, lv * 110) + '%';
        m.classList.toggle('clip', lv > 0.95);
      });
      raf = requestAnimationFrame(loop);
    };
    loop();
  }
  function stop() { if (Sound.Transport.owner === api) Sound.Transport.stop(); }
  const api = { get values() { return JSON.parse(JSON.stringify(vals)); }, start, stop, destroy: stop };
  return api;
}
