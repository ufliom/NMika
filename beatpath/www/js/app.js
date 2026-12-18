/* BeatPath — application : état, parcours, moteur de leçon, exercices, studio, profil */

/* ===================== ÉTAT ===================== */
const STORE = 'beatpath.v1';
const MAX_HEARTS = 5, HEART_MS = 10 * 60 * 1000;
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const dayDiff = (a, b) => Math.round((new Date(b.replace(/-/g, '/')) - new Date(a.replace(/-/g, '/'))) / 864e5);

const S = Object.assign({
  xp: 0, done: {}, perfect: {}, hearts: MAX_HEARTS, heartsAt: Date.now(), streak: 0, bestStreak: 0, lastDay: null,
  days: {}, sound: true, goal: 20, onboarded: false, badges: [], lessonsCount: 0, studio: null,
}, JSON.parse(localStorage.getItem(STORE) || '{}'));
const save = () => localStorage.setItem(STORE, JSON.stringify(S));
Sound.enabled = S.sound;

function regenHearts() {
  if (S.hearts >= MAX_HEARTS) { S.heartsAt = Date.now(); return; }
  const n = Math.floor((Date.now() - S.heartsAt) / HEART_MS);
  if (n > 0) { S.hearts = Math.min(MAX_HEARTS, S.hearts + n); S.heartsAt += n * HEART_MS; save(); }
}
const infHearts = () => S.infiniteHearts !== false; // activé par défaut
function nextHeartIn() { return Math.max(0, HEART_MS - (Date.now() - S.heartsAt)); }
function checkStreak() { if (S.lastDay && dayDiff(S.lastDay, today()) > 1) { S.streak = 0; save(); } }
regenHearts(); checkStreak();

const isDone = id => !!S.done[id];
function unlockedIndex() { const i = ALL_LESSONS.findIndex(l => !isDone(l.id)); return i < 0 ? ALL_LESSONS.length : i; }
const xpToday = () => S.days[today()] || 0;

/* ===================== UTILITAIRES UI ===================== */
const $app = document.getElementById('app');
const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pick = a => a[Math.floor(Math.random() * a.length)];
const PRAISE = ['Excellent !', 'Parfait !', 'Bien joué !', 'Ça groove !', 'Trop fort !', 'Propre !', 'Tu gères !'];
const OOPS = ['Pas tout à fait…', 'Presque !', 'Oups…', 'Pas encore !'];

function toast(msg) {
  const t = h('div.toast', msg); document.body.append(t);
  requestAnimationFrame(() => t.classList.add('in'));
  setTimeout(() => { t.classList.remove('in'); setTimeout(() => t.remove(), 300); }, 2600);
}

function mascot(mood = 'happy', size = 120) {
  const mouth = { happy: '<path d="M44 74 Q60 90 76 74" stroke="#1b1033" stroke-width="5" fill="#ff5d73" stroke-linecap="round"/>',
    sad: '<path d="M46 82 Q60 70 74 82" stroke="#1b1033" stroke-width="5" fill="none" stroke-linecap="round"/>',
    wow: '<ellipse cx="60" cy="79" rx="8" ry="9" fill="#1b1033"/>' }[mood];
  const pupil = mood === 'sad' ? 4 : 0;
  return h('div.mascot', { html: `<svg viewBox="0 0 120 130" width="${size}" height="${size * 130 / 120}">
    <path d="M20 46 Q20 10 60 10 Q100 10 100 46" stroke="#2b2350" stroke-width="8" fill="none"/>
    <rect x="8" y="40" width="18" height="30" rx="8" fill="#ff7ad9"/><rect x="94" y="40" width="18" height="30" rx="8" fill="#ff7ad9"/>
    <rect x="22" y="26" width="76" height="90" rx="22" fill="#8b5cf6"/>
    <rect x="22" y="100" width="76" height="16" rx="8" fill="#6d3fe0"/>
    <circle cx="45" cy="54" r="12" fill="#fff"/><circle cx="75" cy="54" r="12" fill="#fff"/>
    <circle cx="47" cy="${56 + pupil}" r="6" fill="#1b1033"/><circle cx="77" cy="${56 + pupil}" r="6" fill="#1b1033"/>
    <circle cx="49" cy="${53 + pupil}" r="2" fill="#fff"/><circle cx="79" cy="${53 + pupil}" r="2" fill="#fff"/>
    ${mouth}
    <circle cx="34" cy="70" r="5" fill="#ff7ad9" opacity=".6"/><circle cx="86" cy="70" r="5" fill="#ff7ad9" opacity=".6"/>
  </svg>` });
}

function confetti() {
  const c = h('canvas.confetti'); document.body.append(c);
  const W = c.width = innerWidth * devicePixelRatio, H = c.height = innerHeight * devicePixelRatio;
  const g = c.getContext('2d'), cols = ['#8b5cf6', '#ff5d73', '#ffd84a', '#4ee6c4', '#4cc3ff', '#ff7ad9'];
  const P = Array.from({ length: 140 }, () => ({ x: W / 2, y: H * 0.35, vx: (Math.random() - 0.5) * 26 * devicePixelRatio, vy: (-Math.random() * 22 - 6) * devicePixelRatio, r: Math.random() * 6 + 4, c: pick(cols), a: Math.random() * 6, va: (Math.random() - .5) * .3 }));
  let f = 0;
  (function loop() {
    g.clearRect(0, 0, W, H);
    P.forEach(p => { p.vy += 0.7 * devicePixelRatio; p.vx *= 0.985; p.x += p.vx; p.y += p.vy; p.a += p.va;
      g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = p.c; g.fillRect(-p.r, -p.r / 2, p.r * 2 * devicePixelRatio, p.r * devicePixelRatio); g.restore(); });
    if (++f < 150) requestAnimationFrame(loop); else c.remove();
  })();
}

/* ===================== BADGES ===================== */
const BADGES = [
  { id: 'first', icon: '🎉', name: 'Premier pas', desc: 'Termine ta première leçon', test: () => S.lessonsCount >= 1 },
  { id: 'beat', icon: '🥁', name: 'Beatmaker', desc: 'Termine l’unité « Ton premier beat »', test: () => UNITS[1].lessons.every(l => isDone(l.id)) },
  { id: 'melo', icon: '🎹', name: 'Mélodiste', desc: 'Termine l’unité « Mélodies »', test: () => UNITS[2].lessons.every(l => isDone(l.id)) },
  { id: 'perfect', icon: '💎', name: 'Sans faute', desc: 'Réussis une leçon sans erreur', test: () => Object.keys(S.perfect).length >= 1 },
  { id: 'streak3', icon: '🔥', name: 'En feu', desc: 'Série de 3 jours', test: () => S.bestStreak >= 3 },
  { id: 'streak7', icon: '☄️', name: 'Inarrêtable', desc: 'Série de 7 jours', test: () => S.bestStreak >= 7 },
  { id: 'xp100', icon: '⚡', name: '100 XP', desc: 'Gagne 100 XP', test: () => S.xp >= 100 },
  { id: 'all', icon: '👑', name: 'Producteur', desc: 'Termine tout le parcours', test: () => ALL_LESSONS.every(l => isDone(l.id)) },
];
function newBadges() {
  const got = BADGES.filter(b => !S.badges.includes(b.id) && b.test());
  got.forEach(b => S.badges.push(b.id));
  return got;
}

/* ===================== NAVIGATION ===================== */
let screen = null, tab = 'path', cleanup = [];
function clearScreen() { Sound.Transport.stop(); cleanup.forEach(f => f()); cleanup = []; $app.innerHTML = ''; window.scrollTo(0, 0); }
function go(name, ...args) {
  clearScreen(); screen = name;
  if (name !== 'home' && history.state?.s !== name) history.pushState({ s: name }, '');
  ({ home: renderHome, lesson: renderLesson, onboarding: renderOnboarding })[name](...args);
}
window.addEventListener('popstate', () => {
  if (screen === 'lesson') { if (lessonState && lessonState.finished) return go('home'); confirmQuit(); history.pushState({ s: 'lesson' }, ''); }
  else if (screen !== 'home') go('home');
});

/* ===================== ONBOARDING ===================== */
function renderOnboarding() {
  let step = 0;
  const wrap = h('div.onb');
  $app.append(wrap);
  const pages = [
    () => [mascot('happy', 150), h('h1', 'Salut, moi c’est Woofy !'), h('p', 'Je vais t’apprendre les bases de la prod sur FL Studio, 5 minutes par jour. Beats, mélodies, arrangement, mixage : tout se fait directement sur ton téléphone.'),
      h('button.btn.primary.big', { onclick: () => { Sound.init(); Sound.ui('tap'); next(); } }, 'C’est parti !')],
    () => {
      const goals = [[10, 'Tranquille', '≈ 5 min / jour'], [20, 'Régulier', '≈ 10 min / jour'], [30, 'Sérieux', '≈ 15 min / jour'], [50, 'Intense', '≈ 25 min / jour']];
      const list = h('div.goals');
      goals.forEach(([xp, n, d]) => list.append(h('button.goal' + (S.goal === xp ? '.on' : ''), {
        onclick: e => { S.goal = xp; [...list.children].forEach(c => c.classList.remove('on')); e.currentTarget.classList.add('on'); Sound.ui('tap'); },
      }, h('b', n), h('span', `${d} · ${xp} XP`))));
      return [mascot('wow', 100), h('h1', 'Ton objectif quotidien ?'), list,
        h('button.btn.primary.big', { onclick: () => { S.onboarded = true; save(); go('home'); } }, 'Continuer')];
    },
  ];
  function next() { step++; draw(); }
  function draw() { wrap.innerHTML = ''; wrap.append(...pages[step]()); }
  draw();
}

/* ===================== ACCUEIL (onglets) ===================== */
function topBar() {
  regenHearts(); checkStreak();
  return h('header.top',
    h('div.brand', h('span.logo', '◆'), 'BeatPath'),
    h('div.stats',
      h('div.stat.streak' + (S.lastDay === today() ? '.lit' : ''), '🔥', h('b', S.streak)),
      h('div.stat.xp', '⚡', h('b', S.xp)),
      h('div.stat.hearts', { onclick: () => toast(infHearts() ? 'Cœurs infinis activés ♾️' : S.hearts >= MAX_HEARTS ? 'Cœurs au max !' : `Prochain cœur dans ${Math.ceil(nextHeartIn() / 60000)} min`) }, '❤️', h('b', infHearts() ? '∞' : S.hearts))));
}
function tabBar() {
  const t = (id, ic, label) => h('button.tab' + (tab === id ? '.on' : ''), { onclick: () => { tab = id; Sound.ui('tap'); go('home'); } }, h('span.ti', ic), label);
  return h('nav.tabs', t('path', '🗺️', 'Parcours'), t('studio', '🎛️', 'Studio'), t('profile', '👤', 'Profil'));
}
function renderHome() {
  if (!S.onboarded) return go('onboarding');
  $app.append(topBar());
  const main = h('main.main');
  $app.append(main, tabBar());
  ({ path: renderPath, studio: renderStudio, profile: renderProfile })[tab](main);
}

/* ---------- Parcours ---------- */
function renderPath(main) {
  const goalPct = Math.min(100, xpToday() / S.goal * 100);
  main.append(h('div.daily', h('div.daily-txt', h('b', 'Objectif du jour'), h('span', `${xpToday()} / ${S.goal} XP`)), h('div.bar', h('div.bar-fill', { style: { width: goalPct + '%' } }))));
  const cur = unlockedIndex();
  let gi = 0;
  const OFF = [0, 52, 78, 52, 0, -52, -78, -52];
  UNITS.forEach((u, ui) => {
    const unitDone = u.lessons.filter(l => isDone(l.id)).length;
    main.append(h('section.unit', { style: { '--uc': u.color } },
      h('div.unit-head', h('div', h('small', `UNITÉ ${ui + 1}`), h('h2', u.title), h('p', u.subtitle)), h('div.unit-ic', u.icon)),
      h('div.unit-prog', `${unitDone}/${u.lessons.length}`)));
    const path = h('div.path', { style: { '--uc': u.color } });
    u.lessons.forEach((l, li) => {
      const idx = gi++;
      const state = isDone(l.id) ? 'done' : idx === cur ? 'current' : 'locked';
      const node = h('button.node.' + state, { style: { transform: `translateX(${OFF[idx % 8]}px)` }, 'aria-label': l.title },
        h('span.node-ic', state === 'locked' ? '🔒' : state === 'done' ? '✔' : l.icon),
        state === 'current' ? h('span.bubble', 'GO !') : null,
        S.perfect[l.id] ? h('span.crown', '👑') : null);
      node.onclick = () => { Sound.ui('tap'); lessonPopover(node, ALL_LESSONS[idx], state, idx); };
      path.append(node);
      if (state === 'current') setTimeout(() => node.scrollIntoView({ block: 'center', behavior: 'smooth' }), 150);
    });
    if (cur < ALL_LESSONS.length && ALL_LESSONS[cur].unit === u) {
      path.append(h('div.path-mascot', { style: { [OFF[(cur + 2) % 8] > 0 ? 'left' : 'right']: '4%' } }, mascot('happy', 74)));
    }
    main.append(path);
  });
  main.append(h('div.end', cur >= ALL_LESSONS.length ? [mascot('wow', 90), h('p', 'Parcours terminé ! Tu as les bases. Direction le Studio 🎛️')] : h('p.muted', 'D’autres unités arrivent bientôt…')));
}

function lessonPopover(node, l, state, idx) {
  document.querySelectorAll('.pop').forEach(p => p.remove());
  const pop = h('div.pop', { style: { '--uc': l.unit.color } },
    h('b', l.title), h('small', `${l.unit.title} · leçon ${l.unit.lessons.findIndex(x => x.id === l.id) + 1}/${l.unit.lessons.length}`));
  if (state === 'locked') pop.append(h('p', 'Termine les leçons précédentes pour débloquer celle-ci.'), h('button.btn.ghost', { disabled: true }, 'Verrouillée'));
  else if (state === 'done') pop.append(h('button.btn.white', { onclick: () => startLesson(l, true) }, infHearts() ? 'Réviser · +5 XP' : 'Réviser · +5 XP · +1 ❤️'));
  else pop.append(h('button.btn.white', { onclick: () => startLesson(l, false) }, 'Commencer · +10 XP'));
  node.after(pop);
  const close = e => { if (!pop.contains(e.target) && e.target !== node) { pop.remove(); document.removeEventListener('pointerdown', close); } };
  setTimeout(() => document.addEventListener('pointerdown', close), 0);
}

function startLesson(l, review) {
  regenHearts();
  if (!review && !infHearts() && S.hearts <= 0) return outOfHearts();
  go('lesson', l, review);
}

function outOfHearts(inLesson) {
  const m = Math.ceil(nextHeartIn() / 60000);
  const ov = h('div.overlay', h('div.sheet.center',
    mascot('sad', 100), h('h2', 'Plus de cœurs 💔'),
    h('p', `Un cœur revient toutes les 10 minutes (prochain dans ${m} min).`),
    h('p.muted', 'Astuce : refais une leçon déjà terminée — les révisions ne coûtent pas de cœur et t’en rendent un !'),
    h('button.btn.primary', { onclick: () => { ov.remove(); if (inLesson) go('home'); } }, 'OK')));
  document.body.append(ov);
}

/* ===================== MOTEUR DE LEÇON ===================== */
let lessonState = null;
function confirmQuit() {
  if (document.querySelector('.overlay')) return;
  const ov = h('div.overlay', h('div.sheet.center', mascot('sad', 90), h('h2', 'Tu pars déjà ?'), h('p', 'Ta progression dans cette leçon sera perdue.'),
    h('button.btn.primary', { onclick: () => ov.remove() }, 'Continuer la leçon'),
    h('button.btn.text.danger', { onclick: () => { ov.remove(); go('home'); } }, 'Quitter')));
  document.body.append(ov);
}

function renderLesson(lesson, review) {
  const noHeartLoss = review || infHearts();
  const st = lessonState = { lesson, review, queue: lesson.ex.map(e => ({ e })), total: lesson.ex.length, doneCount: 0, mistakes: 0, start: Date.now(), finished: false };
  const bar = h('div.bar.lesson-bar', h('div.bar-fill'));
  const hearts = h('div.stat.hearts', '❤️', h('b', noHeartLoss ? '∞' : S.hearts));
  const head = h('header.lesson-top', h('button.icon-btn', { onclick: confirmQuit, 'aria-label': 'Quitter' }, '✕'), bar, hearts);
  const body = h('main.lesson-body'), foot = h('footer.lesson-foot');
  $app.append(head, body, foot);

  let cur = null, widget = null;
  function updateBar() { bar.firstChild.style.width = (st.doneCount / st.total * 100) + '%'; }

  function next() {
    Sound.Transport.stop();
    widget && widget.destroy && widget.destroy();
    if (!st.queue.length) return finish();
    cur = st.queue.shift();
    body.innerHTML = ''; foot.innerHTML = ''; foot.className = 'lesson-foot';
    const e = cur.e;
    const card = h('div.ex.slide-in');
    body.append(card);
    if (cur.retry) card.append(h('div.retry-tag', '↻ On réessaie'));
    const checkBtn = h('button.btn.primary.big', { disabled: true }, e.type === 'info' ? 'Continuer' : 'Vérifier');
    const ctx = {
      setReady: v => { checkBtn.disabled = !v; },
      complete: () => grade(),
    };
    widget = EX[e.type](card, e, ctx);
    if (e.type === 'info') checkBtn.disabled = false;
    checkBtn.onclick = () => grade();
    if (e.type !== 'match') foot.append(checkBtn);
    else foot.append(h('div.muted.center', 'Associe toutes les paires'));
  }

  function grade() {
    const e = cur.e;
    const res = widget.check();
    if (e.type === 'info') { st.doneCount++; updateBar(); return next(); }
    Sound.Transport.stop();
    if (res.ok) {
      st.doneCount++; updateBar();
      Sound.ui('good'); vibrate(15);
      feedback(true, pick(PRAISE), e.why && e.type === 'mcq' ? e.why : null);
    } else {
      st.mistakes++;
      Sound.ui('bad'); vibrate([30, 40, 30]);
      if (!noHeartLoss) { S.hearts = Math.max(0, S.hearts - 1); if (S.hearts === MAX_HEARTS - 1) S.heartsAt = Date.now(); save(); hearts.lastChild.textContent = S.hearts; hearts.classList.add('pop-anim'); setTimeout(() => hearts.classList.remove('pop-anim'), 500); }
      const interactive = ['steps', 'piano', 'mixer', 'playlist', 'tempo'].includes(e.type);
      if (!interactive) st.queue.push({ e, retry: true });
      feedback(false, pick(OOPS), res.msg || e.why, interactive);
    }
  }

  function feedback(ok, title, msg, retry) {
    foot.innerHTML = '';
    foot.className = 'lesson-foot ' + (ok ? 'good' : 'bad');
    const outOf = !ok && !noHeartLoss && S.hearts <= 0;
    const btn = h('button.btn.big.' + (ok ? 'success' : 'danger'), retry && !outOf ? 'Réessayer' : 'Continuer');
    btn.onclick = () => {
      if (outOf) return outOfHearts(true);
      if (retry) { foot.innerHTML = ''; foot.className = 'lesson-foot'; const c = h('button.btn.primary.big', 'Vérifier'); c.onclick = grade; foot.append(c); body.querySelector('.ex').classList.remove('locked-ex'); return; }
      next();
    };
    body.querySelector('.ex').classList.add('locked-ex');
    const skip = retry && !outOf ? h('button.btn.text', { onclick: () => { st.queue.push({ e: cur.e, retry: true }); next(); } }, 'Passer pour l’instant') : null;
    foot.append(...[h('div.fb', h('div.fb-title', ok ? '✔ ' : '✖ ', title), msg ? h('div.fb-msg', { html: msg }) : null), btn, skip].filter(Boolean));
  }

  function finish() {
    st.finished = true;
    const perfect = st.mistakes === 0;
    const xp = review ? 5 : 10 + (perfect ? 5 : 0);
    const firstToday = S.lastDay !== today();
    const prevStreak = S.streak;
    if (firstToday) { S.streak = S.lastDay && dayDiff(S.lastDay, today()) === 1 ? S.streak + 1 : 1; S.lastDay = today(); }
    S.bestStreak = Math.max(S.bestStreak, S.streak);
    S.xp += xp; S.days[today()] = xpToday() + xp;
    S.done[lesson.id] = (S.done[lesson.id] || 0) + 1;
    if (perfect) S.perfect[lesson.id] = true;
    if (review) S.hearts = Math.min(MAX_HEARTS, S.hearts + 1);
    S.lessonsCount++;
    const badges = newBadges();
    save();
    clearScreen();
    Sound.ui('win'); confetti();
    const secs = Math.round((Date.now() - st.start) / 1000);
    const acc = Math.round(st.total / (st.total + st.mistakes) * 100);
    const box = h('div.result',
      mascot(perfect ? 'wow' : 'happy', 140),
      h('h1', perfect ? 'Leçon parfaite !' : 'Leçon terminée !'),
      h('div.result-cards',
        h('div.rc.xp', h('small', 'XP GAGNÉS'), h('b', `+${xp}`)),
        h('div.rc.acc', h('small', 'PRÉCISION'), h('b', `${acc}%`)),
        h('div.rc.time', h('small', 'TEMPS'), h('b', `${Math.floor(secs / 60)}:${String(secs % 60).padStart(2, '0')}`))),
      firstToday ? h('div.streak-up', h('span.flame', '🔥'), h('div', h('b', `${S.streak} jour${S.streak > 1 ? 's' : ''} de série !`), h('small', prevStreak < S.streak ? 'Reviens demain pour la continuer' : 'C’est le début d’une belle série'))) : null,
      xpToday() >= S.goal && xpToday() - xp < S.goal ? h('div.goal-done', '🎯 Objectif du jour atteint !') : null,
      badges.length ? h('div.badges-new', badges.map(b => h('div.badge.on', h('span', b.icon), h('b', b.name), h('small', b.desc)))) : null,
      h('button.btn.primary.big', { onclick: () => go('home') }, 'Continuer'));
    $app.append(box);
  }

  next();
}

/* ===================== EXERCICES ===================== */
function question(card, e) {
  hintHook = null;
  card.append(h('div.q-label', { info: 'Nouveau concept', mcq: 'Choisis la bonne réponse', steps: 'Channel Rack', piano: 'Piano Roll', match: 'Associe les paires', order: 'Remets dans l’ordre', tempo: 'Tempo', mixer: 'Mixer', playlist: 'Playlist' }[e.type]));
  card.append(h('h2.q', e.q || e.title));
  if (e.hint) {
    const hb = h('button.hint-btn', '💡 Indice');
    hb.onclick = () => { hb.replaceWith(h('div.hint-box', e.hint)); Sound.ui('tap'); hintHook && hintHook(); };
    card.append(hb);
  }
}
let hintHook = null;

function specButton(spec, label, cls = '') {
  const b = h('button.spec-btn' + cls, h('span.ic', '▶'), label);
  b.onclick = ev => {
    ev.stopPropagation();
    if (b.classList.contains('on')) { Sound.Transport.stop(); b.classList.remove('on'); return; }
    document.querySelectorAll('.spec-btn.on').forEach(x => x.classList.remove('on'));
    b.classList.add('on'); b.firstChild.textContent = '■';
    Sound.playSpec(spec, () => { b.classList.remove('on'); b.firstChild.textContent = '▶'; });
  };
  return b;
}

const VISUALS = {
  windows: () => h('div.vis-win', [['🥁', 'Channel Rack'], ['🎹', 'Piano Roll'], ['🧩', 'Playlist'], ['🎚️', 'Mixer']].map(([i, n]) => h('div', h('span', i), n))),
  pattern: () => h('div.vis-pat', h('div.lab', 'Pattern 1'), h('div.row', Array.from({ length: 4 }, () => h('div.blk', '♪')))),
  bar: () => h('div.vis-bar', Array.from({ length: 16 }, (_, i) => h('div' + (i % 4 === 0 ? '.b' : ''), i % 4 === 0 ? String(i / 4 + 1) : ''))),
  keys: () => h('div.vis-keys', ['F5', 'F6', 'F7', 'F9'].map(k => h('kbd', k)), h('kbd.wide', 'Espace')),
  rack: () => h('div.vis-rack', [['Kick', '#ff5d73', [0, 4, 8, 12]], ['Clap', '#ffd84a', [4, 12]], ['Hat', '#4ee6c4', [2, 6, 10, 14]]].map(([n, c, on]) =>
    h('div.r', h('span', n), h('div.p', Array.from({ length: 16 }, (_, i) => h('i' + (on.includes(i) ? '.on' : '') + (Math.floor(i / 4) % 2 ? '.alt' : ''), { style: { '--c': c } })))))),
  pianoroll: () => h('div.vis-pr', h('div.k', 'Aigu ↑'), h('div.g', [[0, 1, 2], [2, 3, 2], [4, 0, 4], [1, 5, 3]].map(([r, c, w]) => h('i', { style: { top: r * 16 + 'px', left: c * 12 + '%', width: w * 12 + '%' } }))), h('div.t', 'Temps →')),
  playlist: () => h('div.vis-pl', [['Mélodie', '#4cc3ff', [1, 1, 1, 1, 1, 1]], ['Batterie', '#ff5d73', [0, 0, 1, 1, 1, 1]], ['Basse', '#ff7ad9', [0, 0, 1, 1, 1, 1]]].map(([n, c, on]) =>
    h('div.r', h('span', n), on.map(x => h('i' + (x ? '.on' : ''), { style: { '--c': c } }))))),
  mixer: () => h('div.vis-mx', [[70, '#ff5d73'], [50, '#ffd84a'], [35, '#4ee6c4'], [95, '#ff3b3b']].map(([v, c], i) => h('div', h('i', { style: { height: v + '%', background: c } }), h('small', ['Kick', 'Clap', 'Hat', 'Clip !'][i])))),
};

const EX = {
  info(card, e) {
    card.classList.add('info-card');
    card.append(h('div.info-top', mascot('happy', 64), h('div.speech', h('div.q-label', 'Nouveau concept'), h('h2.q', e.title))));
    if (e.visual) card.append(h('div.visual', VISUALS[e.visual]()));
    card.append(h('div.info-text', { html: e.text }));
    if (e.demo) card.append(specButton(e.demo, e.demoLabel || 'Écouter', '.big'));
    return { check: () => ({ ok: true }) };
  },

  mcq(card, e, ctx) {
    question(card, e);
    if (e.audio) card.append(specButton(e.audio, 'Écouter', '.big'));
    let sel = -1;
    const opts = h('div.opts' + (e.options.some(o => o.play) ? '.audio' : ''));
    e.options.forEach((o, i) => {
      const lab = typeof o === 'string' ? o : o.label;
      const b = h('button.opt', h('span.num', String(i + 1)), h('span.lab', lab), o.play ? specButton(o.play, '') : null);
      b.onclick = () => { sel = i; [...opts.children].forEach(c => c.classList.toggle('sel', c === b)); Sound.ui('tap'); ctx.setReady(true); };
      opts.append(b);
    });
    card.append(opts);
    return {
      check() {
        const ok = sel === e.answer;
        [...opts.children].forEach((c, i) => { c.classList.toggle('right', i === e.answer); c.classList.toggle('wrong', i === sel && !ok); });
        const ans = e.options[e.answer];
        return { ok, msg: (ok ? '' : `Bonne réponse : <b>${typeof ans === 'string' ? ans : ans.label}</b><br>`) + (e.why || '') };
      },
    };
  },

  match(card, e, ctx) {
    question(card, e);
    const L = shuffle(e.pairs.map((p, i) => ({ t: p[0], i }))), R = shuffle(e.pairs.map((p, i) => ({ t: p[1], i })));
    let selL = null, selR = null, done = 0;
    const grid = h('div.match');
    const colL = h('div.mcol'), colR = h('div.mcol');
    const mk = (it, side) => {
      const b = h('button.mtile', it.t);
      b.onclick = () => {
        if (b.classList.contains('ok')) return;
        Sound.ui('tap');
        if (side === 'L') { selL && selL.b.classList.remove('sel'); selL = { b, it }; } else { selR && selR.b.classList.remove('sel'); selR = { b, it }; }
        b.classList.add('sel');
        if (selL && selR) {
          const a = selL, c = selR; selL = selR = null;
          if (a.it.i === c.it.i) {
            [a.b, c.b].forEach(x => { x.classList.remove('sel'); x.classList.add('ok'); });
            Sound.play('keys', null, { note: 72 + done * 2, dur: 0.15 });
            if (++done === e.pairs.length) setTimeout(ctx.complete, 450);
          } else {
            [a.b, c.b].forEach(x => { x.classList.remove('sel'); x.classList.add('no'); setTimeout(() => x.classList.remove('no'), 450); });
            Sound.ui('bad'); vibrate(30);
          }
        }
      };
      return b;
    };
    L.forEach(it => colL.append(mk(it, 'L'))); R.forEach(it => colR.append(mk(it, 'R')));
    grid.append(colL, colR); card.append(grid);
    return { check: () => ({ ok: true }) };
  },

  order(card, e, ctx) {
    question(card, e);
    const line = h('div.order-line'), bank = h('div.order-bank');
    const tiles = shuffle(e.answer.map((t, i) => ({ t, i })));
    const placed = [];
    tiles.forEach(it => {
      const slot = h('div.tile-slot');
      const b = h('button.tile', it.t);
      b.onclick = () => {
        Sound.ui('tap');
        if (b.parentElement === slot) { placed.push({ it, b, slot }); line.append(b); }
        else { const k = placed.findIndex(p => p.b === b); placed.splice(k, 1); slot.append(b); }
        ctx.setReady(placed.length === e.answer.length);
      };
      slot.append(b); bank.append(slot);
    });
    card.append(line, bank);
    return {
      check() {
        const got = placed.map(p => p.it.t);
        const ok = got.every((t, i) => t === e.answer[i]);
        return { ok, msg: ok ? '' : 'Ordre correct : <b>' + e.answer.join(' → ') + '</b>' };
      },
    };
  },

  steps(card, e, ctx) {
    question(card, e);
    const host = h('div.daw'); card.append(host);
    const g = StepGrid(host, { rows: e.rows, pattern: e.pattern || {}, locked: e.locked || [], bpm: e.bpm || 120, onChange: () => ctx.setReady(true) });
    if (e.pattern) ctx.setReady(true);
    return {
      destroy: g.destroy,
      check() {
        const p = g.pattern;
        if (e.check) { const m = e.check(p); return { ok: !m, msg: m }; }
        const bad = Object.keys(e.target).filter(r => !eq(p[r], e.target[r]));
        if (!bad.length) return { ok: true };
        return { ok: false, msg: bad.map(r => `<b>${INSTRUMENTS[r].name}</b> : attendu pas ${fmtSteps(e.target[r])}<br><span class="muted">toi : ${fmtSteps(p[r])}</span>`).join('<br>') };
      },
    };
  },

  piano(card, e, ctx) {
    question(card, e);
    if (e.ear) {
      const spec = { type: 'notes', bpm: e.bpm || 110, length: 16, notes: e.model.map(n => ({ p: n.p, s: n.s * 2, l: n.l * 2 })) };
      card.append(specButton(spec, 'Écouter le modèle', '.big'));
    }
    const host = h('div.daw'); card.append(host);
    const pr = PianoRoll(host, { low: e.low || 60, high: e.high || 72, cols: 8, bpm: e.bpm || 110, lengths: e.lengths, length: e.length || (e.lengths ? e.lengths[0] : 1), backing: e.backing, onChange: n => ctx.setReady(n.length > 0) });
    hintHook = e.ear ? () => pr.setGhost([e.target[0]].map(n => ({ l: 1, ...n, l: (e.model[0] || {}).l || 1 }))) : null;
    return {
      destroy: pr.destroy,
      check() {
        const n = pr.notes;
        if (e.check) { const m = e.check(n); return { ok: !m, msg: m }; }
        const has = t => n.some(x => x.p === t.p && x.s === t.s && (!e.checkLength || x.l === t.l));
        const missing = e.target.filter(t => !has(t));
        const extra = n.filter(x => !e.target.some(t => t.p === x.p && t.s === x.s && (!e.checkLength || x.l === t.l)));
        if (!missing.length && !extra.length) return { ok: true };
        const fmt = t => `${noteFr(t.p)} (${noteName(t.p)}) col. ${t.s + 1}${e.checkLength ? `, longueur ${t.l}` : ''}`;
        pr.setGhost(e.target.map(t => ({ l: 1, ...t })));
        return { ok: false, msg: `Attendu : <b>${e.target.map(fmt).join(' · ')}</b><br><span class="muted">Les bonnes notes sont affichées en pointillés.</span>` };
      },
    };
  },

  tempo(card, e, ctx) {
    question(card, e);
    let bpm = e.start || 100;
    const disp = h('div.tempo-big', h('b', bpm), h('small', 'BPM'));
    const pulse = h('div.pulse');
    const slider = h('input.slider', { type: 'range', min: 60, max: 180, value: bpm });
    const minus = h('button.round', '−'), plus = h('button.round', '+');
    const set = v => { bpm = Math.max(60, Math.min(180, v)); slider.value = bpm; disp.firstChild.textContent = bpm; Sound.Transport.owner === 'tempo' && Sound.Transport.setBpm(bpm); ctx.setReady(true); };
    slider.oninput = () => set(+slider.value);
    minus.onclick = () => set(bpm - 1); plus.onclick = () => set(bpm + 1);
    const mine = h('button.spec-btn.big', h('span.ic', '▶'), 'Écouter mon tempo');
    mine.onclick = () => {
      if (Sound.Transport.owner === 'tempo') return Sound.Transport.stop();
      document.querySelectorAll('.spec-btn.on').forEach(x => x.classList.remove('on'));
      mine.classList.add('on'); mine.firstChild.textContent = '■';
      Sound.Transport.start({ bpm, length: 16, owner: 'tempo',
        schedule(s, t) { for (const k in HOUSE) HOUSE[k].includes(s + 1) && Sound.play(k, t); },
        onStep(s) { if (s % 4 === 0) { pulse.classList.remove('beat'); void pulse.offsetWidth; pulse.classList.add('beat'); } },
        onStop() { mine.classList.remove('on'); mine.firstChild.textContent = '▶'; } });
    };
    card.append(h('div.tempo', h('div.tempo-disp', pulse, disp), h('div.tempo-ctl', minus, slider, plus)));
    if (e.reference) card.append(specButton({ type: 'pattern', bpm: e.target, bars: 2, steps: HOUSE }, 'Écouter la référence', '.big.alt'));
    card.append(mine);
    return {
      check() {
        const ok = Math.abs(bpm - e.target) <= e.tol;
        return { ok, msg: ok ? '' : `Il fallait environ <b>${e.target} BPM</b> (tu étais à ${bpm}). ${e.why || ''}` };
      },
    };
  },

  mixer(card, e, ctx) {
    question(card, e);
    const host = h('div.daw'); card.append(host);
    const m = Mixer(host, { channels: e.channels, values: e.values || {}, controls: e.controls || ['vol'], bpm: e.bpm, onChange: () => ctx.setReady(true) });
    setTimeout(() => m.start(), 300);
    return { destroy: m.destroy, check() { const msg = e.check(m.values); return { ok: !msg, msg }; } };
  },

  playlist(card, e, ctx) {
    question(card, e);
    const host = h('div.daw'); card.append(host);
    const p = Playlist(host, { lanes: e.lanes, blocks: e.blocks || {}, bpm: e.bpm, onChange: () => ctx.setReady(true) });
    return { destroy: p.destroy, check() { const msg = e.check(p.blocks); return { ok: !msg, msg }; } };
  },
};

/* ===================== STUDIO (bac à sable) ===================== */
function renderStudio(main) {
  const st = S.studio || { bpm: 130, steps: { kick: [1, 9, 11], snare: [5, 13], hat: [1, 3, 5, 7, 9, 11, 13, 15] }, notes: [{ p: 69, s: 0, l: 2 }, { p: 72, s: 2, l: 2 }, { p: 76, s: 4, l: 3 }], bass: true };
  const persist = () => { S.studio = st; save(); };
  main.append(h('div.studio-head', h('h2', 'Studio libre'), h('p.muted', 'Crée ton propre loop. Tout est sauvegardé automatiquement.')));

  const play = h('button.btn-play.big', h('span.ic', '▶'));
  const bpmVal = h('b', st.bpm);
  const bpm = h('input.slider', { type: 'range', min: 60, max: 180, value: st.bpm, oninput: () => { st.bpm = +bpm.value; bpmVal.textContent = st.bpm; Sound.Transport.setBpm(st.bpm); persist(); } });
  main.append(h('div.studio-bar', play, h('div.studio-bpm', h('small', 'TEMPO'), h('div', bpmVal, ' BPM')), bpm));

  const tabs = h('div.seg.studio-tabs');
  const panel = h('div.daw');
  main.append(tabs, panel);
  let grid = null, roll = null, view = 'rack';

  function show(v) {
    view = v; panel.innerHTML = '';
    [...tabs.children].forEach(c => c.classList.toggle('on', c.dataset.v === v));
    if (v === 'rack') { roll = null; grid = StepGrid(panel, { rows: ['kick', 'snare', 'clap', 'hat', 'openhat', 'rim', 'shaker'], pattern: st.steps, bpm: st.bpm, toolbar: false, onChange: p => { st.steps = p; persist(); } }); }
    else { grid = null; roll = PianoRoll(panel, { low: 57, high: 76, cols: 8, notes: st.notes, lengths: [1, 2, 4], toolbar: false, onChange: n => { st.notes = n; persist(); } }); }
  }
  [['rack', '🥁 Channel Rack'], ['roll', '🎹 Piano Roll']].forEach(([v, l]) => tabs.append(h('button', { 'data-v': v, onclick: () => show(v) }, l)));
  show('rack');

  play.onclick = () => {
    if (Sound.Transport.owner === 'studio') return Sound.Transport.stop();
    play.classList.add('on'); play.firstChild.textContent = '■';
    Sound.Transport.start({ bpm: st.bpm, length: 16, owner: 'studio',
      schedule(s, t, d) {
        for (const k in st.steps) st.steps[k].includes(s + 1) && Sound.play(k, t);
        if (s % 2 === 0) st.notes.forEach(n => n.s === s / 2 && Sound.play('synth', t, { note: n.p, dur: n.l * 2 * d * 0.95 }));
      },
      onStep(s) { grid && grid.highlight(s); roll && roll.showHead(s / 2); },
      onStop() { play.classList.remove('on'); play.firstChild.textContent = '▶'; grid && grid.highlight(null); roll && roll.showHead(null); } });
  };
  main.append(h('div.studio-actions',
    h('button.btn.ghost', { onclick: () => { st.steps = {}; st.notes = []; persist(); show(view); toast('Projet vidé'); } }, '🗑️ Tout effacer'),
    h('button.btn.ghost', { onclick: () => { st.steps = { kick: [1, 5, 9, 13], clap: [5, 13], openhat: [3, 7, 11, 15], shaker: [2, 4, 6, 8, 10, 12, 14, 16] }; st.bpm = 124; bpm.value = 124; bpmVal.textContent = 124; persist(); show(view); toast('Preset house chargé'); } }, '🏠 Preset house'),
    h('button.btn.ghost', { onclick: () => { st.steps = { kick: [1, 4, 11], snare: [9], hat: [1, 3, 5, 7, 9, 11, 13, 14, 15, 16], openhat: [] }; st.bpm = 140; bpm.value = 140; bpmVal.textContent = 140; persist(); show(view); toast('Preset trap chargé'); } }, '🔥 Preset trap')));
}

/* ===================== PROFIL ===================== */
function renderProfile(main) {
  const doneN = ALL_LESSONS.filter(l => isDone(l.id)).length;
  main.append(h('div.profile-head', mascot('happy', 90), h('div', h('h2', 'Ton profil'), h('p.muted', `${doneN} / ${ALL_LESSONS.length} leçons terminées`))));
  main.append(h('div.stat-grid',
    h('div.sc', h('span', '🔥'), h('b', S.streak), h('small', 'Série actuelle')),
    h('div.sc', h('span', '🏅'), h('b', S.bestStreak), h('small', 'Meilleure série')),
    h('div.sc', h('span', '⚡'), h('b', S.xp), h('small', 'XP total')),
    h('div.sc', h('span', '👑'), h('b', Object.keys(S.perfect).length), h('small', 'Leçons parfaites'))));
  // 7 derniers jours
  const week = h('div.week');
  const DN = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 864e5), k = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`, v = S.days[k] || 0;
    week.append(h('div.wd', h('div.wbar', h('i', { style: { height: Math.min(100, v / Math.max(S.goal, 1) * 100) + '%' } })), h('small', DN[d.getDay()])));
  }
  main.append(h('h3', 'Cette semaine'), week);
  main.append(h('h3', 'Badges'), h('div.badges', BADGES.map(b => h('div.badge' + (S.badges.includes(b.id) ? '.on' : ''), h('span', b.icon), h('b', b.name), h('small', b.desc)))));
  const soundBtn = h('button.btn.ghost', S.sound ? '🔊 Son activé' : '🔇 Son coupé');
  soundBtn.onclick = () => { S.sound = !S.sound; Sound.enabled = S.sound; save(); soundBtn.textContent = S.sound ? '🔊 Son activé' : '🔇 Son coupé'; };
  const goalSel = h('div.seg', [10, 20, 30, 50].map(x => h('button' + (S.goal === x ? '.on' : ''), { onclick: () => { S.goal = x; save(); go('home'); } }, `${x} XP`)));
  const testBtn = h('button.btn.ghost', { onclick: () => {
    Sound.unlock(); Sound.ui('win');
    setTimeout(() => toast(Sound.state === 'running' ? 'Audio OK 🎵 Si tu n’entends rien, monte le volume Multimédia du téléphone.' : `Audio bloqué (${Sound.state}). Touche encore une fois le bouton.`), 300);
  } }, '🎵 Tester le son');
  const heartBtn = h('button.btn.ghost', infHearts() ? '♾️ Cœurs infinis : activés' : '❤️ Cœurs infinis : désactivés');
  heartBtn.onclick = () => { S.infiniteHearts = !infHearts(); if (!S.infiniteHearts) { S.hearts = MAX_HEARTS; S.heartsAt = Date.now(); } save(); go('home'); };
  main.append(h('h3', 'Réglages'), h('div.settings', h('div.set-row', h('span', 'Objectif quotidien'), goalSel), heartBtn, soundBtn, testBtn,
    h('button.btn.text.danger', { onclick: () => { if (confirm('Effacer toute ta progression ?')) { localStorage.removeItem(STORE); location.reload(); } } }, 'Réinitialiser la progression')));
  main.append(h('p.disclaimer', 'BeatPath est une app d’apprentissage indépendante, non affiliée à Image-Line. FL Studio est une marque déposée d’Image-Line Software.'));
}

/* ===================== DÉMARRAGE ===================== */
document.addEventListener('visibilitychange', () => { if (document.hidden) Sound.Transport.stop(); });
history.replaceState({ s: 'home' }, '');
setInterval(() => { if (screen === 'home') { const before = S.hearts; regenHearts(); if (S.hearts !== before) { const b = document.querySelector('.top .hearts b'); b && (b.textContent = S.hearts); } } }, 30000);
go('home');
