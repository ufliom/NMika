// Moteur de Rayon : aucune dépendance, utilisable dans la page et dans Node.
// Plan simplifié : des allées parallèles, reliées par un couloir devant (t=0)
// et un couloir au fond (t=1). Une position est { a: numéro d'allée, t: profondeur }.
(function (root) {
  const PITCH = 4, DEPTH = 24; // proportions du plan, pas des mesures réelles

  const norm = s => String(s).toLowerCase().replace(/œ/g, 'oe').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const stem = w => (w.length > 3 ? w.replace(/(eaux|aux)$/, 'au').replace(/[sx]$/, '') : w);
  const STOP = new Set(['de', 'du', 'des', 'la', 'le', 'les', 'et', 'en', 'au', 'aux', 'a', 'd', 'l', 'un', 'une', 'pour', 'sans', 'avec']);
  const words = s => norm(s).split(/[^a-z0-9]+/).filter(w => w && !STOP.has(w)).map(stem);

  // mots qui nomment un rayon | produits qu'on y trouve
  const LEXICON = [
    'fruit, legume, primeur | pomme, banane, orange, citron, poire, fraise, raisin, tomate, salade, carotte, courgette, oignon, ail, avocat, pomme de terre, concombre, poivron, champignon',
    'boulangerie, pain, viennoiserie | baguette, croissant, brioche, pain de mie',
    'boucherie, viande, volaille | poulet, steak, boeuf, porc, dinde, saucisse, viande hachee',
    'poissonnerie, poisson | saumon, cabillaud, crevette, moule',
    'charcuterie, traiteur | jambon, saucisson, lardon, pate en croute, houmous',
    'fromage, cremerie | camembert, comte, emmental, mozzarella, chevre, parmesan, fromage rape',
    'lait, yaourt, oeuf, beurre, frais | creme, creme fraiche, yaourt, dessert lacte, margarine',
    'pate, riz, feculent | spaghetti, coquillette, macaroni, semoule, quinoa, lentille',
    'sauce, conserve, epice, condiment, huile | ketchup, moutarde, mayonnaise, sauce tomate, thon, sel, poivre, vinaigre, mais, huile d olive',
    'petit dejeuner, cafe, the, cereale | cereales, confiture, miel, chocolat en poudre, pate a tartiner, capsule',
    'biscuit, gateau, confiserie, bonbon, chocolat | cookie, tablette de chocolat, madeleine',
    'farine, sucre, patisserie | levure, sucre vanille, preparation gateau',
    'aperitif, chips | cacahuete, olive, cracker, noix de cajou',
    'boisson, eau, soda, jus | eau, cola, limonade, jus d orange, sirop',
    'vin, biere, alcool, cave | cidre, champagne',
    'surgele, glace | frite, pizza surgelee, glace, sorbet',
    'hygiene, beaute, parfumerie | shampoing, savon, dentifrice, deodorant, gel douche, coton, rasoir',
    'entretien, menage, lessive, papier | lessive, eponge, liquide vaisselle, papier toilette, essuie tout, sac poubelle, javel',
    'bebe | couche, petit pot, lait infantile, lingette',
    'animaux, animalerie | croquette, litiere, patee',
    'papeterie, maison, bazar | cahier, stylo, pile, ampoule, bougie',
  ].map(l => { const [h, p] = l.split('|'); return { heads: words(h), products: p.split(',').map(words) }; });

  // Retrouve le rayon d'un article ; null si on ne sait pas (on ne devine pas).
  function findSection(item, sections) {
    const w = words(item);
    if (!w.length) return null;
    const has = (list, x) => list.includes(x);
    let best = null, top = 0;
    const consider = (s, score) => { if (score > top) { top = score; best = s; } };
    const names = sections.map(s => ({ s, w: words(s.name) }));
    for (const g of LEXICON) {
      let score = 0;
      for (const p of g.products) if (p.length && p.every(x => has(w, x))) score = Math.max(score, 10 * p.length + (w[0] === p[0] ? 2 : 0));
      if (!score && g.heads.some(h => has(w, h))) score = has(g.heads, w[0]) ? 9 : 4;
      if (score) for (const n of names) {
        const common = n.w.filter(x => has(g.heads, x)).length;
        if (common) consider(n.s, score + common / 10 + (n.w.some(x => has(w, x)) ? 3 : 0));
      }
    }
    // le nom du rayon lui-même : « riz » dans « Pâtes, riz »
    for (const n of names) {
      const common = n.w.filter(x => has(w, x)).length;
      if (common) consider(n.s, (has(n.w, w[0]) ? 11 : 5) + common / 10);
    }
    return best;
  }

  // Texte « une allée par ligne, rayons séparés par des virgules » <-> rayons placés
  function parseMap(text) {
    const lines = String(text).split('\n').map(l => l.replace(/^\s*(all[ée]e\s*)?\d+\s*[:.)-]\s*/i, '').split(/[,;]/).map(x => x.trim()).filter(Boolean)).filter(l => l.length);
    const sections = [];
    lines.forEach((l, a) => l.forEach((name, i) => sections.push({ id: a + '-' + i, name, a, t: (i + 0.5) / l.length })));
    return { aisles: lines.length, sections };
  }
  const mapText = store => Array.from({ length: store.aisles }, (_, a) => store.sections.filter(s => s.a === a).map(s => s.name).join(', ')).join('\n');

  const dist = (p, q) => p.a === q.a ? Math.abs(p.t - q.t) * DEPTH
    : Math.abs(p.a - q.a) * PITCH + Math.min(p.t + q.t, 2 - p.t - q.t) * DEPTH;

  function legs(p, q) {
    if (p.a === q.a) return [p, q];
    const e = p.t + q.t <= 2 - p.t - q.t ? 0 : 1;
    return [p, { a: p.a, t: e }, { a: q.a, t: e }, q];
  }

  const length = (start, order, end) => [...order, end].reduce((s, p) => [s[0] + dist(s[1], p), p], [0, start])[0];

  // Ordre de passage : exact jusqu'à 11 arrêts, sinon plus proche voisin puis 2-opt.
  function solve(start, stops, end) {
    const n = stops.length;
    if (n < 2) return stops.slice();
    if (n <= 11) {
      const F = 1 << n, cost = new Float64Array(F * n).fill(Infinity), prev = new Int8Array(F * n).fill(-1);
      const d = stops.map(p => stops.map(q => dist(p, q)));
      for (let i = 0; i < n; i++) cost[(1 << i) * n + i] = dist(start, stops[i]);
      for (let m = 1; m < F; m++) for (let i = 0; i < n; i++) {
        const c = cost[m * n + i];
        if (c === Infinity) continue;
        for (let j = 0; j < n; j++) if (!(m & (1 << j))) {
          const k = (m | (1 << j)) * n + j;
          if (c + d[i][j] < cost[k]) { cost[k] = c + d[i][j]; prev[k] = i; }
        }
      }
      let m = F - 1, i = 0, best = Infinity;
      for (let j = 0; j < n; j++) { const c = cost[m * n + j] + dist(stops[j], end); if (c < best) { best = c; i = j; } }
      const out = [];
      while (i >= 0) { out.unshift(stops[i]); const p = prev[m * n + i]; m ^= 1 << i; i = p; }
      return out;
    }
    const left = stops.slice(); let out = [], cur = start;
    while (left.length) {
      let b = 0;
      left.forEach((s, i) => { if (dist(cur, s) < dist(cur, left[b])) b = i; });
      cur = left.splice(b, 1)[0]; out.push(cur);
    }
    for (let again = true; again;) {
      again = false;
      for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++) {
        const t = [...out.slice(0, i), ...out.slice(i, j + 1).reverse(), ...out.slice(j + 1)];
        if (length(start, t, end) < length(start, out, end) - 1e-9) { out = t; again = true; }
      }
    }
    return out;
  }

  function meters(p, q) {
    const r = Math.PI / 180, x = Math.sin((q.lat - p.lat) * r / 2), y = Math.sin((q.lon - p.lon) * r / 2);
    return 12742000 * Math.asin(Math.sqrt(x * x + Math.cos(p.lat * r) * Math.cos(q.lat * r) * y * y));
  }

  // Dans quel magasin est-on ? « sure » seulement si un seul est plausible.
  function detect(pos, stores) {
    const margin = Math.min(pos.accuracy || 20, 100);
    const near = stores.map(s => ({ store: s, d: meters(pos, s) })).filter(x => x.d <= (x.store.radius || 40) + margin).sort((a, b) => a.d - b.d);
    return { sure: near.length === 1, near };
  }

  const overpassQuery = p => `[out:json][timeout:15];nwr(around:150,${p.lat.toFixed(5)},${p.lon.toFixed(5)})[shop][name];out center tags 40;`;
  function parseOverpass(json) {
    return (json.elements || []).map(e => {
      const c = e.center || e;
      return { id: 'osm-' + e.type + '-' + e.id, name: e.tags && e.tags.name, lat: c.lat, lon: c.lon };
    }).filter(s => s.name && Number.isFinite(s.lat) && Number.isFinite(s.lon));
  }

  const demo = (id, name, kind, lat, lon, text) => ({ id, name, kind, lat, lon, radius: 40, demo: true, ...(text ? parseMap(text) : { aisles: 0, sections: [] }) });
  const STORES = [
    // Vrai magasin : plan et coordonnées GPS inconnus, à relever sur place.
    { id: 'leclerc-langon', name: 'E.Leclerc Langon', aisles: 0, sections: [] },
    demo('halles', 'Marché des Halles', 'Supermarché', 45.76, 4.835, 'Fruits et légumes, Boulangerie\nBoucherie, Charcuterie, Fromages\nLait et œufs, Beurre et yaourts, Surgelés\nPâtes et riz, Sauces et conserves\nPetit déjeuner, Biscuits, Farine et sucre\nBoissons, Apéritif, Vins et bières\nHygiène, Entretien, Animaux'),
    demo('gare', 'Épicerie de la Gare', 'Petite surface', 45.764, 4.842, 'Fruits et légumes, Pain\nFrais et fromages, Boissons\nPâtes et conserves, Biscuits\nHygiène, Entretien'),
    demo('canal', 'Bio du Canal', 'Magasin bio', 45.757, 4.828, ''),
  ];

  const api = { words, findSection, parseMap, mapText, dist, legs, length, solve, meters, detect, overpassQuery, parseOverpass, STORES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Rayon = api;
})(typeof self !== 'undefined' ? self : this);
