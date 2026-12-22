// node tests/navigateur.js [dossier de captures] — parcours complet dans Chromium, avec un faux Claude
const { chromium } = require('playwright'), http = require('http'), fs = require('fs'), path = require('path'), assert = require('assert');
const out = process.argv[2] || require('os').tmpdir(), root = path.join(__dirname, '..');
const srv = http.createServer((q, r) => { const f = path.join(root, q.url === '/' ? 'index.html' : q.url.slice(1).split('?')[0]); fs.readFile(f, (e, d) => { r.writeHead(e ? 404 : 200, { 'content-type': { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' }[path.extname(f)] || 'text/plain' }); r.end(d); }); });
const faux = () => {
  crypto.getRandomValues = a => { a[0] = 12; return a; }; // même partie à chaque test
  const store = JSON.parse(sessionStorage.db || '{}'); let casse = 0; window.casser = n => casse = n;
  const json = async p => {
    if (casse-- > 0) throw { code: 'upstream_error' };
    if (p.startsWith('Tu joues')) { const m = p.match(/POSSIBLES MAINTENANT : (.*?)\. N'en/s)[1], bon = ['accord', 'rdv', 'devis', 'payant', 'apaise', 'paiement', 'reco'].find(x => m.includes('"' + x + '"')); return { replique: 'D\'accord <b>je vois</b>, et concrètement ?', humeur: 'interesse', d_confiance: 12, d_interet: 13, d_patience: -2, probleme_revele: true, engagement: bon || null, prix_annonce: null, promesse: null, fin: !!bon }; }
    if (p.includes('Tu débriefes')) return { citation: 'comment vous faites', pourquoi: 'Question ouverte.', ameliorer: 'Reformule avant de proposer.', reformulation: 'Si je comprends bien, vous perdez des appels ?', pensee: 'On m\'écoute, ça change.', part_de_chance: 'C\'est surtout toi.', notes: { ecoute: { n: 4, preuve: 'Une question ouverte.' }, clarte: { n: 3, preuve: 'Phrase courte.' }, prix: { n: null, preuve: '' } } };
    if (p.includes('e-mail de prospection')) return { note: 4, conseil: 'Raccourcis la fin.', resume: 'Propose un appel.', si_oui: 'Appelez-moi.', si_non: 'Non merci.' };
    if (p.includes('exercice court')) return { n: 3, bien: 'Clair.', ameliorer: 'Pose une question.', exemple: 'Et vous faites comment ?' };
    return { seg: ['club de sport', 'école', 'librairie', 'mairie'], probs: ['perd du temps', 'a été déçu', 'repousse depuis des mois'] };
  };
  const doc = k => ({ get: async () => ({ exists: k in store, data: () => store[k], metadata: { fromCache: false } }), set: async d => { store[k] = JSON.parse(JSON.stringify(d)); sessionStorage.db = JSON.stringify(store); } });
  const vt = [], vd = []; let partiel, final;
  const caps = { sample: Object.assign(async () => { }, { json }), db: { doc }, user: { id: async () => 'u1' }, tts: { speak: async t => { (window.lu = window.lu || []).push(t); vt.forEach(f => f({ state: 'speaking' })); setTimeout(() => vt.forEach(f => f({ state: 'idle' })), 30); }, stop: async () => { }, onState: f => vt.push(f), soundButton: async () => false },
    dictation: { start: async () => { if (window.refus) throw { code: 'not_granted' }; vd.forEach(f => f({ state: 'listening' })); setTimeout(() => partiel({ text: 'bonjour comment' }), 20); }, stop: async () => { final({ text: ' bonjour comment vous faites aujourd\'hui' }); vd.forEach(f => f({ state: 'idle', reason: 'stopped' })); }, onPartial: f => partiel = f, onFinal: f => final = f, onState: f => vd.push(f) } };
  window.claude = { use: async n => caps[n] || null };
};
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = 'http://localhost:' + srv.address().port + '/', b = await chromium.launch();
  const joue = async (nom, opt) => {
    const ctx = await b.newContext({ reducedMotion: 'reduce', ...opt }), p = await ctx.newPage(), errs = []; p.setDefaultTimeout(4000); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !/fonts|ERR_|Failed to load/.test(m.text()) && errs.push(m.text()));
    await p.route(/googleapis|gstatic/, r => r.abort()); await p.addInitScript(faux); await p.goto(url);
    const shot = async n => { const w = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth); assert(w <= 0, `${nom}/${n} déborde de ${w}px`); await p.screenshot({ path: `${out}/${nom}-${n}.png` }); };
    const a = s => p.locator(`[data-a^="${s}"]:not([disabled])`).first(), va = async s => { await a(s).click(); }, y = async s => (await a(s).count()) > 0;
    const chez = async () => { for (let i = 0; i < 3 && !(await p.locator('.bois').count()); i++) { if (await y('vue:bureau')) await va('vue:bureau'); else if (await y('vue:')) await va('vue:'); } };
    const etat = () => p.evaluate(() => JSON.parse(JSON.parse(localStorage['premier-client-1']).json));
    const parle = async () => { for (let i = 0; i < 12; i++) { await p.waitForSelector('#dire,[data-a=finir],#app main'); if (await y('finir')) { await va('finir'); break; } if (!(await p.locator('#dire').count())) break; const n = await p.locator('.bu').count(); await p.fill('#dire', 'Bonjour, comment vous faites aujourd\'hui ?'); await p.click('#benv'); await p.waitForFunction(n => document.querySelectorAll('.bu:not(#pense):not(#envoi)').length >= n + 2, n); } await p.waitForSelector('.cle blockquote'); };
    await shot('titre'); await va('vue:creer'); await p.fill('#n-nom', 'Alex'); await shot('creer'); await p.click('#f-creer .p'); await p.waitForSelector('.bois'); await shot('bureau'); await va('vue:reglages'); await va('muet'); await chez();
    await va('tuto'); await p.waitForSelector('#dire'); await shot('conv');
    await p.evaluate(() => casser(1)); await p.fill('#dire', 'Texte à garder'); await p.click('#benv'); await p.waitForSelector('[data-a=renvoyer]'); assert.equal(await p.inputValue('#dire'), 'Texte à garder'); // panne : rien n'est perdu
    assert.equal(await p.locator('.bu').count(), 1); // voix : la réplique est lue, on parle, on finit, ça part
    assert((await p.evaluate(() => lu)).some(x => x.startsWith('Allô oui, Karim'))); await p.fill('#dire', ''); await p.click('#bmic'); await p.waitForFunction(() => document.querySelector('#dire').value === 'bonjour comment'); assert.equal(await p.innerText('#bmic'), 'J\'ai fini'); await shot('micro');
    await p.click('#bann'); await p.waitForFunction(() => document.querySelector('#bmic').textContent === 'Parler' && !document.querySelector('#dire').value);
    const l0 = await p.evaluate(() => lu.length); await p.click('#bmic'); await p.click('#bmic'); await p.waitForFunction(() => document.querySelectorAll('.bu:not(#pense):not(#envoi)').length === 3); assert.equal(await p.locator('.bu.moi').innerText(), 'bonjour comment vous faites aujourd\'hui'); assert.equal(await p.evaluate(() => lu.length), l0 + 1);
    await p.evaluate(() => refus = 1); await p.click('#bmic'); await p.waitForFunction(() => !document.querySelector('#bmic')); // micro refusé : le clavier reste
    await parle(); assert.equal(await p.locator('blockquote b').count(), 0); await shot('debrief');
    await va('rejouer'); await p.waitForSelector('#dire'); await va('raccrocher'); await p.waitForSelector('.res'); await va('vue:bureau');
    const vus = new Set(); let jours = 0;
    for (let i = 0; i < 900 && !(vus.has('payee') && (vus.has('extra') || jours > 14)); i++) {
      const S = await etat(); if (S.fini) break; if (S.fac.some(f => f.st === 'payee')) vus.add('payee');
      await chez(); 
      const l = await p.locator('main .ligne[data-a]').evaluateAll(l => l.map(x => x.dataset.a)); let ok = 0;
      for (const x of l) {
        const [k, id] = x.split(':'); if (k === 'tuto') continue;
        if (k === 'rdv' || k === 'todo') { if (S.time < 75 || S.nrj < 14 || k === 'todo' && S.pros[id].appelJ === S.day) continue; if (k === 'todo') vus.add('extra'); await va(x); await p.waitForTimeout(40); if (await p.locator('#dire').count()) await parle(); ok = 1; break; }
        if (k === 'devis' && S.time >= 45 && S.nrj >= 8) { await va(x); await p.fill('#q-fait', 'Je réponds aux appels manqués et j\'envoie un résumé.'); await p.fill('#q-exclu', 'Toute autre demande.'); await p.fill('#q-prix', '150'); await p.selectOption('#q-ac', '30'); await p.selectOption('#q-paie', '0'); if (!vus.has('devis')) await shot('devis'); vus.add('devis'); await p.click('#f-devis .p'); ok = 1; break; }
        if (k === 'facture' && S.time >= 20 && S.nrj >= 4) { await va(x); for (const c of ['id', 'client', 'num', 'date', 'detail', 'tva', 'echeance', 'penalites']) await p.check('#k-' + c); if (!vus.has('fac')) await shot('facture'); vus.add('fac'); await p.click('#f-facture .p'); await p.waitForSelector('.cle'); ok = 1; break; }
        if (k === 'travail' && S.time >= 60 && S.nrj >= 8) { await va(x); ok = 1; break; }
        if (k === 'fiche') { await va(x); if (!vus.has('fiche')) await shot('fiche'); vus.add('fiche'); if (await y('nego')) { await va('nego'); await p.waitForTimeout(40); if (await p.locator('#dire').count()) await parle(); ok = 1; break; } await chez(); }
        if (k === 'chercher' && S.time >= 45 && S.nrj >= 6) { await va(x); ok = 1; break; }
        if (k === 'vue' && S.time >= 20 && S.nrj >= 7) { const q = S.pros.find(q => ['repere', 'contact'].includes(q.st) && q.appelJ !== S.day); if (!q) continue; await va('vue:tel'); await va('fiche:' + q.id); await va('appel'); await p.waitForTimeout(40); if (await p.locator('#dire').count()) await parle(); ok = 1; break; }
      }
      if (!ok) { await p.evaluate(() => scrollTo(0, 0)); await chez(); await va('dormir'); await p.waitForTimeout(60); jours++; }
    }
    const S = await etat(); assert(vus.has('payee'), 'jamais payé'); console.log(nom, 'jour', S.day, 'signés', S.stats.signes, 'compte', Math.round(S.cash), 'vus', [...vus].join(' '));
    await chez(); await shot('bureau2'); for (const n of ['carnet', 'agenda', 'banque', 'marche', 'entrainement', 'mails', 'reglages']) { await va('vue:' + n); await shot(n); if (n === 'entrainement') { await va('exo:prix'); await p.fill('#x-rep', '190 euros par mois.'); await p.click('#f-exo .p'); await p.waitForSelector('.cle'); await shot('exo'); await va('vue:entrainement'); await p.fill('#mi-0', 'J\'ai parlé à ma voisine.'); await p.locator('[data-m="0"] button').click(); } await chez(); }
    await p.waitForTimeout(1100); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForSelector('[data-a=continuer]'); await va('continuer'); assert.equal((await p.locator('.barre').innerText()).includes('jour ' + S.day), true); // reprise depuis le compte
    for (let i = 0; i < 95; i++) { if (await y('vue:bilan')) break; if (await y('dormir')) { await va('dormir'); await p.waitForTimeout(15); } } await va('vue:bilan'); await shot('bilan');
    assert.deepEqual(errs, []); await ctx.close();
  };
  try { const R = await Promise.allSettled([joue('ordi', { viewport: { width: 1280, height: 800 } }), joue('tel', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 }), joue('nuit', { viewport: { width: 720, height: 860 }, colorScheme: 'dark' })]); R.forEach(r => r.reason && console.log('ÉCHEC', r.reason.stack || r.reason)); if (R.every(r => !r.reason)) console.log('Navigateur : OK'); } finally { await b.close(); srv.close(); }
})();
