/* Moteur de « Premier Client » : calendrier, argent, marché, contrats.
   Aucune interface, aucun appel à Claude. Tout le hasard passe par S.rng (graine sauvegardée). */
(function (root) {
'use strict';
const E = {};
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
E.FIN = 90;
E.SKILLS = { ecoute: 'Écoute', clarte: 'Clarté', prix: 'Prix', objections: 'Objections', suite: 'Prochaine étape', honnetete: 'Honnêteté' };
E.DIFF = {
  doux: { nom: 'Doux', plus: 1.3, moins: .7, seuil: -8, pick: .15 },
  realiste: { nom: 'Réaliste', plus: 1, moins: 1, seuil: 0, pick: 0 },
  dur: { nom: 'Dur', plus: .85, moins: 1.25, seuil: 6, pick: -.1 }
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const num = (v, a, b, d) => { v = Number(v); return Number.isFinite(v) ? clamp(v, a, b) : d; };
const txt = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
E.clamp = clamp; E.txt = txt;
E.jour = d => JOURS[(d - 1) % 7];
E.ouvre = d => (d - 1) % 7 < 5;
E.eur = n => (Math.round(n) || 0).toLocaleString('fr-FR').replace(/\u202f/g, '\u00a0') + '\u00a0€';

/* ---- hasard ---- */
function rnd(S) { S.rng = (S.rng + 0x6D2B79F5) | 0; let t = Math.imul(S.rng ^ S.rng >>> 15, 1 | S.rng); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
const ri = (S, a, b) => a + Math.floor(rnd(S) * (b - a + 1));
const pick = (S, l) => l[Math.floor(rnd(S) * l.length)];
const chance = (S, p) => rnd(S) < p;
E.rnd = rnd;

/* ---- offres et marché ----
   seg : [métier, enseigne, prix de référence, récurrent, particulier]
   heures : [mise en place, suivi mensuel]. taux : cotisations + CFP, voir E.REGLES. */
E.OFFRES = {
  secretaire: {
    nom: 'Secrétaire IA pour artisans', court: 'secrétaire IA', prix: 190, taux: .215,
    desc: "Une IA répond aux appels manqués, s'annonce comme IA, note la demande et envoie un SMS récapitulatif.",
    heures: [6, 1.5],
    seg: [['plomberie', 'Plomberie', 190, 1], ['électricité', 'Élec', 190, 1], ['chauffage', 'Chauffage', 220, 1], ['couverture', 'Toitures', 210, 1], ['peinture', 'Peinture', 160, 1], ['serrurerie', 'Serrurerie', 230, 1], ['menuiserie', 'Menuiserie', 170, 1], ['paysagisme', 'Jardins', 160, 1], ['réparation auto', 'Garage', 200, 1], ['coiffure', 'Salon', 130, 1]],
    probs: ["perd deux ou trois chantiers par semaine parce que personne ne décroche quand il y a du bruit", "rappelle les gens à 21 h et ça crée des tensions à la maison", "a payé un télésecrétariat qui notait mal les adresses et s'est senti floué", "a reçu un mauvais avis en ligne à cause d'un appel resté sans réponse", "une personne de la famille prend les appels et n'en peut plus", "passe ses pauses déjeuner à trier de faux appels et du démarchage", "ne sait jamais quelle demande est urgente et se déplace pour rien"],
    solutions: ['le répondeur du portable', "un proche qui prend les appels", 'rappelle le soir', 'un télésecrétariat externe']
  },
  musique: {
    nom: 'Services musicaux', court: 'musique', prix: 250, taux: .258,
    desc: 'Cours, prestations en live et musique sur commande.',
    heures: [5, 4],
    seg: [['cours pour un enfant', 'Famille', 120, 1, 1], ['cours pour soi', 'Particulier', 120, 1, 1], ['bar à concerts', 'Bar', 280, 0], ['restaurant', 'Table', 260, 0], ['mariage', 'Mariage', 550, 0, 1], ['jeu vidéo indépendant', 'Studio', 480, 0], ['podcast', 'Podcast', 220, 0], ['vidéo d\'entreprise', 'Agence', 420, 0], ['association culturelle', 'Asso', 240, 0], ['magasin', 'Boutique', 230, 0]],
    probs: ["a été planté par un musicien à la dernière minute et n'ose plus faire confiance", "ne sait pas décrire la musique voulue et a honte de le dire", "a peur d'un problème de droits d'auteur", "a une date très proche et rien de prêt", "trouve que tout ce qu'on lui propose sonne pareil", "a déjà arrêté un projet musical par découragement", "doit convaincre quelqu'un d'autre qui trouve que c'est une dépense inutile"],
    solutions: ['une playlist', 'un ami qui dépanne', 'de la musique libre de droits', 'rien pour le moment']
  }
};
const GEN_SEG = [['commerce', 'Boutique', 1, 0], ['restauration', 'Table', 1, 0], ['artisanat', 'Atelier', 1, 0], ['services', 'Cabinet', 1.2, 0], ['association', 'Asso', .8, 0], ['immobilier', 'Agence', 1.3, 0], ['santé et bien-être', 'Studio', 1, 0], ['industrie', 'Ateliers', 1.5, 0]];
const GEN_PROB = ["perd un temps fou sur ce sujet chaque semaine et n'en parle à personne", "a déjà payé quelqu'un pour ça et a été déçu", "sait que c'est à faire mais repousse depuis des mois", "a perdu un client important à cause de ça", "ne comprend pas le sujet et a peur de se faire avoir", "doit convaincre son associé, qui est contre"];
const PRENOMS = [['Karim', 'm'], ['Sophie', 'f'], ['Mehdi', 'm'], ['Claire', 'f'], ['Thierry', 'm'], ['Awa', 'f'], ['Julien', 'm'], ['Nadia', 'f'], ['Patrick', 'm'], ['Inès', 'f'], ['Lucas', 'm'], ['Martine', 'f'], ['Olivier', 'm'], ['Fatou', 'f'], ['Sébastien', 'm'], ['Linh', 'f'], ['Bruno', 'm'], ['Camille', 'f'], ['Youssef', 'm'], ['Valérie', 'f']];
const NOMS = ['Benali', 'Morel', 'Haddad', 'Lefort', 'Garnier', 'Diallo', 'Perrin', 'Saïdi', 'Roussel', 'Costa', 'Marchand', 'Collet', 'Vasseur', 'Traoré', 'Leclerc', 'Nguyen', 'Fabre', 'Royer', 'Amrani', 'Chevalier', 'Pons', 'Barbier', 'Lemoine', 'Kowalski', 'Texier', 'Dupuis', 'Sanchez', 'Berger', 'Mallet', 'Ribeiro', 'Joly', 'Carpentier', 'Moulin', 'Guérin', 'Bailly', 'Renault', 'Tessier', 'Keller', 'Blin', 'Aubert'];
const VILLES = ['centre-ville', 'zone artisanale', 'quartier de la gare', 'village voisin', 'port', 'faubourg nord'];
const CARAC = ["pressé, coupe la parole, va droit au but", "chaleureux et bavard, mais évite de parler d'argent", "méfiant, a déjà été déçu par un prestataire", "indécis, dit souvent « rappelez-moi » sans le penser", "très carré, veut des chiffres et des détails", "ironique, teste les gens avant de les prendre au sérieux", "timide, répond court et ne dit pas ce qui le gêne", "négociateur, demande toujours une remise"];
const CONC = [['Allo Express', 'le moins cher'], ['Maison Duval', 'le plus réputé'], ['Nova', 'le nouveau, très actif']];

E.REGLES = {
  date: 'décembre 2026',
  lignes: [
    ['Cotisations de micro-entreprise', "Le jeu retient 21,5 % pour les services commerciaux ou artisanaux et 25,8 % pour les activités libérales (dont les cours), formation professionnelle comprise. Ces totaux viennent de sources secondaires : vérifie le tien sur autoentrepreneur.urssaf.fr. L'Acre, qui peut réduire le taux au démarrage, n'est pas comptée."],
    ['Mention de TVA', "En franchise, la facture porte « TVA non applicable, art. 293 B du CGI ». La référence change de code à partir de septembre 2026, avec une tolérance annoncée jusqu'à fin 2027. Vérifie la formule du moment sur entreprendre.service-public.gouv.fr."],
    ['Retard de paiement', "Entre professionnels : pénalités de retard et indemnité forfaitaire de 40 €, à écrire sur la facture. Elles ne s'appliquent pas de la même façon à un particulier."],
    ['Délai de paiement', "Le jeu applique 30 jours si rien n'est écrit. Ce point n'a pas pu être revérifié pour cette version."],
    ['Démarchage', "Vers les professionnels : message en rapport avec leur activité, identité claire, et arrêt dès qu'ils s'opposent. Vers les particuliers, le téléphone demande un accord préalable depuis le 11 août 2026 : dans le jeu, ils ont laissé une demande et accepté d'être rappelés. Règles à jour : cnil.fr."]
  ]
};
/* id, texte, obligatoire (1 toujours, 2 seulement entre pros, 0 piège) */
E.MENTIONS = [
  ['id', 'Mon nom suivi de « EI », mon adresse et mon SIRET', 1], ['client', 'Le nom et l\'adresse du client', 1], ['num', 'Un numéro de facture unique, dans l\'ordre', 1],
  ['date', 'La date de la facture et celle de la prestation', 1], ['detail', 'Le détail de la prestation, la quantité et le prix', 1], ['tva', '« TVA non applicable » avec l\'article de loi', 1],
  ['echeance', 'La date limite de paiement', 1], ['penalites', 'Les pénalités de retard et l\'indemnité de 40 €', 2], ['tva20', 'Une ligne « TVA 20 % » en plus', 0], ['norecl', '« Aucune réclamation possible »', 0]
];

function prospect(S, i) {
  const o = E.offre(S), seg = pick(S, o.seg), [prenom, g] = PRENOMS[(i * 7 + S.dec) % PRENOMS.length], nom = NOMS[(i + S.dec) % NOMS.length];
  const r = rnd(S), need = r < .38 ? 0 : r < .7 ? 1 : 2;
  const ref = seg[2] < 5 ? o.prix * seg[2] : seg[2];
  return {
    id: i, prenom, nom, g, metier: seg[0], part: !!seg[4], rec: !!seg[3], ref,
    firme: seg[4] ? 'Particulier' : seg[1] + ' ' + (chance(S, .5) ? nom : pick(S, ['du Centre', 'des Halles', 'Horizon', 'du Canal', 'Bellevue', 'des Tilleuls'])),
    lieu: pick(S, VILLES), carac: pick(S, CARAC), need,
    prob: need ? pick(S, o.probs) : "n'a pas de vrai problème sur ce sujet : la situation actuelle lui convient",
    sol: pick(S, o.solutions), budget: Math.round(ref * (need === 2 ? .95 + rnd(S) * .75 : need ? .7 + rnd(S) * .55 : .4 + rnd(S) * .4)),
    payeur: pick(S, ['ok', 'ok', 'ok', 'ok', 'ok', 'lent', 'lent', 'lent', 'lent', 'mauvais']),
    conf: ri(S, 18, 38), int: need === 2 ? ri(S, 28, 46) : need ? ri(S, 18, 34) : ri(S, 5, 18),
    st: 'cache', vu: 0, clue: false, probOk: false, mem: [], essais: 0, face: ri(S, 0, 9999)
  };
}
E.offre = S => S.offreLibre || E.OFFRES[S.offre];

E.nouvelle = function (o) {
  const S = {
    v: 1, rng: (o.graine >>> 0) || 1, day: 1, diff: E.DIFF[o.diff] ? o.diff : 'doux', offre: o.offre, offreLibre: null,
    joueur: txt(o.joueur, 30) || 'Moi', tpj: num(o.heures, 1, 10, 5) * 60, cash: num(o.budget, 0, 20000, 500), perso: num(o.perso, 0, 5000, 700), outils: 45,
    time: 0, nrj: 85, rep: 50, pros: [], rdv: [], ctr: [], fac: [], mails: [], plan: [], led: [], news: [], conv: 0, seq: 1,
    skills: {}, brav: 0, bravLog: {}, missions: {}, conc: [], creux: 0, boulot: [], encPeriode: 0, fini: false, tuto: false, stats: { appels: 0, non: 0, devis: 0, signes: 0 }, debriefs: []
  };
  S.dep = S.cash; S.time = S.tpj;
  Object.keys(E.SKILLS).forEach(k => S.skills[k] = []);
  if (o.offre === 'libre') {
    const L = o.libre || {}, prix = num(L.prix, 5, 20000, 200);
    const probs = (L.probs || []).map(x => txt(x, 200)).filter(Boolean), seg = (L.seg || []).map(x => txt(x, 40)).filter(Boolean);
    S.offreLibre = { nom: txt(L.nom, 60) || 'Mon offre', court: txt(L.nom, 40) || 'mon offre', desc: txt(L.desc, 400), prix, taux: .258, heures: [6, 3],
      seg: seg.length >= 3 ? seg.map(x => [x, x[0].toUpperCase() + x.slice(1), .8 + rnd(S) * .7, L.rec ? 1 : 0]) : GEN_SEG.map(x => [x[0], x[1], x[2], L.rec ? 1 : 0]),
      probs: probs.length >= 3 ? probs : GEN_PROB, solutions: ['se débrouille en interne', 'un prestataire habituel', 'un outil gratuit', 'rien pour le moment'] };
  } else if (!E.OFFRES[o.offre]) S.offre = 'secretaire';
  S.dec = ri(S, 0, 39);
  for (let i = 0; i < 40; i++) S.pros.push(prospect(S, i));
  const ref = E.offre(S).prix;
  S.conc = CONC.map((c, i) => ({ nom: c[0], style: c[1], prix: Math.round(ref * [.65, 1.35, .9][i]), n: [4, 7, 1][i] }));
  S.news = ["C'est le premier jour. Commence par trouver des prospects dans le carnet."];
  return S;
};

/* ---- utilitaires d'état ---- */
E.p = (S, id) => S.pros[id];
E.nom = p => p.prenom + ' ' + p.nom;
const news = (S, t) => S.news.push(t);
const mail = (S, p, sujet, corps) => { S.mails.unshift({ id: S.seq++, pid: p ? p.id : null, de: p ? E.nom(p) : 'Banque', sujet, corps, day: S.day, lu: false }); if (S.mails.length > 60) S.mails.length = 60; };
const mem = (p, t) => { p.mem.push(t); if (p.mem.length > 10) p.mem.shift(); };
const argent = (S, m, lib, ca) => { S.cash += m; S.led.unshift({ day: S.day, m: Math.round(m), lib, ca: !!ca }); if (ca) S.encPeriode += m; if (S.led.length > 150) S.led.length = 150; };
const rep = (S, d) => { S.rep = clamp(S.rep + d, 0, 100); };
const brave = (S, n, quoi) => { S.brav += n; S.bravLog[quoi] = (S.bravLog[quoi] || 0) + 1; };
E.brave = brave;
E.joursOuvres = (d, n) => { while (n > 0) { d++; if (E.ouvre(d)) n--; } return d; };
function depense(S, min, nrj) { S.time -= min; S.nrj = clamp(S.nrj - nrj, 0, 100); }
/* renvoie '' si possible, sinon la raison */
E.peut = function (S, min, nrj, contact) {
  if (S.fini) return 'La partie est terminée.';
  if (contact && !E.ouvre(S.day)) return "C'est le week-end : personne ne répond.";
  if (S.time < min) return "Il ne te reste plus assez de temps aujourd'hui.";
  if (S.nrj < nrj) return "Tu n'as plus assez d'énergie. Termine la journée.";
  return '';
};

/* ---- prospection ---- */
E.COUT = { annuaire: [45, 6], terrain: [90, 14], reseau: [60, 10], info: [25, 4], appel: [20, 7], visite: [60, 12], rdv: [75, 14], mail: [20, 4], devis: [45, 8], relance: [10, 3], facture: [20, 4], travail: [60, 8], boulot: [0, 25] };
E.chercher = function (S, how) {
  const c = E.COUT[how], no = E.peut(S, c[0], c[1], how !== 'annuaire'); if (no) return { err: no };
  if (how === 'reseau' && S.lastReseau && S.day - S.lastReseau < 5) return { err: "Tu as déjà sollicité ton réseau récemment. Attends quelques jours." };
  const pool = S.pros.filter(p => p.st === 'cache'); if (!pool.length) return { err: 'Tu as fait le tour du marché.' };
  depense(S, ...c); if (how === 'reseau') S.lastReseau = S.day;
  const n = how === 'reseau' ? 1 : 3, out = [];
  for (let i = 0; i < n && pool.length; i++) {
    const p = pool.splice(Math.floor(rnd(S) * pool.length), 1)[0]; p.st = 'repere'; p.vu = S.day;
    if (how === 'terrain') p.clue = true;
    if (how === 'reseau') { p.conf = clamp(p.conf + 18, 0, 100); p.reco = 1; mem(p, 'Une connaissance commune a parlé de ce joueur en bien.'); }
    out.push(p.id);
  }
  return { ids: out };
};
E.renseigner = function (S, id) {
  const p = E.p(S, id), no = E.peut(S, ...E.COUT.info); if (no) return { err: no };
  if (p.clue) return { err: 'Tu as déjà fait tes recherches.' };
  depense(S, ...E.COUT.info); p.clue = true; return {};
};
/* tentative d'appel ou de visite : décroche ? */
E.contacter = function (S, id, how) {
  const p = E.p(S, id), c = E.COUT[how], no = E.peut(S, c[0], c[1], true); if (no) return { err: no };
  if (p.appelJ === S.day) return { err: "Tu as déjà essayé aujourd'hui. Insister le même jour agace." };
  const libre = !p.devis && (p.st === 'client' || p.st === 'devis');
  depense(S, ...c); p.appelJ = S.day; p.essais++; S.stats.appels++;
  brave(S, 2, how === 'visite' ? 'Visites' : 'Appels passés');
  let pr = how === 'visite' ? .72 : .5; pr += E.DIFF[S.diff].pick + (p.conf > 45 ? .15 : 0) + (p.reco ? .2 : 0) - (S.day < S.creux ? .15 : 0) + (libre ? .2 : 0) + Math.min(p.essais - 1, 3) * .07;
  if (chance(S, clamp(pr, .15, .95))) return { ok: true };
  if (p.essais >= 4 && p.st === 'repere') { p.int = clamp(p.int - 4, 0, 100); }
  return { ok: false };
};
/* résultat d'un e-mail de prospection déjà évalué */
E.envoyerMail = function (S, id, ev) {
  const p = E.p(S, id); depense(S, ...E.COUT.mail); p.mailJ = S.day; brave(S, 1, 'E-mails envoyés');
  const q = num(ev.note, 0, 5, 2), pr = (.05 + q * .1) * [.35, 1, 1.35][p.need] * (p.reco ? 1.4 : 1);
  mem(p, 'A reçu un e-mail du joueur : ' + txt(ev.resume, 160));
  if (chance(S, pr)) {
    const oui = p.need > 0 && q >= 2.5;
    S.plan.push({ day: E.joursOuvres(S.day, ri(S, 1, 3)), t: 'mail', pid: id, oui, q, corps: txt(oui ? ev.si_oui : ev.si_non, 700) });
  }
};
E.mailPossible = (S, p) => p.mailJ && S.day - p.mailJ < 4 ? 'Tu lui as écrit il y a moins de 4 jours.' : E.peut(S, ...E.COUT.mail);

/* ---- conversations ---- */
E.KINDS = {
  tuto: { nom: 'Appel d\'entraînement', but: "Découvre comment Karim gère ses appels. Tu ne vends rien.", max: 6, eng: [] },
  appel: { nom: 'Premier appel', but: 'Comprendre sa situation et, si c\'est utile, obtenir un rendez-vous.', max: 7, eng: ['rdv', 'rappeler', 'refus'] },
  visite: { nom: 'Visite', but: 'Faire connaissance et, si c\'est utile, obtenir un rendez-vous.', max: 7, eng: ['rdv', 'rappeler', 'refus'] },
  rdv: { nom: 'Rendez-vous de découverte', but: 'Trouver son vrai problème, puis proposer de lui envoyer un devis.', max: 10, eng: ['devis', 'rappeler', 'refus'] },
  nego: { nom: 'Discussion du devis', but: 'Répondre à ses doutes et obtenir un accord clair, sans brader.', max: 9, eng: ['accord', 'reflechir', 'refus'] },
  extra: { nom: 'Demande hors devis', but: 'Poser une limite, ou faire payer le supplément, sans abîmer la relation.', max: 6, eng: ['gratuit', 'payant', 'refus_extra'] },
  mecontent: { nom: 'Client mécontent', but: 'Écouter, reconnaître le problème, proposer une solution tenable.', max: 7, eng: ['apaise', 'resilie'] },
  impaye: { nom: 'Facture impayée', but: 'Obtenir une date de paiement précise, en restant poli et ferme.', max: 6, eng: ['paiement', 'esquive'] },
  suite: { nom: 'Demander la suite', but: 'Demander un avis ou une recommandation, simplement.', max: 5, eng: ['reco', 'avis', 'rien'] }
};
const seuil = S => E.DIFF[S.diff].seuil;
E.prixMax = (S, p) => Math.round(p.budget * (p.conf >= 70 ? 1.1 : 1));
/* engagements que le personnage peut prendre maintenant */
E.permis = function (S, c) {
  const p = c.p, d = seuil(S), k = c.kind;
  if (k === 'tuto') return [];
  if (k === 'appel' || k === 'visite') return (c.int >= 40 + d && c.conf >= 36 + d ? ['rdv'] : []).concat(['rappeler', 'refus']);
  if (k === 'rdv') return (c.int >= 46 + d && c.conf >= 42 + d ? ['devis'] : []).concat(['rappeler', 'refus']);
  if (k === 'nego') return (c.int >= 54 + d && c.conf >= 48 + d && (c.prix <= E.prixMax(S, p) || c.n < 1) ? ['accord'] : []).concat(['reflechir', 'refus']);
  if (k === 'extra') return ['gratuit', 'payant', 'refus_extra'];
  if (k === 'mecontent') return (c.conf >= 40 + d ? ['apaise'] : []).concat(c.patience < 30 ? ['resilie'] : []);
  if (k === 'impaye') return (c.n >= 1 ? ['paiement'] : []).concat(['esquive']);
  if (k === 'suite') return (c.conf >= 55 + d ? ['reco', 'avis'] : c.conf >= 40 ? ['avis'] : []).concat(['rien']);
  return [];
};
const KARIM = { id: -1, prenom: 'Karim', nom: 'Benali', g: 'm', metier: 'plomberie', firme: 'Plomberie Benali', lieu: 'zone artisanale', carac: 'pressé au début, puis sympathique si on respecte son temps', need: 2, prob: "perd deux ou trois chantiers par semaine parce qu'il ne peut pas décrocher avec les mains dans l'eau", sol: 'le répondeur du portable', budget: 200, conf: 40, int: 35, mem: [], face: 1207, st: 'tuto', ref: 190 };
E.ouvrir = function (S, kind, id, opt) {
  const p = kind === 'tuto' ? JSON.parse(JSON.stringify(KARIM)) : E.p(S, id), c = {
    id: S.seq++, kind, pid: kind === 'tuto' ? -1 : id, p, conf: p.conf, int: p.int, patience: kind === 'tuto' ? 95 : kind === 'rdv' ? 90 : ri(S, 60, 85), n: 0, max: E.KINDS[kind].max,
    turns: [], humeur: 'neutre', probOk: !!p.probOk, eng: null, fin: false, promesses: [], prix: p.devis ? p.devis.prix : null, replay: !!(opt && opt.replay), sujet: opt && opt.sujet || '', indices: 0
  };
  if (kind === 'mecontent') { c.humeur = 'agace'; c.conf = clamp(c.conf - 12, 0, 100); }
  if (kind === 'appel' || kind === 'visite') { // un créneau encore libre, deux rendez-vous par jour au plus
    let n = ri(S, 1, 3); while (S.rdv.filter(r => r.day === E.joursOuvres(S.day, n)).length > 1) n++;
    c.rdvJ = E.joursOuvres(S.day, n); c.rdvH = pick(S, ['9 h 30', '11 h', '14 h', '16 h 30'].filter(h => !S.rdv.some(r => r.day === c.rdvJ && r.h === h)));
  }
  if (kind === 'impaye') c.payJ = E.joursOuvres(S.day, ri(S, 1, 4));
  c.prixDep = c.prix; c.dep = { conf: c.conf, int: c.int, patience: c.patience };
  c.turns.push({ q: 'eux', t: ouverture(S, c) });
  return c;
};
function ouverture(S, c) {
  const p = c.p, f = p.firme, s = c.sujet;
  return ({
    tuto: "Allô oui, Karim plomberie, je suis sur un chantier là, c'est pour quoi ?",
    appel: p.part ? pick(S, ["Oui allô ?", "Allô, c'est qui ?"]) : pick(S, [`${f}, bonjour.`, `Oui allô, ${p.prenom} ${p.nom} ?`, "Allô ? Faites vite, je suis occupé" + (p.g === 'f' ? 'e.' : '.')]),
    visite: pick(S, ["Bonjour, je peux vous aider ?", "Bonjour. Vous avez rendez-vous ?"]),
    rdv: pick(S, ["Bonjour, asseyez-vous. Bon, alors, dites-moi.", "Ah, vous voilà. J'ai une petite demi-heure, allez-y."]),
    nego: pick(S, ["Oui, j'ai regardé votre devis. J'ai quelques questions.", "Ah oui, le devis. Justement, il y a un truc qui me gêne."]),
    extra: `Dites, tant qu'on y est, ${s || 'vous pourriez ajouter une petite chose en plus ?'}`,
    mecontent: `Bon, je ne suis pas content${p.g === 'f' ? 'e' : ''}. ${s || "Ce n'est pas ce qu'on avait dit."}`,
    impaye: pick(S, ["Oui allô ? Ah, c'est vous.", "Ah oui, la facture... c'est un peu compliqué en ce moment."]),
    suite: "Bonjour ! Tout va bien ? Qu'est-ce que je peux faire pour vous ?"
  })[c.kind];
}
E.HUM = ['neutre', 'interesse', 'content', 'agace', 'mefiant', 'hesitant'];
/* applique une réponse de Claude, bornée et vérifiée. Lève une erreur si elle est inutilisable. */
E.tour = function (S, c, moi, r) {
  const rep = r && txt(r.replique, 600); if (!rep) throw new Error('réplique vide');
  const D = E.DIFF[S.diff], sc = v => v > 0 ? v * D.plus : v * D.moins;
  c.turns.push({ q: 'moi', t: txt(moi, 1500) }); c.turns.push({ q: 'eux', t: rep }); c.n++;
  c.conf = clamp(c.conf + sc(num(r.d_confiance, -20, 14, 0)), 0, 100);
  c.int = clamp(c.int + sc(num(r.d_interet, -20, 14, 0)), 0, c.kind === 'tuto' ? 100 : [36, 78, 100][c.p.need]);
  c.patience = clamp(c.patience + sc(num(r.d_patience, -35, 6, -5)), 0, 100);
  c.humeur = E.HUM.includes(r.humeur) ? r.humeur : 'neutre';
  if (r.probleme_revele === true && c.p.need) c.probOk = true;
  const pr = txt(r.promesse, 160); if (pr && c.promesses.length < 4) c.promesses.push(pr);
  if (c.kind === 'nego' && r.prix_annonce != null) { const x = Number(r.prix_annonce); if (Number.isFinite(x) && x > 0 && x <= c.prix * 2) { if (x < c.prix * .97) c.conf = clamp(c.conf - 7, 0, 100); c.prix = Math.round(x); } } /* céder sur le prix entame la crédibilité */
  const e = r.engagement;
  if (E.KINDS[c.kind].eng.includes(e) && E.permis(S, c).includes(e)) c.eng = e;
  if (c.kind === 'extra' && e === 'payant') c.supp = num(r.prix_annonce, 0, c.p.ref * 3, Math.round(c.p.ref * .25));
  c.fin = r.fin === true || c.patience <= 0 || c.n >= c.max;
  if (c.kind === 'tuto' && c.probOk && c.n >= 3) c.fin = c.fin || c.n >= 5;
  return c;
};
/* clôt la conversation, applique ses effets et renvoie {titre, texte, ok} */
E.clore = function (S, c) {
  c.fin = true; const p = c.p, k = c.kind;
  if (k === 'tuto') { if (!c.replay) S.tuto = true; return c.probOk ? { ok: 1, titre: 'Tu as trouvé son problème', texte: 'Karim perd des chantiers faute de décrocher. Il te l\'a dit parce que tu as posé des questions.' } : { ok: 0, titre: 'Appel terminé', texte: 'Karim n\'a pas livré son vrai problème. Des questions ouvertes l\'aideront à parler.' }; }
  if (c.replay) return { ok: 1, titre: 'Répétition terminée', texte: 'Rien n\'a changé dans ta partie.' };
  p.conf = Math.round(c.conf); p.int = Math.round(c.int); if (c.probOk) p.probOk = true; p.essais = 0;
  c.promesses.forEach(x => mem(p, `Jour ${S.day}, le joueur a promis : ${x}`));
  mem(p, `Jour ${S.day}, ${E.KINDS[k].nom.toLowerCase()} : fin ${c.humeur === 'content' || c.humeur === 'interesse' ? 'cordiale' : c.humeur === 'agace' ? 'tendue' : 'neutre'}.`);
  if (c.patience <= 0 || c.conf < 12) rep(S, -2);
  const e = c.eng, non = () => { S.stats.non++; brave(S, 2, 'Refus encaissés'); };
  if (k === 'appel' || k === 'visite') {
    if (e === 'rdv') { const d = c.rdvJ, h = c.rdvH; S.rdv.push({ day: d, h, pid: p.id }); p.st = 'rdv'; return { ok: 1, titre: 'Rendez-vous obtenu', texte: `${E.jour(d)[0].toUpperCase() + E.jour(d).slice(1)}, jour ${d}, à ${h}. Il est dans ton agenda : ne le rate pas.` }; }
    if (e === 'refus' || c.patience <= 0) { p.st = 'perdu'; non(); return { ok: 0, titre: 'C\'est non', texte: 'Tu as appelé et tu as eu une réponse claire. Au suivant.' }; }
    p.st = 'contact'; return { ok: 0, titre: 'Rien de fixé', texte: `${p.prenom} n'a pris aucun engagement. Tu peux rappeler plus tard, avec une raison précise.` };
  }
  if (k === 'rdv') {
    if (e === 'devis') { p.st = 'adeviser'; p.devisAv = E.joursOuvres(S.day, 4); return { ok: 1, titre: 'Devis demandé', texte: `Envoie-le avant le jour ${p.devisAv} : après, l'intérêt retombe.` }; }
    if (e === 'refus' || c.patience <= 0) { p.st = 'perdu'; non(); return { ok: 0, titre: 'Pas de suite', texte: 'Le rendez-vous s\'arrête là.' }; }
    p.st = 'contact'; return { ok: 0, titre: 'À relancer', texte: `${p.prenom} n'est pas prêt${p.g === 'f' ? 'e' : ''} à recevoir un devis.` };
  }
  if (k === 'nego') {
    if (p.devis && c.prix && c.prix !== p.devis.prix) { mem(p, `Prix passé de ${p.devis.prix} € à ${c.prix} € pendant la discussion.`); p.devis.prix = c.prix; }
    if (e === 'accord') return E.signer(S, p);
    if (e === 'refus' || c.patience <= 0) { p.st = 'perdu'; p.devis.st = 'refuse'; non(); return { ok: 0, titre: 'Devis refusé', texte: 'Le devis est refusé. Le débrief te dira ce qui a pesé.' }; }
    p.devis.dec = E.joursOuvres(S.day, ri(S, 2, 4)); return { ok: 0, titre: 'En réflexion', texte: `${p.prenom} réfléchit. Une relance courte dans deux ou trois jours peut aider.` };
  }
  const t = S.ctr.find(x => x.pid === p.id && x.st !== 'fini');
  if (k === 'extra') {
    p.todo = null; if (!t) return { ok: 1, titre: 'Point réglé', texte: '' };
    if (e === 'gratuit') { t.need += 3; t.sat = clamp(t.sat + 6, 0, 100); return { ok: 0, titre: 'Tu l\'offres', texte: 'Trois heures de travail en plus, non payées. C\'est un choix, à condition de l\'avoir voulu.' }; }
    if (e === 'payant') { t.need += 3; t.extra = (t.extra || 0) + Math.round(c.supp); brave(S, 3, 'Limites posées'); return { ok: 1, titre: 'Supplément accepté', texte: `${E.eur(c.supp)} s'ajoutent à la prochaine facture, pour trois heures de travail.` }; }
    t.sat = clamp(t.sat + (c.conf >= 45 ? 0 : -12), 0, 100); if (e === 'refus_extra') brave(S, 3, 'Limites posées');
    return { ok: 1, titre: e === 'refus_extra' ? 'Limite posée' : 'Rien d\'ajouté', texte: 'Le contrat reste tel qu\'il a été signé.' };
  }
  if (k === 'mecontent') {
    p.todo = null; if (!t) return { ok: 1, titre: 'Échange terminé', texte: '' };
    if (e === 'apaise') { t.sat = clamp(t.sat + 28, 0, 100); return { ok: 1, titre: 'La tension retombe', texte: 'Tu as sauvé la relation. Tiens maintenant ce que tu as promis.' }; }
    if (e === 'resilie') { t.st = 'fini'; p.st = 'perdu'; rep(S, -8); return { ok: 0, titre: 'Contrat rompu', texte: 'Le client arrête. Ta réputation en souffre un peu.' }; }
    t.sat = clamp(t.sat - 5, 0, 100); return { ok: 0, titre: 'Pas vraiment réglé', texte: 'Le client reste contrarié. Soigne la suite.' };
  }
  if (k === 'impaye') {
    const f = S.fac.find(x => x.pid === p.id && x.st === 'retard'); brave(S, 4, 'Impayés réclamés'); if (!f) return { ok: 1, titre: 'Échange terminé', texte: '' };
    f.rel++; if (e === 'paiement') { f.pay = c.payJ; if (p.payeur === 'mauvais' && chance(S, .35)) f.pay = null; return { ok: 1, titre: 'Date de paiement obtenue', texte: `Le virement est promis pour ${E.jour(c.payJ)}, jour ${c.payJ}. Surveille ta banque : une promesse n'est pas un virement.` }; }
    return { ok: 0, titre: 'Il esquive', texte: 'Envoie une relance écrite, puis une mise en demeure si rien ne bouge.' };
  }
  if (k === 'suite') {
    p.suiteOk = 1; if (e === 'reco') { reco(S, p); rep(S, 5); return { ok: 1, titre: 'Une recommandation', texte: 'Un nouveau contact t\'attend dans le carnet, déjà en confiance.' }; }
    if (e === 'avis') { rep(S, 6); return { ok: 1, titre: 'Un avis positif', texte: 'Ta réputation progresse.' }; }
    return { ok: 0, titre: 'Pas cette fois', texte: 'Demander ne coûtait rien, et la relation n\'en souffre pas.' };
  }
};
function reco(S, de) { const q = S.pros.filter(x => x.st === 'cache'); if (!q.length) return; const p = pick(S, q); p.st = 'repere'; p.vu = S.day; p.reco = 1; p.conf = clamp(p.conf + 22, 0, 100); mem(p, `${E.nom(de)} lui a recommandé le joueur.`); news(S, `${E.nom(de)} t'a recommandé auprès de ${E.nom(p)}.`); }

/* ---- devis, contrats, factures ---- */
E.devis = function (S, id, d) {
  const p = E.p(S, id), no = E.peut(S, ...E.COUT.devis); if (no) return { err: no };
  const prix = Math.round(num(d.prix, 0, 50000, 0)); if (prix < 1) return { err: 'Indique un prix.' };
  if (txt(d.fait, 800).length < 15) return { err: 'Décris ce que tu vas faire, en une phrase au moins.' };
  depense(S, ...E.COUT.devis); S.stats.devis++; brave(S, 3, 'Prix annoncés');
  p.devis = { fait: txt(d.fait, 800), exclu: txt(d.exclu, 500), prix, ac: num(d.ac, 0, 50, 0), delai: num(d.delai, 1, 60, 14), paie: num(d.paie, 0, 30, 30), day: S.day, dec: E.joursOuvres(S.day, ri(S, 2, 4)), st: 'envoye' };
  p.st = 'devis'; if (!p.probOk) p.int = clamp(p.int - 12, 0, 100); if (prix > p.budget * 1.2) p.int = clamp(p.int - 14, 0, 100); if (prix > p.ref * 1.35) p.conf = clamp(p.conf - 12, 0, 100);
  mem(p, `Jour ${S.day}, a reçu un devis de ${prix} €${p.rec ? ' par mois' : ''}.`); return {};
};
E.relancer = function (S, id) {
  const p = E.p(S, id), no = E.peut(S, ...E.COUT.relance); if (no) return { err: no };
  if (!p.devis || p.st !== 'devis') return { err: 'Aucun devis en attente.' };
  if (S.day - (p.relJ || p.devis.day) < 2) return { err: 'C\'est trop tôt. Laisse passer deux jours.' };
  depense(S, ...E.COUT.relance); p.relJ = S.day; p.rels = (p.rels || 0) + 1; brave(S, 3, 'Relances envoyées');
  if (p.rels <= 2) p.int = clamp(p.int + 5, 0, [36, 78, 100][p.need]); else p.conf = clamp(p.conf - 6, 0, 100); return {};
};
E.signer = function (S, p) {
  const o = E.offre(S), d = p.devis; d.st = 'signe'; p.st = 'client'; S.stats.signes++;
  const t = { id: S.seq++, pid: p.id, prix: d.prix, rec: p.rec, ac: Math.round(d.prix * d.ac / 100), need: o.heures[0], done: 0, cyc: 1, deb: S.day, due: S.day + d.delai, sat: 62, st: 'prod', exclu: d.exclu.length > 9, paie: d.paie, extra: 0 };
  if (t.ac) S.plan.push({ day: E.joursOuvres(S.day, ri(S, 1, 3)), t: 'acompte', cid: t.id }); S.ctr.push(t);
  return { ok: 1, titre: 'Devis signé', texte: `${p.prenom} confirme par écrit : ${E.eur(d.prix)}${p.rec ? ' par mois' : ''}. ${t.ac ? `L'acompte de ${E.eur(t.ac)} doit arriver dans quelques jours.` : 'Tu n\'as pas demandé d\'acompte : tu avances tout le travail.'} À livrer avant le jour ${t.due}.` };
};
E.travailler = function (S, cid) {
  const t = S.ctr.find(x => x.id === cid), no = E.peut(S, ...E.COUT.travail); if (no) return { err: no }; if (!t || t.st !== 'prod') return { err: 'Rien à faire sur ce contrat.' };
  depense(S, ...E.COUT.travail); t.done += S.nrj < 25 ? .7 : 1; if (S.nrj < 25) t.sat = clamp(t.sat - 2, 0, 100);
  if (t.done >= t.need - .01) { t.st = 'afact'; t.liv = S.day; t.sat = clamp(t.sat + (S.day <= t.due ? 12 : -8), 0, 100); return { livre: 1 }; }
  return {};
};
E.montant = t => Math.max(0, t.prix + (t.extra || 0) - (t.cyc === 1 && t.acOk ? t.ac : 0));
E.facturer = function (S, cid, coch) {
  const t = S.ctr.find(x => x.id === cid), no = E.peut(S, ...E.COUT.facture); if (no) return { err: no }; if (!t || t.st !== 'afact') return { err: 'Rien à facturer.' };
  const p = E.p(S, t.pid); depense(S, ...E.COUT.facture);
  const manque = E.MENTIONS.filter(m => (m[2] === 1 || m[2] === 2 && !p.part) && !coch.includes(m[0])).map(m => m[1]), trop = E.MENTIONS.filter(m => m[2] === 0 && coch.includes(m[0])).map(m => m[1]);
  const m = E.montant(t), f = { id: S.seq++, n: 'F-' + String(S.fac.length + 1).padStart(3, '0'), pid: p.id, cid, m, day: S.day, due: S.day + t.paie, st: 'envoyee', rel: 0, pay: null };
  const ok = !manque.length && !trop.length, ret = ok ? 0 : ri(S, 4, 8);
  if (p.payeur === 'ok') f.pay = Math.max(S.day + 1, f.due - ri(S, 0, Math.min(6, t.paie))) + ret; else if (p.payeur === 'lent') f.pay = f.due + ri(S, 4, 14) + ret;
  if (!ok) mail(S, p, 'Votre facture ' + f.n, 'Bonjour, je ne peux pas traiter votre facture en l\'état. Pouvez-vous m\'en renvoyer une correcte ? Merci.');
  S.fac.push(f); t.extra = 0; t.st = t.rec ? 'attente' : 'livre'; return { ok, manque, trop, f };
};
E.relanceFacture = function (S, fid, dure) {
  const f = S.fac.find(x => x.id === fid), no = E.peut(S, ...E.COUT.relance); if (no) return { err: no };
  if (!f || f.st !== 'retard') return { err: 'Cette facture n\'est pas en retard.' }; if (f.relJ && S.day - f.relJ < 3) return { err: 'Tu as relancé il y a moins de 3 jours.' };
  if (dure && f.rel < 1) return { err: 'Commence par une relance simple.' };
  depense(S, ...E.COUT.relance); f.relJ = S.day; f.rel++; brave(S, 4, 'Impayés réclamés');
  if (!f.pay || f.pay > S.day + 4) if (chance(S, dure ? .65 : .35)) f.pay = E.joursOuvres(S.day, ri(S, 1, 4)); if (dure) f.med = 1; return {};
};
E.boulot = function (S) {
  if (S.fini) return { err: 'La partie est terminée.' }; if (S.time < S.tpj) return { err: 'Il faut une journée entière : décide-toi le matin.' }; if (S.nrj < 25) return { err: 'Tu es trop fatigué.' };
  S.boulot = S.boulot.filter(d => S.day - d < 30); if (S.boulot.length >= 6) return { err: 'Plus de mission disponible ce mois-ci.' };
  S.boulot.push(S.day); depense(S, S.time, 25); argent(S, 70, 'Petit boulot (net)'); return {};
};

/* ---- passage au jour suivant ---- */
E.lendemain = function (S) {
  if (S.fini) return S; const D = S.day;
  S.rdv.filter(r => r.day === D && !r.fait).forEach(r => { const p = E.p(S, r.pid); r.fait = 1; p.st = 'contact'; p.conf = clamp(p.conf - 25, 0, 100); rep(S, -4); mem(p, `Jour ${D}, le joueur n'est pas venu au rendez-vous et n'a pas prévenu.`); r.rate = 1; });
  S.news = []; S.day++; S.time = S.tpj; S.nrj = clamp(S.nrj + (E.ouvre(S.day) ? 28 : 38), 0, 100);
  S.rdv.filter(r => r.day === D && r.rate).forEach(r => news(S, `Tu as raté le rendez-vous avec ${E.nom(E.p(S, r.pid))}. La confiance en prend un coup.`));
  S.rdv = S.rdv.filter(r => !r.fait);
  /* choses prévues */
  const du = S.plan.filter(x => x.day <= S.day); S.plan = S.plan.filter(x => x.day > S.day);
  du.forEach(x => {
    if (x.t === 'mail') { const p = E.p(S, x.pid); if (!['repere', 'contact'].includes(p.st)) return; mail(S, p, 'Re : votre message', x.corps || (x.oui ? 'Bonjour, ça m\'intéresse. Appelez-moi.' : 'Bonjour, non merci.')); if (x.oui) { p.conf = clamp(p.conf + x.q * 3, 0, 100); p.int = clamp(p.int + x.q * 4, 0, 100); p.st = 'contact'; p.reco = 1; news(S, `${E.nom(p)} a répondu à ton e-mail et attend ton appel.`); } else { p.st = 'perdu'; S.stats.non++; brave(S, 2, 'Refus encaissés'); news(S, `${E.nom(p)} a répondu non à ton e-mail.`); } }
    if (x.t === 'acompte') { const t = S.ctr.find(c => c.id === x.cid); if (t && t.st !== 'fini') { t.acOk = 1; argent(S, t.ac, 'Acompte ' + E.nom(E.p(S, t.pid)), true); news(S, `Acompte reçu de ${E.nom(E.p(S, t.pid))} : ${E.eur(t.ac)}.`); } }
  });
  /* devis et prospects qui refroidissent */
  S.pros.forEach(p => {
    if (p.st === 'adeviser' && S.day > p.devisAv) { p.int = clamp(p.int - 5, 0, 100); if (p.int < 25) { p.st = 'perdu'; news(S, `${E.nom(p)} n'attend plus ton devis.`); } }
    if (p.st === 'devis' && S.day >= p.devis.dec && E.ouvre(S.day)) {
      const fit = p.devis.prix <= E.prixMax(S, p), s = (p.int + p.conf) / 200;
      if (fit && p.int >= 58 + seuil(S) && p.conf >= 52 + seuil(S) && chance(S, s * .35)) { const r = E.signer(S, p); mail(S, p, 'Votre devis', 'Bonjour, c\'est bon pour moi. Je vous renvoie le devis signé. À bientôt.'); news(S, `${E.nom(p)} a signé ton devis. ` + r.texte); }
      else if (S.day - p.devis.day > 12 || chance(S, .1)) { p.st = 'perdu'; p.devis.st = 'refuse'; news(S, fit ? `${E.nom(p)} ne donne plus suite à ton devis.` : `${E.nom(p)} a choisi une offre moins chère.`); }
    }
  });
  /* contrats */
  S.ctr.forEach(t => {
    const p = E.p(S, t.pid);
    if (t.st === 'prod' && S.day > t.due) { t.sat = clamp(t.sat - 5, 0, 100); if (S.day === t.due + 1) news(S, `Le travail pour ${E.nom(p)} est en retard.`); }
    if (t.st === 'attente' && S.day - t.deb >= 30) {
      if (t.sat < 38 || chance(S, t.sat < 55 ? .3 : .05)) { t.st = 'fini'; p.st = 'ancien'; news(S, `${E.nom(p)} arrête son abonnement.`); }
      else { t.st = 'prod'; t.cyc++; t.deb = S.day; t.need = E.offre(S).heures[1]; t.done = 0; t.due = S.day + 14; t.sat = clamp(t.sat - 5, 0, 100); news(S, `Nouveau mois pour ${E.nom(p)} : fais le suivi, puis la facture.`); }
    }
    if (t.st !== 'fini' && t.sat < 25 && !p.todo) { p.todo = { k: 'mecontent', day: S.day, s: 'Ça traîne, et je n\'ai pas de nouvelles.' }; news(S, `${E.nom(p)} est mécontent et veut te parler.`); }
    if (p.todo && S.day - p.todo.day > 4) { t.sat = clamp(t.sat - 18, 0, 100); if (p.todo.k === 'mecontent' && t.sat < 15) { t.st = 'fini'; p.st = 'perdu'; rep(S, -10); news(S, `${E.nom(p)} rompt le contrat, faute de réponse.`); } p.todo = null; }
  });
  /* factures */
  S.fac.forEach(f => {
    if (f.st !== 'envoyee' && f.st !== 'retard') return; const p = E.p(S, f.pid);
    if (f.pay && S.day >= f.pay) { f.st = 'payee'; argent(S, f.m, `Facture ${f.n}, ${E.nom(p)}`, true); news(S, `Virement reçu de ${E.nom(p)} : ${E.eur(f.m)}.`); const t = S.ctr.find(x => x.id === f.cid); if (t && t.st === 'livre') { t.st = 'fini'; p.st = 'ancien'; } if (t && t.sat >= 60) rep(S, 2); return; }
    if (f.st === 'envoyee' && S.day > f.due) { f.st = 'retard'; news(S, `La facture ${f.n} de ${E.nom(p)} est en retard : ${E.eur(f.m)}.`); }
    if (f.st === 'retard' && S.day - f.due > 45) { f.st = 'perdue'; news(S, `La facture ${f.n} semble perdue. Dans la vraie vie, il existe une procédure d'injonction de payer.`); }
  });
  /* concurrents */
  if (E.ouvre(S.day) && chance(S, .28)) { const c = pick(S, S.conc), q = S.pros.filter(p => p.need && ['cache', 'repere', 'contact'].includes(p.st) && p.conf < 55); if (q.length) { const p = pick(S, q), vu = p.st !== 'cache'; p.st = 'pris'; p.par = c.nom; c.n++; if (vu) news(S, `${E.nom(p)} a signé avec ${c.nom}.`); } }
  if (S.day % 14 === 0) { const c = pick(S, S.conc), a = c.prix; c.prix = Math.max(5, Math.round(c.prix * (.85 + rnd(S) * .3))); if (c.prix !== a) news(S, `${c.nom} change son prix : ${E.eur(a)} devient ${E.eur(c.prix)}.`); }
  /* imprévus */
  if (E.ouvre(S.day)) {
    const prod = S.ctr.filter(t => t.st === 'prod' && t.cyc === 1 && !E.p(S, t.pid).todo && !t.ex);
    if (prod.length && chance(S, .16)) { const t = pick(S, prod), p = E.p(S, t.pid); t.ex = 1; p.todo = { k: 'extra', day: S.day, s: S.offre === 'secretaire' ? 'vous pourriez aussi me refaire ma fiche Google ?' : S.offre === 'musique' ? 'vous pourriez me faire une deuxième version, juste au cas où ?' : 'vous pourriez ajouter un petit truc en plus ?' }; news(S, `${E.nom(p)} te demande quelque chose qui n'est pas dans le devis.`); }
    else if (chance(S, .08)) {
      const x = ri(S, 0, 3);
      if (x === 0) { const m = ri(S, 30, 90); argent(S, -m, 'Dépense imprévue'); news(S, `Dépense imprévue : ${E.eur(m)}.`); }
      if (x === 1) { S.time = Math.max(60, S.time - 120); news(S, 'Panne d\'ordinateur ce matin : deux heures de perdues.'); }
      if (x === 2 && S.rep >= 55) { const q = S.ctr.filter(t => t.sat >= 65); if (q.length) reco(S, E.p(S, pick(S, q).pid)); }
      if (x === 3) { const r = S.rdv.find(r => r.day === S.day); if (r) { r.day = E.joursOuvres(S.day, 2); news(S, `${E.nom(E.p(S, r.pid))} reporte votre rendez-vous au jour ${r.day}.`); } else if (S.day > S.creux + 20) { S.creux = S.day + 7; news(S, 'Semaine creuse : les gens décrochent moins.'); } }
    }
  }
  /* échéances du mois */
  if (S.day % 30 === 0) { const cot = Math.round(S.encPeriode * E.offre(S).taux); argent(S, -S.perso, 'Charges personnelles du mois'); argent(S, -S.outils, 'Outils et téléphone'); if (cot) argent(S, -cot, 'Cotisations sociales'); news(S, `Fin de mois : ${E.eur(S.perso + S.outils)} de charges et ${E.eur(cot)} de cotisations.`); S.encPeriode = 0; }
  S.rdv.filter(r => r.day === S.day).forEach(r => news(S, `Rendez-vous aujourd'hui à ${r.h} avec ${E.nom(E.p(S, r.pid))}.`));
  if (S.day >= E.FIN) { S.fini = 'fin'; news(S, 'Les 90 jours sont passés. Place au bilan.'); }
  else if (S.cash < -1500) { S.fini = 'faillite'; news(S, 'La banque bloque ton compte : la partie s\'arrête ici.'); }
  return S;
};
E.bilan = function (S) {
  const ca = S.led.filter(l => l.ca).reduce((a, l) => a + l.m, 0), cot = S.led.filter(l => l.lib === 'Cotisations sociales').reduce((a, l) => a - l.m, 0) + Math.round(S.encPeriode * E.offre(S).taux), frais = S.led.filter(l => l.lib === 'Outils et téléphone' || l.lib === 'Dépense imprévue').reduce((a, l) => a - l.m, 0);
  return { ca, cot, frais, net: ca - cot - frais, attente: S.fac.filter(f => f.st === 'envoyee' || f.st === 'retard').reduce((a, f) => a + f.m, 0), cash: S.cash };
};
E.moy = (S, k) => { const l = S.skills[k].slice(-5); return l.length ? l.reduce((a, x) => a + x.n, 0) / l.length : null; };
/* prochaines étapes utiles, de la plus urgente à la moins urgente */
E.afaire = function (S) {
  const L = [], we = !E.ouvre(S.day);
  S.rdv.filter(r => r.day === S.day).forEach(r => L.push({ a: 'rdv:' + r.pid, t: `Aller au rendez-vous de ${r.h} avec ${E.nom(E.p(S, r.pid))}`, u: 1 }));
  if (!we) S.pros.filter(p => p.todo).forEach(p => L.push({ a: 'todo:' + p.id, t: p.todo.k === 'extra' ? `Répondre à la demande en plus de ${E.nom(p)}` : `Rappeler ${E.nom(p)}, mécontent${p.g === 'f' ? 'e' : ''}`, u: 1 }));
  S.ctr.filter(t => t.st === 'afact').forEach(t => L.push({ a: 'facture:' + t.id, t: `Envoyer la facture de ${E.nom(E.p(S, t.pid))}`, u: 1 }));
  S.pros.filter(p => p.st === 'adeviser').forEach(p => L.push({ a: 'devis:' + p.id, t: `Écrire le devis de ${E.nom(p)}, avant le jour ${p.devisAv}`, u: 1 }));
  S.fac.filter(f => f.st === 'retard' && !(f.relJ && S.day - f.relJ < 3)).forEach(f => L.push({ a: 'fiche:' + f.pid, t: `Réclamer la facture ${f.n} à ${E.nom(E.p(S, f.pid))}` }));
  S.ctr.filter(t => t.st === 'prod').forEach(t => L.push({ a: 'travail:' + t.id, t: `Travailler pour ${E.nom(E.p(S, t.pid))} (${Math.min(t.need, Math.round(t.done * 10) / 10)} h sur ${t.need}, avant le jour ${t.due})` }));
  if (!we) S.pros.filter(p => p.st === 'devis' && S.day - (p.relJ || p.devis.day) >= 2).forEach(p => L.push({ a: 'fiche:' + p.id, t: `Relancer ${E.nom(p)} pour le devis` }));
  const n = S.pros.filter(p => p.st === 'repere' || p.st === 'contact').length;
  if (!we && n) L.push({ a: 'vue:carnet', t: `Appeler un prospect du carnet (${n} en attente)` });
  if (n < 4) L.push({ a: 'chercher:annuaire', t: 'Chercher trois nouveaux prospects' });
  return L;
};
root.E = E; if (typeof module !== 'undefined') module.exports = E;
})(typeof window !== 'undefined' ? window : globalThis);
