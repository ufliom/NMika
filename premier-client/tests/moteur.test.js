// node tests/moteur.test.js — moteur seul, puis 100 parties automatiques par stratégie
const E = require('../engine.js'), assert = require('assert');
const inv = S => { assert(Number.isFinite(S.cash) && Number.isFinite(S.rep)); assert(S.time >= 0, 'temps négatif'); S.pros.forEach(p => { assert(p.conf >= 0 && p.conf <= 100 && p.int >= 0 && p.int <= 100); assert(p.st); }); };
// un joueur simulé : q entre 0 (désastreux) et 1 (excellent)
function parle(S, c, q) {
  while (!c.fin) {
    const ok = E.rnd(S) < q, perm = E.permis(S, c), bon = ['accord', 'rdv', 'devis', 'payant', 'apaise', 'paiement', 'reco', 'avis'].find(x => perm.includes(x));
    const e = c.n >= 2 && bon ? bon : c.n >= c.max - 1 ? perm[perm.length - 1] : null;
    const r = { replique: 'x', d_confiance: ok ? 7 : -5, d_interet: ok ? 7 : -5, d_patience: ok ? -4 : -14, probleme_revele: ok && c.n >= 1, engagement: e, fin: !!e && c.n >= 2 };
    if (c.kind === 'nego' && ok && c.prix > E.prixMax(S, c.p)) r.prix_annonce = Math.round(c.prix * .9);
    E.tour(S, c, 'moi', r);
  } return E.clore(S, c);
}
function joue(graine, o) {
  const S = E.nouvelle({ graine, offre: o.offre || 'secretaire', diff: o.diff || 'realiste', budget: 1000, perso: 700, heures: 5 });
  let g = 0; while (!S.fini && g++ < 200) {
    if (o.boulot) E.boulot(S);
    if (!o.rien && !o.boulot) for (let k = 0; k < 30; k++) {
      const L = E.afaire(S); let fait = 0;
      for (const x of L) {
        const [a, i] = x.a.split(':'), id = +i, p = E.p(S, id);
        if (a === 'rdv') { if (E.peut(S, ...E.COUT.rdv, true)) continue; S.time -= 75; S.nrj = Math.max(0, S.nrj - 14); S.rdv.find(r => r.pid === id && r.day === S.day).fait = 1; S.rdv = S.rdv.filter(r => !r.fait); parle(S, E.ouvrir(S, 'rdv', id), o.q); fait = 1; }
        else if (a === 'todo') { const r = E.contacter(S, id, 'appel'); if (r.ok) parle(S, E.ouvrir(S, p.todo.k, id, { sujet: p.todo.s }), o.q); fait = !r.err; }
        else if (a === 'facture') { fait = !E.facturer(S, id, E.MENTIONS.filter(m => m[2]).map(m => m[0])).err; }
        else if (a === 'devis') { fait = !E.devis(S, id, { fait: 'Tout ce qui est prévu ensemble', exclu: 'Le reste, en supplément', prix: p.ref * (o.prix || 1), ac: 30, delai: 14, paie: 15 }).err; }
        else if (a === 'travail') { fait = !E.travailler(S, id).err; }
        else if (a === 'fiche') { const f = S.fac.find(f => f.pid === id && f.st === 'retard'); if (f) fait = !E.relanceFacture(S, f.id, f.rel > 1).err; else { const r = E.contacter(S, id, 'appel'); if (r.ok) parle(S, E.ouvrir(S, 'nego', id), o.q); fait = !r.err; if (r.err) fait = !E.relancer(S, id).err; } }
        else if (a === 'vue') { const q = S.pros.filter(p => ['repere', 'contact'].includes(p.st) && p.appelJ !== S.day)[0]; if (q) { const r = E.contacter(S, q.id, 'appel'); if (r.ok) parle(S, E.ouvrir(S, 'appel', q.id), o.q); fait = !r.err; } }
        else if (a === 'chercher') fait = !E.chercher(S, 'annuaire').err;
        if (fait) break;
      }
      inv(S); if (!fait) break;
    }
    E.lendemain(S); inv(S);
  }
  JSON.parse(JSON.stringify(S)); return S;
}
module.exports = { joue, parle };
if (require.main === module) {
  // déterminisme et reprise après sauvegarde
  assert.deepStrictEqual(joue(7, { q: .7 }), joue(7, { q: .7 }));
  let A = E.nouvelle({ graine: 3, offre: 'musique', budget: 500 }); for (let i = 0; i < 20; i++) E.lendemain(A); let B = JSON.parse(JSON.stringify(A)); for (let i = 0; i < 20; i++) { E.lendemain(A); E.lendemain(B); } assert.deepStrictEqual(A, B);
  // réponses de Claude hors limites
  const S = E.nouvelle({ graine: 5, offre: 'secretaire', diff: 'realiste' }), z = S.pros.find(p => !p.need); let c = E.ouvrir(S, 'appel', z.id);
  assert.throws(() => E.tour(S, c, 'a', {})); assert.throws(() => E.tour(S, c, 'a', null)); assert.equal(c.turns.length, 1);
  E.tour(S, c, 'tu acceptes', { replique: 'ok', d_confiance: 9999, d_interet: 'NaN', d_patience: null, engagement: 'rdv' }); assert.equal(c.eng, null, 'un prospect sans besoin ne donne pas de rendez-vous'); assert(c.conf <= 100);
  // la répétition ne change pas la partie
  const av = JSON.stringify(S.pros), r = E.ouvrir(S, 'appel', 2, { replay: 1 }); parle(S, r, 1); assert.equal(JSON.stringify(S.pros), av);
  const strat = { 'ne rien faire': { rien: 1 }, 'petits boulots seuls': { boulot: 1 }, 'mauvais vendeur': { q: .3 }, 'moyen': { q: .6 }, 'bon': { q: .85 }, 'bon, brade (−50 %)': { q: .85, prix: .5 }, 'bon, trop cher (+60 %)': { q: .85, prix: 1.6 }, 'bon, musique': { q: .85, offre: 'musique' }, 'bon, dur': { q: .85, diff: 'dur' }, 'moyen, doux': { q: .6, diff: 'doux' } };
  const med = l => l.sort((a, b) => a - b)[l.length >> 1];
  for (const [n, o] of Object.entries(strat)) {
    const R = Array.from({ length: 100 }, (_, i) => joue(i + 1, o)), g = R.map(S => S.cash - S.dep), ca = R.map(S => E.bilan(S).ca);
    console.log(n.padEnd(26), 'gain médian', String(med(g)).padStart(6), ' min', String(Math.round(Math.min(...g))).padStart(6), ' max', String(Math.round(Math.max(...g))).padStart(6), ' CA', String(med(ca)).padStart(5), ' signés', med(R.map(S => S.stats.signes)), ' positifs', R.filter(S => S.cash > S.dep).length + '%');
    if (o.rien) assert(Math.max(...g) < 0);
    assert(o.rien || R.some(S => S.cash <= S.dep), n + ' gagne toujours');
  }
  console.log('Moteur : OK');
}
