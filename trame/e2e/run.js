// Parcours complet dans un navigateur mobile. Usage : ./build-ui.sh --dev && node e2e/run.js
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os'), assert = require('assert');
const DIST = path.join(__dirname, '..', 'dist');
const TYPES = { html: 'text/html', js: 'text/javascript', css: 'text/css', wasm: 'application/wasm', woff2: 'font/woff2' };

(async () => {
  const srv = http.createServer((q, r) => {
    const f = path.join(DIST, q.url === '/' ? 'index.html' : path.normalize(q.url.split('?')[0]));
    if (!fs.existsSync(f)) return r.writeHead(404).end();
    r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || '' });
    fs.createReadStream(f).pipe(r);
  });
  await new Promise(r => srv.listen(0, r));
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 400, height: 820 }, hasTouch: true, isMobile: true, acceptDownloads: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(5000);
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && errors.push(m.text()));
  const back = () => p.click('.bar [aria-label=Retour]');
  const tab = t => p.click(`.tabs >> text=${t}`);
  const saved = () => p.waitForTimeout(900);
  const strokes = () => p.locator('.canvas svg > g > g:nth-child(2) > g').count();
  const drag = async (x1, y1, x2, y2) => {
    await p.mouse.move(x1, y1); await p.mouse.down();
    await p.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 5 }); await p.mouse.move(x2, y2, { steps: 5 });
    await p.mouse.up();
  };
  const steps = {
    async 'créer un projet structuré'() {
      await p.goto(`http://localhost:${srv.address().port}/`);
      await p.click('text=Nouveau projet');
      await p.fill('#new-title', 'Les Îles du ciel');
      await p.click('.sheet .chip:has-text("Jeu")');
      await p.click('text=Créer le projet');
      await p.waitForSelector('.hero');
      assert.equal(await p.inputValue('#title'), 'Les Îles du ciel');
      await p.fill('#c-pitch', 'Un facteur livre des lettres entre des îles volantes.');
    },
    async 'noter une idée et en faire une fiche'() {
      await p.click('.tabs .quick');
      await p.fill('#quick-idea', 'Une baleine qui sert de bateau');
      await p.click('text=Garder cette idée');
      await p.click('.idea');
      await p.click('.sheet .chip:has-text("Créature")');
      await p.fill('#card-name', 'Ondine');
      assert.equal(await p.inputValue('#notes'), 'Une baleine qui sert de bateau');
    },
    async 'relier deux fiches, en créant la seconde'() {
      await p.click('text=Relier à une autre fiche');
      await p.fill('#bond', 'transporte');
      await p.fill('#pick', 'Tim');
      await p.click('text=Créer le personnage');
      await p.click('.rows .row:has-text("Tim") button >> nth=0');
      await p.waitForSelector('text=transporte cette fiche');
      assert.equal(await p.inputValue('#card-name'), 'Tim');
      await back(); await back();
    },
    async 'écrire, insérer une fiche, retrouver la citation'() {
      await tab('Récit');
      assert.equal(await p.locator('.scene').count(), 8);
      await p.click('.scene button >> nth=0');
      await p.locator('#scene-body').pressSequentially('Bonjour ');
      await p.click('.keys >> text=Fiche');
      await p.click('.sheet .row:has-text("Ondine")');
      assert.equal(await p.inputValue('#scene-body'), 'Bonjour Ondine');
      await p.waitForSelector('.write .chip:has-text("Ondine")');
      await p.waitForSelector('text=2 mots');
      await p.click('.status');
      await back();
      await p.waitForSelector('.scene >> nth=0 >> text=Brouillon');
    },
    async 'déplacer une scène au doigt'() {
      const g = await p.locator('.grip').nth(0).boundingBox(), t = await p.locator('.scene').nth(3).boundingBox();
      await drag(g.x + 20, g.y + 20, g.x + 20, t.y + 8);
      const titles = await p.locator('.scene b').allTextContents();
      assert.deepEqual(titles.slice(0, 3), ['Premier défi', 'Nouvelle mécanique', 'Tutoriel']);
    },
    async 'supprimer puis annuler'() {
      await p.click('.scene button >> nth=1');
      await p.click('[aria-label=Options]');
      await p.click('text=Mettre à la corbeille');
      await p.waitForFunction(() => document.querySelectorAll('.scene').length === 7);
      await p.click('.toast >> text=Annuler');
      await p.waitForFunction(() => document.querySelectorAll('.scene').length === 8);
    },
    async 'dessiner, gommer, annuler, zoomer'() {
      await tab('Planches');
      await p.click('text=Page blanche');
      await drag(80, 200, 300, 260); await drag(80, 400, 300, 420);
      assert.equal(await strokes(), 2);
      await p.click('[aria-label=Gomme]');
      await drag(190, 210, 190, 250);
      assert.equal(await strokes(), 1);
      await p.click('[aria-label=Annuler]');
      assert.equal(await strokes(), 2);
      await p.click('[aria-label=Rétablir]');
      assert.equal(await strokes(), 1);
      // Deux doigts pendant qu'on dessine : zoom, et aucun trait ajouté.
      await p.click('[aria-label=Stylo]');
      const cdp = await ctx.newCDPSession(p);
      const touch = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
      await touch('touchStart', [150, 300]); await touch('touchStart', [150, 300], [250, 300]);
      await touch('touchMove', [100, 300], [300, 300]); await touch('touchEnd');
      const tr = await p.getAttribute('.canvas svg > g', 'transform');
      assert.ok(Math.abs(+tr.match(/scale\((.*)\)/)[1] - 2) < 0.05, tr);
      assert.equal(await strokes(), 1);
      await p.click('[aria-label=Options]'); await p.click('text=Tout voir');
    },
    async 'schéma : poser, relier, déplacer'() {
      const add = async name => { await p.click('[aria-label="Ajouter un élément"]'); await p.click('.sheet >> text=Fiche'); await p.click(`.sheet .row:has-text("${name}")`); };
      const nodes = () => p.locator('.canvas svg > g > g:nth-child(1)');
      await add('Ondine');
      const box = async t => { const b = await nodes().locator(`text=${t}`).boundingBox(); return [b.x + 5, b.y + 5]; };
      let [x, y] = await box('Ondine');
      await drag(x, y, x, y + 160);
      const [, y2] = await box('Ondine');
      assert.ok(Math.abs(y2 - y - 160) < 4, `${y} → ${y2}`);
      await add('Tim');
      assert.match(await nodes().innerHTML(), /transporte/);
      await p.click('[aria-label=Flèche]');
      const [a, b] = [await box('Tim'), await box('Ondine')];
      await drag(...a, ...b);
      await p.fill('#node-text', 'monte sur');
      await p.click('.sheet [aria-label=Fermer]');
      assert.match(await nodes().innerHTML(), /monte sur/);
      // Clavier : supprimer la flèche choisie, puis annuler et rétablir.
      const arrow = async () => /monte sur/.test(await nodes().innerHTML());
      await p.keyboard.press('Delete'); assert.equal(await arrow(), false);
      await p.keyboard.press('Control+z'); assert.equal(await arrow(), true);
      await p.keyboard.press('Control+y'); assert.equal(await arrow(), false);
      await back();
    },
    async 'image réduite et affichée'() {
      await tab('Univers');
      await p.click('.card:has-text("Ondine")');
      const png = await p.evaluate(() => { const c = document.createElement('canvas'); c.width = 3000; c.height = 1500; c.getContext('2d').fillRect(0, 0, 900, 900); return c.toDataURL(); });
      await p.setInputFiles('.face input', { name: 'a.png', mimeType: 'image/png', buffer: Buffer.from(png.split(',')[1], 'base64') });
      await p.waitForFunction(() => document.querySelector('.face img')?.naturalWidth === 1280);
      await back();
    },
    async 'zones floues : répondre, déléguer, garder le mystère'() {
      await tab('Concept');
      await p.click('text=Y réfléchir');
      const q1 = await p.textContent('.gap h2');
      await p.fill('#gap', 'Apprendre à laisser partir');
      await p.click('text=Garder ma réponse');
      const q2 = await p.textContent('.gap h2');
      assert.notEqual(q1, q2);
      await p.click("text=C'est un mystère");
      const q3 = await p.textContent('.gap h2');
      await p.click("text=L'IA décide");
      assert.equal(await p.locator('.rows .row').count(), 2);
      await back();
      await p.click(".ask >> text=Avec l'IA");
      await p.fill('#ask', 'Une île volante dans Blender');
      await p.click('.chip:has-text("Fidèle")');
      await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
      await p.click('text=Copier le dossier');
      const md = await p.evaluate(() => navigator.clipboard.readText());
      for (const x of ['Une île volante dans Blender', 'Degré général : Fidèle', 'Apprendre à laisser partir', q2, q3]) assert.ok(md.includes(x), x);
      assert.ok(md.indexOf(q2) < md.indexOf('À toi de décider') && md.indexOf('À toi de décider') < md.indexOf(q3));
      await back();
    },
    async "proposition de l'IA : gardée avec sa mention"() {
      // Même format que ce qu'écrit le connecteur Claude.
      await p.evaluate(() => new Promise((ok, no) => {
        const pid = location.hash.split('-')[1];
        const r = indexedDB.open('trame');
        r.onsuccess = () => {
          const t = r.result.transaction('kv', 'readwrite');
          t.objectStore('kv').put(JSON.stringify({ id: 'x1', title: 'Voile', text: 'La baleine porte une voile' }), `r/${pid}/x1`);
          t.oncomplete = () => { r.result.close(); ok(); }; t.onerror = no;
        };
      }));
      await p.click(".ask >> text=Avec l'IA");
      await p.click('.proposals >> text=Garder');
      await p.waitForFunction(() => !document.querySelector('.proposals'));
      await back();
      await p.waitForSelector(".idea:has-text(\"Proposé par l'IA (Voile) : La baleine\")");
      await tab('Univers');
    },
    async 'tout est encore là après fermeture'() {
      await saved();
      await p.reload();
      await p.waitForFunction(() => document.querySelector('.card img')?.naturalWidth === 1280);
      await tab('Récit');
      assert.equal(await p.locator('.scene').count(), 8);
      await p.click('[aria-label=Chercher]');
      await p.fill('#search', 'ILES volantes');
      await p.waitForSelector('.row:has-text("îles volantes")');
      await back();
    },
    async 'sauvegarde exportée puis réimportée'() {
      await p.click('[aria-label="Options du projet"]');
      await p.click('text=Exporter et sauvegarder');
      const [d] = await Promise.all([p.waitForEvent('download'), p.click('.export >> nth=0 >> text=Enregistrer')]);
      assert.equal(d.suggestedFilename(), 'Les-Iles-du-ciel.trame.json');
      const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'trame-')), 'x.json');
      await d.saveAs(f);
      await p.click('.sheet [aria-label=Fermer]');
      await p.click('[aria-label="Tous les projets"]');
      await p.waitForSelector('.cover');
      const n = await p.locator('.cover').count();
      // Même projet : remplacer ne crée pas de doublon, garder les deux en crée un.
      await p.setInputFiles('.brand input', f);
      await p.click('text=Remplacer par la sauvegarde');
      await p.waitForSelector('.hero');
      await p.click('[aria-label="Tous les projets"]');
      assert.equal(await p.locator('.cover').count(), n);
      await p.setInputFiles('.brand input', f);
      await p.click('text=Garder les deux');
      await p.waitForSelector('.hero');
      await tab('Univers');
      await p.waitForFunction(() => document.querySelector('.card img')?.naturalWidth === 1280);
      await p.click('[aria-label="Tous les projets"]');
      await p.waitForFunction(k => document.querySelectorAll('.cover').length === k, n + 1);
    },
    async 'supprimer un projet'() {
      const n = await p.locator('.cover').count();
      await p.click('.cover >> nth=0');
      await p.click('[aria-label="Options du projet"]');
      await p.click('text=Supprimer le projet');
      await p.click('text=Toucher encore');
      await p.waitForFunction(k => document.querySelectorAll('.cover').length === k, n - 1);
      await p.reload();
      await p.waitForFunction(k => document.querySelectorAll('.cover').length === k, n - 1);
    },
  };
  let failed = false;
  for (const [name, f] of Object.entries(steps)) {
    try { await f(); assert.deepEqual(errors, []); console.log('ok   ', name); }
    catch (e) {
      failed = true;
      console.log('ÉCHEC', name, '\n', String(e.stack).slice(0, 900), errors.map(e => e.slice(0, 800)));
      if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT });
      break;
    }
  }
  await browser.close(); srv.close();
  process.exit(failed ? 1 : 0);
})();
