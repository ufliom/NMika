const test = require('node:test'), assert = require('node:assert');
const R = require('../core.js');
const halles = R.STORES.find(s => s.id === 'halles'), IN = { a: 0, t: 0 }, OUT = { a: halles.aisles - 1, t: 0 };
const rnd = (s => () => (s = (s * 16807) % 2147483647) / 2147483647)(7);
const pts = n => Array.from({ length: n }, () => ({ a: Math.floor(rnd() * 7), t: rnd() }));

test('les articles tombent dans le bon rayon', () => {
  const cases = { 'Spaghetti': 'Pâtes et riz', 'pommes': 'Fruits et légumes', 'pommes de terre': 'Fruits et légumes', 'Œufs': 'Lait et œufs', 'lait': 'Lait et œufs',
    'yaourts nature': 'Beurre et yaourts', 'Riz basmati': 'Pâtes et riz', 'papier toilette': 'Entretien', 'jus d’orange': 'Boissons', 'sauce tomate': 'Sauces et conserves',
    'pâte à tartiner': 'Petit déjeuner', 'pizza surgelée': 'Surgelés', 'croquettes': 'Animaux', 'dentifrice': 'Hygiène', 'café': 'Petit déjeuner', 'poulet': 'Boucherie',
    'huile d’olive': 'Sauces et conserves', 'bière': 'Vins et bières', 'baguette': 'Boulangerie', 'chocolat': 'Biscuits', 'pain de mie': 'Boulangerie' };
  for (const [i, s] of Object.entries(cases)) assert.equal(R.findSection(i, halles.sections)?.name, s, i);
  assert.equal(R.findSection('perceuse', halles.sections), null);
});

test('texte vers plan et retour', () => {
  const m = R.parseMap('Allée 1 : Pain, Fruits\n\n2. Riz');
  assert.equal(m.aisles, 2);
  assert.deepEqual(m.sections.map(s => [s.name, s.a, s.t]), [['Pain', 0, .25], ['Fruits', 0, .75], ['Riz', 1, .5]]);
  assert.equal(R.mapText(m), 'Pain, Fruits\nRiz');
});

test('le trajet exact égale la force brute', () => {
  const perms = l => l.length < 2 ? [l] : l.flatMap((x, i) => perms([...l.slice(0, i), ...l.slice(i + 1)]).map(p => [x, ...p]));
  for (let k = 0; k < 30; k++) {
    const p = pts(6), best = Math.min(...perms(p).map(o => R.length(IN, o, OUT)));
    assert.ok(Math.abs(R.length(IN, R.solve(IN, p, OUT), OUT) - best) < 1e-9);
  }
});

test('beaucoup d’arrêts : tous visités une fois', () => {
  const p = pts(25), o = R.solve(IN, p, OUT);
  assert.equal(new Set(o).size, 25);
  assert.ok(R.length(IN, o, OUT) < R.length(IN, p, OUT));
});

test('le tracé a la même longueur que la distance', () => {
  for (let k = 0; k < 50; k++) {
    const [p, q] = pts(2), l = R.legs(p, q);
    const sum = l.slice(1).reduce((s, x, i) => s + R.dist(l[i], x), 0);
    assert.ok(Math.abs(sum - R.dist(p, q)) < 1e-9);
  }
});

test('détection du magasin', () => {
  const at = (s, accuracy) => R.detect({ lat: s.lat, lon: s.lon, accuracy }, R.STORES);
  assert.equal(at(halles, 20).near[0].store.id, 'halles');
  assert.ok(at(halles, 20).sure);
  assert.equal(R.detect({ lat: 48, lon: 2, accuracy: 20 }, R.STORES).near.length, 0);
  assert.equal(R.detect({ lat: 44.55, lon: -0.25, accuracy: 20 }, R.STORES).near.length, 0); // Langon : sans coordonnées, jamais deviné
  const twin = { ...halles, id: 'x', lat: halles.lat + .0002 };
  assert.equal(R.detect({ lat: halles.lat, lon: halles.lon, accuracy: 30 }, [halles, twin]).sure, false);
});

test('réponse OpenStreetMap', () => {
  const s = R.parseOverpass({ elements: [{ type: 'node', id: 1, lat: 1, lon: 2, tags: { name: 'A' } }, { type: 'way', id: 2, center: { lat: 3, lon: 4 }, tags: { name: 'B' } }, { type: 'node', id: 3, lat: 1, lon: 1, tags: {} }] });
  assert.deepEqual(s.map(x => [x.id, x.lat]), [['osm-node-1', 1], ['osm-way-2', 3]]);
});
