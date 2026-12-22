/* Interface de « Premier Client ». Le moteur (E) décide, Claude (via sample) parle, ce fichier affiche. */
{
const $ = id => document.getElementById(id), app = $('app'), eur = E.eur;
let S = null, V = { n: 'titre' }, D = {}, X = {}, sample, tts, dict, dbDoc = null, dbPret = false, sauveInfo = 'local', ecoute = false, base = '', occupe = false, ctl = null;
const ST = { repere: 'À contacter', contact: 'En discussion', rdv: 'Rendez-vous pris', adeviser: 'Attend ton devis', devis: 'Devis envoyé', client: 'Client', ancien: 'Ancien client', perdu: 'Refus', pris: 'Pris par un concurrent' };
const fr = t => esc(String(t).replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0'));
const cap = s => s[0].toUpperCase() + s.slice(1), moi = p => E.nom(p);
const toast = t => { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove('on'), 4200); };

/* ---------- sauvegarde ---------- */
const CLE = 'premier-client-1'; let sale = false, ecrit = false, tmr;
const paquet = () => ({ json: JSON.stringify(S), at: S.at });
function sauver() { if (!S) return; S.at = Date.now(); try { localStorage.setItem(CLE, JSON.stringify(paquet())); } catch (e) {} sale = true; clearTimeout(tmr); tmr = setTimeout(pousser, 900); }
async function pousser() {
  if (!dbPret || ecrit || !sale || !S) return; ecrit = true; sale = false;
  try { await dbDoc.set(paquet()); sauveInfo = 'compte'; } catch (e) { sauveInfo = 'erreur'; if (e && e.code === 'unavailable') { sale = true; setTimeout(pousser, 5000 + Math.random() * 3000); } }
  ecrit = false; if (sale && sauveInfo === 'compte') pousser();
}
function relier(s) { if (s && s.cur && s.cur.pid >= 0) s.cur.p = s.pros[s.cur.pid]; return s; }
function lire(o) { try { const s = o && JSON.parse(o.json); return s && s.v === 1 && Array.isArray(s.pros) ? relier(s) : null; } catch (e) { return null; } }
async function chargerDb() {
  try {
    const c = window.claude; if (!c || !c.use) return;
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]), id = db && user && await user.id(); if (!id) return;
    dbDoc = db.doc('data/users/' + id + '/partie');
    const snap = await dbDoc.get(); if (snap.metadata && snap.metadata.fromCache) return;
    const s = snap.exists ? lire(snap.data()) : null; dbPret = true; sauveInfo = 'compte';
    if (s && (!S || (V.n === 'titre' && s.at > (S.at || 0)))) { S = s; if (V.n === 'titre') dessine(); } else if (S) { sale = true; pousser(); }
  } catch (e) { sauveInfo = 'local'; }
}

/* ---------- Claude ---------- */
const ERR = { not_granted: "Le jeu n'a pas l'autorisation d'utiliser Claude. Recharge la page pour qu'on te la redemande.", sampling_disabled: "Claude n'est pas disponible sur ce compte.", rate_limited: 'Trop de demandes, ou limite de ton abonnement atteinte. Ta partie est gardée : réessaie plus tard.', session_expired: 'Ta session a expiré. Reconnecte-toi, puis réessaie.', refused: "Claude n'a pas voulu répondre à cette phrase. Reformule-la.", absent: "Claude n'est pas joignable ici. Ouvre le jeu depuis claude.ai, connecté à ton compte." };
async function demander(prompt, court) {
  if (sample === undefined) sample = window.claude && window.claude.use ? await window.claude.use('sample') : null;
  if (!sample) { sample = undefined; throw { code: 'absent' }; }
  S && (S.conv = (S.conv || 0) + 1); ctl = new AbortController();
  return sample.json(prompt, Object.assign({ cache: false, signal: ctl.signal }, court ? { effort: 'low' } : {}));
}
const erreur = e => ERR[e && e.code] || "La réponse n'est pas arrivée correctement. Rien n'est perdu : réessaie.";

/* ---------- sons et voix ---------- */
let ac; function sonne() { if (S.muet) return; try { ac = ac || new AudioContext(); [0, .45].forEach(d => [440, 480].forEach(f => { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + d; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.05, t + .02); g.gain.setValueAtTime(.05, t + .3); g.gain.linearRampToValueAtTime(0, t + .35); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .4); })); } catch (e) {} }
const voixOn = () => S.voix !== false; // la voix est active d'office
let parleEux = false, sonPlateforme = false, sonOn = false;
function dit(p, t) {
  if (!tts || !voixOn() || (sonPlateforme && !sonOn)) return;
  tts.speak(t, { voice: ['buttery', 'airy', 'glassy', 'rounded'][p.face % 4], language: 'fr' }).catch(e => {
    const c = e && e.code; if (c === 'not_granted' || c === 'unavailable') { tts = null; parleEux = false; if (V.n === 'conv' && !occupe) dessine(); toast('La voix n\'est pas disponible. Le texte reste à l\'écran.'); }
    if (c === 'rate_limited' || c === 'upstream_error') toast('La voix a coupé. Lis la réplique à l\'écran.');
  });
}
const tais = () => { if (tts) tts.stop().catch(() => {}); };
/* met à jour l'état de l'appel sans redessiner (le texte en cours de dictée est gardé) */
function etatAppel() {
  if (V.n !== 'conv' || !S.cur || !$('etat')) return; const n = S.cur.p.prenom, b = $('bmic'), z = $('visage');
  $('etat').textContent = occupe ? `${n} réfléchit…` : ecoute ? 'Je t\'écoute. Prends ton temps.' : parleEux ? `${n} parle…` : dict ? 'À toi. Appuie, puis parle.' : 'À toi. Pour parler, touche le micro de ton clavier.';
  if (z) z.classList.toggle('parle', parleEux);
  if (b) { b.textContent = ecoute ? 'J\'ai fini' : 'Parler'; b.classList.toggle('on', ecoute); b.disabled = occupe; $('bann').hidden = !ecoute; }
}
/* le micro doit s'ouvrir directement dans le clic, sans rien attendre avant */
function micro() {
  if (!dict || occupe) return;
  if (ecoute) return finDictee(true);
  const z = $('dire'); base = z.value ? z.value.trim() + ' ' : ''; $('err').innerHTML = ''; tais();
  dict.start({ language: 'fr' }).catch(e => {
    const c = e && e.code; if (c === 'stopped') return;
    if (c === 'not_granted' || c === 'unavailable') { dict = null; if (V.n === 'conv' && !occupe) dessine(); return toast('Micro indisponible ou refusé. Écris ta réponse, ou utilise le micro de ton clavier.'); }
    toast(c === 'dismissed' ? 'Autorise le micro pour pouvoir parler.' : 'Le micro n\'a pas démarré. Réessaie.');
  });
}
async function finDictee(envoie) {
  const c = S.cur; try { await dict.stop(); } catch (e) {} if (S.cur !== c || V.n !== 'conv' || occupe) return; const z = $('dire');
  if (!envoie) { z.value = D.dire = base = ''; return; }
  if (z.value.trim()) parle(z.value); else toast('Je n\'ai rien entendu. Réessaie.');
}

/* ---------- morceaux d'affichage ---------- */
const btn = (a, t, c = '', dis = '') => `<button class="b ${c}" data-a="${a}" ${dis ? `disabled title="${esc(dis)}"` : ''}>${t}</button>`;
const pts = n => `<span class="pts" role="img" aria-label="${n} sur 5">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= Math.round(n) ? 'on' : ''}"></i>`).join('')}</span>`;
function barre(retour) {
  const h = Math.floor(S.time / 60), m = S.time % 60;
  return `<header class="barre">${retour ? btn('vue:' + (retour === true ? 'bureau' : retour), '← ' + (retour === true ? 'Bureau' : 'Retour')) : ''}<span><b>${cap(E.jour(S.day))}</b><br><span style="font-size:14px">jour ${S.day} sur ${E.FIN}</span></span><b>${eur(S.cash)}</b>
<span class="jauge" style="--v:${S.time / S.tpj * 100}%">${h} h ${String(m).padStart(2, '0')}<i></i></span><span class="jauge" style="--v:${S.nrj}%">Énergie ${Math.round(S.nrj)}<i></i></span>
${S.fini ? btn('vue:bilan', 'Voir le bilan', 'p pousse') : btn('dormir', 'Terminer la journée', 'p pousse')}</header>`;
}
const page = (t, corps, retour = true) => barre(retour) + `<main><h1>${t}</h1>${corps}</main>`;
const lp = (p, extra) => `<button class="ligne" data-a="fiche:${p.id}">${A.face(p, p.st === 'perdu' ? 'agace' : p.st === 'client' ? 'content' : 'neutre')}<span><b>${esc(moi(p))}</b><small>${esc(p.firme)}, ${esc(p.metier)}</small></span>${extra || `<span class="et ${p.st === 'client' ? 'bon' : p.st === 'perdu' || p.st === 'pris' ? 'mal' : ''}">${ST[p.st]}</span>`}</button>`;
const champ = (id, lab, val, attr = '', aide = '') => `<label for="${id}">${lab}<input id="${id}" value="${esc(val)}" ${attr}>${aide ? `<small>${aide}</small>` : ''}</label>`;
const zone = (id, lab, ph, aide = '') => `<label for="${id}">${lab}<textarea id="${id}" placeholder="${esc(ph)}" maxlength="1500"></textarea>${aide ? `<small>${aide}</small>` : ''}</label>`;

/* ---------- vues ---------- */
const VUES = {
  titre() {
    const f = i => A.face({ prenom: 'Personnage', g: i % 2 ? 'f' : 'm', face: [1207, 4418, 2925][i] }, ['neutre', 'mefiant', 'content'][i]);
    return `<div class="titre"><div class="haut"><h1>Premier Client</h1><p style="font-size:19px">Quatre-vingt-dix jours pour trouver des clients, vendre et te faire payer. Les personnages sont joués par Claude : ils hésitent, se souviennent et disent parfois non.</p><div class="rang">${S ? btn('continuer', S.fini ? 'Voir mon bilan' : `Continuer, jour ${S.day}`, 'p') : ''}${btn('vue:creer', S ? 'Nouvelle partie' : 'Commencer', S ? '' : 'p')}</div></div><div class="sc">${f(0)}${A.obj.tel()}${f(1)}${f(2)}</div></div>`;
  },
  creer() {
    const libre = D['r-offre'] === 'libre';
    return `<main><div class="rang">${btn('vue:titre', '← Retour')}</div><h1>Prépare ta partie</h1>${S && !S.fini ? '<p class="err">Commencer efface ta partie en cours.</p>' : ''}<form id="f-creer">
${champ('n-nom', 'Ton prénom', '', 'required maxlength="30" autocomplete="given-name"')}
<fieldset class="choix"><legend>Ce que tu vends</legend>${[['secretaire', 'Secrétaire IA', 'Répondre aux appels manqués des artisans, par abonnement.'], ['musique', 'Musique', 'Cours, prestations en live et musique sur commande.'], ['libre', 'Mon idée', 'Décris ton offre, Claude imagine ton marché.']].map((x, i) => `<label><input type="radio" name="offre" id="r-${x[0]}" value="${x[0]}" ${(D['r-offre'] || 'secretaire') === x[0] ? 'checked' : ''}><b>${x[1]}</b><small>${x[2]}</small></label>`).join('')}</fieldset>
<div id="z-libre" ${libre ? '' : 'hidden'} style="display:${libre ? 'grid' : 'none'};gap:16px">${champ('l-nom', 'Nom de ton offre', '', 'maxlength="60"')}${zone('l-desc', 'Ce que tu fais, et pour qui', 'Je crée des sites simples pour des associations.')}<div class="g2">${champ('l-prix', 'Prix habituel, en euros', 200, 'type="number" min="5" max="20000"')}<label for="l-rec">Paiement<select id="l-rec"><option value="0">Une seule fois</option><option value="1">Tous les mois</option></select></label></div></div>
<fieldset class="choix"><legend>Difficulté</legend>${[['doux', 'Doux', 'Les gens sont patients. Pour commencer.'], ['realiste', 'Réaliste', 'Beaucoup de non, comme dans la vraie vie.'], ['dur', 'Dur', 'Gens pressés, méfiants, peu disponibles.']].map((x, i) => `<label><input type="radio" name="diff" id="d-${x[0]}" value="${x[0]}" ${(D['r-diff'] || 'doux') === x[0] ? 'checked' : ''}><b>${x[1]}</b><small>${x[2]}</small></label>`).join('')}</fieldset>
<div class="g2">${champ('n-budget', 'Argent de départ', 1000, 'type="number" min="0" max="20000"')}${champ('n-perso', 'Tes charges par mois', 700, 'type="number" min="0" max="5000"', 'Loyer, courses, transport.')}${champ('n-heures', 'Heures par jour pour ton activité', 5, 'type="number" min="2" max="10"')}</div>
<div id="err"></div><div class="rang"><button class="b p" ${occupe ? 'disabled' : ''}>${occupe ? 'Claude imagine ton marché…' : 'Ouvrir mon activité'}</button></div></form></main>`;
  },
  bureau() {
    const L = E.afaire(S), nl = S.mails.filter(m => !m.lu).length, tel = appelables().length, r = S.time / S.tpj, o = (k, a, t, svg, n) => `<button class="o ${k}" data-a="vue:${a}">${svg}${t}${n ? `<span class="pastille">${n}</span>` : ''}</button>`;
    return barre() + `<div class="mur"><div>${o('', 'agenda', 'Agenda', A.obj.agenda(S.day), S.rdv.length)}<div class="fen">${A.fenetre(r)}</div>${o('', 'marche', 'Marché', A.obj.marche())}</div></div>
<div class="bois"><div>${o('', 'tel', 'Téléphone', A.obj.tel(), tel)}${o('', 'carnet', 'Prospects', A.obj.carnet())}${o('', 'mails', 'E-mails', A.obj.mails(nl), nl)}${o('', 'banque', 'Banque', A.obj.banque())}${o('', 'entrainement', 'Progrès', A.obj.entrainement())}</div></div>
<main class="deux"><section><h2>À faire</h2>${S.fini ? `<p>La partie est terminée.</p>` : ''}<div class="liste">${!S.tuto && !S.fini ? `<button class="ligne u" data-a="tuto"><span><b>T'échauffer avec Karim</b><small>Cinq minutes au téléphone, sans rien vendre. Aucun risque pour ta partie.</small></span></button>` : ''}${L.slice(0, 7).map(x => `<button class="ligne ${x.u ? 'u' : ''}" data-a="${x.a}"><span>${esc(x.t)}</span></button>`).join('')}</div>${L.length ? '' : '<p>Rien d\'urgent. Repose-toi ou prépare la suite.</p>'}${E.ouvre(S.day) && !S.fini ? `<div class="rang">${btn('boulot', 'Faire un petit boulot aujourd\'hui (+70 €)', '', S.time < S.tpj ? 'À décider le matin' : '')}</div>` : ''}</section>
<section><h2>Ce matin</h2>${S.news.length ? `<ul class="liste">${S.news.map(n => `<li>${esc(n)}</li>`).join('')}</ul>` : '<p>Rien de neuf.</p>'}${missionCarte()}<div class="rang">${btn('vue:reglages', 'Réglages et règles')}</div></section></main>`;
  },
  tel() { const l = appelables(); return page('Qui veux-tu appeler ?', `<p>${E.ouvre(S.day) ? 'Un appel prend 20 minutes, même quand personne ne décroche.' : 'C\'est le week-end : personne ne répond.'}</p><div class="liste">${l.map(p => lp(p)).join('') || '<p>Personne à appeler aujourd\'hui. Cherche de nouveaux prospects.</p>'}</div>${chercher()}`); },
  carnet() {
    const F = [['tous', 'Tous', p => 1], ['act', 'En cours', p => ['repere', 'contact', 'rdv', 'adeviser', 'devis'].includes(p.st)], ['cli', 'Clients', p => ['client', 'ancien'].includes(p.st)], ['non', 'Fermés', p => ['perdu', 'pris'].includes(p.st)]], f = X.filtre || 'act', l = S.pros.filter(p => p.st !== 'cache').filter(F.find(x => x[0] === f)[2]).sort((a, b) => b.vu - a.vu);
    return page('Carnet de prospects', chercher() + `<div class="puces">${F.map(x => `<button data-a="filtre:${x[0]}" aria-pressed="${f === x[0]}">${x[1]}</button>`).join('')}</div><div class="liste">${l.map(p => lp(p)).join('') || '<p>Personne ici pour l\'instant.</p>'}</div>`);
  },
  fiche(id) {
    const p = E.p(S, id), a = (k, t, s, c, no) => `<button class="b ${c || ''}" data-a="${k}:${id}" ${no ? 'disabled' : ''}>${t}<small>${no ? esc(no) : s}</small></button>`, act = [], con = (h) => p.appelJ === S.day ? 'Déjà tenté aujourd\'hui' : E.peut(S, ...E.COUT[h], true);
    const t = S.ctr.find(x => x.pid === p.id && x.st !== 'fini'), fr = S.fac.find(f => f.pid === p.id && f.st === 'retard'), rj = S.rdv.find(r => r.pid === p.id);
    if (p.todo) act.push(a('todo', p.todo.k === 'extra' ? 'Répondre à sa demande' : 'L\'appeler pour régler le problème', '20 min', 'p', con('appel')));
    if (['repere', 'contact'].includes(p.st)) { act.push(a('appel', 'Appeler', '20 min', 'p', con('appel')), a('visite', 'Passer sur place', '1 h, plus de chances de le voir', '', con('visite'))); if (!p.part) act.push(a('mail', 'Écrire un e-mail', '20 min', '', E.mailPossible(S, p))); }
    if (!p.clue && ['repere', 'contact', 'rdv', 'adeviser'].includes(p.st)) act.push(a('info', 'Se renseigner', '25 min, avant de le contacter', '', E.peut(S, ...E.COUT.info)));
    if (rj) act.push(a('rdv', 'Aller au rendez-vous', '1 h 15', 'p', rj.day === S.day ? E.peut(S, E.COUT.rdv[0], 0) : `Le jour ${rj.day}, à ${rj.h}`));
    if (p.st === 'adeviser') act.push(a('devis', 'Écrire le devis', `45 min, avant le jour ${p.devisAv}`, 'p', E.peut(S, ...E.COUT.devis)));
    if (p.st === 'devis') act.push(a('nego', 'Appeler au sujet du devis', '20 min', 'p', p.devis.day === S.day ? 'Laisse-lui au moins une nuit' : con('appel')), a('relance', 'Relance courte par e-mail', '10 min', '', S.day - (p.relJ || p.devis.day) < 2 ? 'Attends deux jours' : E.peut(S, ...E.COUT.relance)));
    if (t && t.st === 'prod') act.push(a('travail', 'Travailler une heure', `${t.done.toFixed(1).replace('.', ',')} h sur ${t.need}`, 'p', E.peut(S, ...E.COUT.travail)).replace(`travail:${id}`, `travail:${t.id}`));
    if (t && t.st === 'afact') act.push(a('facture', 'Envoyer la facture', '20 min', 'p', E.peut(S, ...E.COUT.facture)).replace(`facture:${id}`, `facture:${t.id}`));
    if (fr) act.push(a('impaye', 'L\'appeler pour l\'impayé', eur(fr.m), 'p', con('appel')), a('relfac', fr.rel ? 'Mise en demeure écrite' : 'Relance écrite', '10 min', '', fr.relJ && S.day - fr.relJ < 3 ? 'Relancé récemment' : E.peut(S, ...E.COUT.relance)));
    if (['client', 'ancien'].includes(p.st) && !p.suiteOk && S.fac.some(f => f.pid === p.id && f.st === 'payee')) act.push(a('suite', 'Demander un avis ou un contact', '20 min', '', con('appel')));
    return barre('carnet') + `<main><div class="fiche"><div>${A.face(p, p.todo && p.todo.k === 'mecontent' ? 'agace' : p.st === 'client' ? 'content' : 'neutre')}</div><section><h1>${esc(moi(p))}</h1><div class="rang"><span class="et">${ST[p.st]}</span>${p.reco ? '<span class="et bon">Contact chaud</span>' : ''}</div>
<dl><dt>Activité</dt><dd>${esc(p.firme)}, ${esc(p.metier)}</dd><dt>Lieu</dt><dd>${esc(p.lieu)}</dd><dt>Tes recherches</dt><dd>${p.clue ? `Aujourd'hui : ${esc(p.sol)}. On dit de cette personne : ${esc(p.carac)}.` : 'Rien pour l\'instant'}</dd><dt>Son problème</dt><dd>${p.probOk ? `${esc(cap(p.prob))}.` : 'Tu ne le connais pas encore'}</dd>${p.devis ? `<dt>Devis</dt><dd>${eur(p.devis.prix)}${p.rec ? ' par mois' : ''}, ${({ envoye: 'en attente', signe: 'signé', refuse: 'refusé' })[p.devis.st]}. ${esc(p.devis.fait)}</dd>` : ''}${p.par ? `<dt>Concurrent</dt><dd>${esc(p.par)}</dd>` : ''}</dl><div class="actions">${act.join('')}</div></section></div>
${p.mem.length ? `<section><h2>Votre histoire</h2><ul class="liste">${p.mem.slice().reverse().map(m => `<li>${esc(m)}</li>`).join('')}</ul></section>` : ''}</main>`;
  },
  mail(id) {
    const p = E.p(S, id); if (X.mail) return page('E-mail envoyé', `<section class="cle"><div class="rang"><b>Qualité du message</b>${pts(X.mail.note)}</div><p>${esc(X.mail.conseil)}</p></section><p>La réponse, s'il y en a une, arrivera dans les prochains jours. La plupart des e-mails restent sans réponse, même les bons.</p><div class="rang">${btn('fiche:' + id, 'Revenir à la fiche')}</div>`, 'carnet');
    return page(`Écrire à ${esc(moi(p))}`, `<form id="f-mail" data-id="${id}">${champ('m-objet', 'Objet', '', 'required maxlength="120"')}${zone('m-corps', 'Message', 'Bonjour…', 'Court, une seule demande, et dis qui tu es.')}<div id="err"></div><div class="rang"><button class="b p" ${occupe ? 'disabled' : ''}>${occupe ? 'Envoi…' : 'Envoyer'}</button></div></form>`, 'carnet');
  },
  mails() { return page('E-mails', `<div class="liste">${S.mails.map(m => `<details ${X.lu === m.id ? 'open' : ''}><summary>${m.lu ? '' : '● '}${esc(m.de)} : ${esc(m.sujet)}, jour ${m.day}</summary><p style="white-space:pre-wrap">${esc(m.corps)}</p>${m.pid != null ? `<p style="margin-top:10px">${btn('fiche:' + m.pid, 'Ouvrir la fiche')}</p>` : ''}</details>`).join('') || '<p>Ta boîte est vide.</p>'}</div>`); },
  agenda() {
    const d0 = S.day - (S.day - 1) % 7, J = Array.from({ length: 14 }, (_, i) => d0 + i), ev = d => S.rdv.filter(r => r.day === d).map(r => `Rendez-vous ${r.h}, ${moi(E.p(S, r.pid))}`).concat(S.ctr.filter(t => t.st === 'prod' && t.due === d).map(t => `Livrer ${moi(E.p(S, t.pid))}`), S.pros.filter(p => p.st === 'adeviser' && p.devisAv === d).map(p => `Devis ${moi(p)}`), S.fac.filter(f => f.st === 'envoyee' && f.due === d).map(f => `Échéance ${f.n}`), d % 30 === 0 ? ['Charges du mois'] : []);
    return page('Agenda', `<div class="sem">${J.map(d => `<div class="${d === S.day ? 'auj' : ''} ${E.ouvre(d) ? '' : 'we'}"><b>${cap(E.jour(d)).slice(0, 3)}. ${d}</b>${ev(d).map(x => `<span>${esc(x)}</span>`).join('')}</div>`).join('')}</div>`);
  },
  banque() {
    const b = E.bilan(S), etf = { envoyee: 'En attente', payee: 'Payée', retard: 'En retard', perdue: 'Perdue' };
    return page('Banque', `<div class="chiffres"><div><b>${eur(S.cash)}</b>sur le compte</div><div><b>${eur(b.ca)}</b>encaissé des clients</div><div><b>${eur(b.attente)}</b>facturé, pas encore reçu</div><div><b>${eur(b.net)}</b>bénéfice, cotisations et frais déduits</div></div><p class="pt">Tes charges personnelles de ${eur(S.perso)} et tes outils à ${eur(S.outils)} partent tous les 30 jours. Les cotisations se calculent sur ce que tu as encaissé.</p>
<div class="deux"><section><h2>Factures</h2><div class="liste">${S.fac.slice().reverse().map(f => `<button class="ligne" data-a="fiche:${f.pid}"><span><b>${f.n}, ${esc(moi(E.p(S, f.pid)))}</b><small>${eur(f.m)}, à payer avant le jour ${f.due}</small></span><span class="et ${f.st === 'payee' ? 'bon' : f.st === 'envoyee' ? '' : 'mal'}">${etf[f.st]}</span></button>`).join('') || '<p>Aucune facture pour l\'instant.</p>'}</div></section><section><h2>Mouvements</h2><div class="liste">${S.led.slice(0, 40).map(l => `<div class="rang"><span style="flex:1">${esc(l.lib)}<small>, jour ${l.day}</small></span><b style="color:var(--${l.m > 0 ? 'bon' : 'mal'})">${l.m > 0 ? '+' : ''}${eur(l.m)}</b></div>`).join('') || '<p>Rien n\'a bougé.</p>'}</div></section></div>`);
  },
  marche() {
    const o = E.offre(S), vu = S.pros.filter(p => p.st !== 'cache').length, mx = Math.max(o.prix, ...S.conc.map(c => c.prix));
    return page('Le marché', `<section><h2>Prix pratiqués</h2>${S.conc.map(c => [c.nom, c.prix, c.style + ', ' + c.n + ' clients']).concat([['Repère', o.prix, 'prix courant pour cette offre']]).map(x => `<div class="br"><b>${esc(x[0])}</b><span><i style="--v:${x[1] / mx * 100}%;display:block"></i><small>${esc(x[2])}</small></span><b>${eur(x[1])}</b></div>`).join('')}</section><section><h2>Ta place</h2><div class="chiffres"><div><b>${vu} sur ${S.pros.length}</b>prospects repérés</div><div><b>${S.ctr.filter(t => t.st !== 'fini').length}</b>contrats en cours</div><div><b>${S.pros.filter(p => p.st === 'pris').length}</b>pris par un concurrent</div><div><b>${Math.round(S.rep)} sur 100</b>réputation</div></div><p>Environ quatre prospects sur dix n'ont pas besoin de toi. Le savoir vite te fait gagner du temps.</p></section>`);
  },
  entrainement() {
    const m = Object.keys(E.SKILLS).map(k => [k, E.moy(S, k)]), f = m.filter(x => x[1] != null).sort((a, b) => a[1] - b[1])[0], faible = f ? f[0] : 'ecoute';
    return page('Tes progrès', `<div class="deux"><section><h2>Compétences</h2>${m.map(([k, v]) => `<div class="note"><b>${E.SKILLS[k]}</b>${v == null ? '<span class="pt">pas testée</span>' : pts(v)}<small>${v == null ? '' : S.skills[k].slice(-8).map(x => x.n).join(' → ')}</small></div>`).join('')}<p class="pt">Les dernières notes, de la plus ancienne à la plus récente.</p></section>
<section class="cle"><h2>${S.brav} points de courage</h2><p>Ils comptent ce que tu as osé, même quand la réponse était non.</p>${Object.entries(S.bravLog).map(([k, n]) => `<div class="rang"><span>${esc(k)}</span><b class="pousse">${n}</b></div>`).join('')}</section></div>
<section><h2>Exercices courts</h2><p>Une situation, une réponse, un conseil. ${f ? `Je te conseille « ${E.SKILLS[faible]} ».` : ''}</p><div class="puces">${m.map(([k]) => `<button data-a="exo:${k}" aria-pressed="${k === faible}">${E.SKILLS[k]}</button>`).join('')}<button data-a="tuto">Appel avec Karim</button></div></section>
<section><h2>Missions dans la vraie vie</h2>${T.missions.slice(0, Math.min(13, Math.ceil(S.day / 7))).map((t, i) => missionLigne(t, i)).reverse().join('')}</section>
${S.debriefs.length ? `<section><h2>Derniers débriefs</h2><div class="liste">${S.debriefs.map((d, i) => `<button class="ligne" data-a="revoir:${i}"><span><b>${esc(d.nom)}</b><small>${E.KINDS[d.kind].nom}, jour ${d.day}</small></span><span class="et ${d.res.ok ? 'bon' : ''}">${esc(d.res.titre)}</span></button>`).join('')}</div></section>` : ''}`);
  },
  exo(k) {
    const l = T.exos[k], i = (X.exoN || 0) % l.length, r = X.exo;
    return page(E.SKILLS[k], `<blockquote>${esc(l[i])}</blockquote><form id="f-exo" data-k="${k}">${zone('x-rep', 'Ta réponse', 'Écris comme tu parlerais.')}<div id="err"></div>${r ? '' : `<div class="rang"><button class="b p" ${occupe ? 'disabled' : ''}>${occupe ? 'Claude lit ta réponse…' : 'Avoir un avis'}</button></div>`}</form>${r ? `<section class="cle"><div>${pts(r.n)}</div>${r.bien ? `<p>${esc(r.bien)}</p>` : ''}<p><b>À améliorer :</b> ${esc(r.ameliorer)}</p><p><b>Par exemple :</b> « ${esc(r.exemple)} »</p></section><div class="rang">${btn('exore:' + k, 'Réessayer')}${btn('exonext:' + k, 'Situation suivante', 'p')}</div>` : ''}`, 'entrainement');
  },
  devis(id) {
    const p = E.p(S, id);
    return page(`Devis pour ${esc(moi(p))}`, `${p.probOk ? `<p>Son problème : ${esc(p.prob)}.</p>` : '<p class="err">Tu ne connais pas son vrai problème. Ton devis aura moins de poids.</p>'}<form id="f-devis" data-id="${id}">${zone('q-fait', 'Ce que je fais', 'Décris le résultat pour lui, avec des mots simples.')}${zone('q-exclu', 'Ce qui n\'est pas compris', 'Par exemple : toute modification après validation.', 'Cette ligne te protège quand on te demande « juste un petit truc en plus ».')}<div class="g2">${champ('q-prix', `Prix en euros${p.rec ? ', par mois' : ''}`, '', 'type="number" min="1" max="50000" required inputmode="numeric"', `Prix courant : environ ${eur(p.ref)}.`)}<label for="q-ac">Acompte<select id="q-ac"><option value="0">Aucun</option><option value="30">30 %</option><option value="50">50 %</option></select></label>${champ('q-delai', 'Délai de livraison, en jours', 14, 'type="number" min="1" max="60"')}<label for="q-paie">Paiement<select id="q-paie"><option value="0">À réception</option><option value="15">Sous 15 jours</option><option value="30">Sous 30 jours</option></select></label></div><p class="pt">Compte environ ${E.offre(S).heures[0]} heures de travail${p.rec ? `, puis ${String(E.offre(S).heures[1]).replace('.', ',')} heures par mois` : ''}.</p><div class="rang"><button class="b p">Envoyer le devis</button></div></form>`, 'carnet');
  },
  facture(cid) {
    const t = S.ctr.find(x => x.id === +cid), p = t && E.p(S, t.pid), r = X.fac;
    if (r) return page('Facture envoyée', r.ok ? `<section class="cle"><h2>Facture complète</h2><p>${r.f.n}, ${eur(r.f.m)}, à payer avant le jour ${r.f.due}. L'argent comptera quand il sera sur ton compte.</p></section><div class="rang">${btn('vue:bureau', 'Retour au bureau', 'p')}</div>` : `<section class="cle"><h2>Le client te la renvoie</h2>${r.manque.length ? `<p><b>Il manquait :</b> ${r.manque.map(esc).join(' ; ')}.</p>` : ''}${r.trop.length ? `<p><b>En trop :</b> ${r.trop.map(esc).join(' ; ')}.</p>` : ''}<p>Tu la corriges, mais le paiement prendra plusieurs jours de plus.</p></section><div class="rang">${btn('vue:bureau', 'Retour au bureau', 'p')}</div>`);
    const M = E.MENTIONS.slice().sort((a, b) => (a[0].charCodeAt(1) * 7 + t.id) % 11 - (b[0].charCodeAt(1) * 7 + t.id) % 11);
    return page(`Facture pour ${esc(moi(p))}`, `<div class="chiffres"><div><b>${eur(E.montant(t))}</b>à payer${t.acOk && t.cyc === 1 && t.ac ? `, acompte de ${eur(t.ac)} déduit` : ''}</div></div><p>${p.part ? 'Ce client est un particulier.' : 'Ce client est un professionnel.'} Coche ce qui doit figurer sur la facture. Attention, tout n'est pas bon à prendre.</p><form id="f-facture" data-id="${cid}"><div class="liste coche">${M.map(m => `<label><input type="checkbox" id="k-${m[0]}" value="${m[0]}">${esc(m[1])}</label>`).join('')}</div><div class="rang"><button class="b p">Envoyer la facture</button></div></form>`);
  },
  conv() {
    const c = S.cur, p = c.p, k = E.KINDS[c.kind], H = T.indices[c.kind];
    return `<div class="conv"><aside class="lui"><div id="visage">${A.face(p, c.humeur)}</div><div><h2>${esc(moi(p))}</h2><p>${esc(p.firme)}</p><p style="margin-top:8px"><b>${k.nom}.</b> ${k.but}</p></div>${c.indices ? `<p class="indice">${H.slice(0, c.indices).map(esc).join('<br><br>')}</p>` : ''}<div class="rang">${btn('indice', c.indices >= H.length ? 'Plus d\'indice' : 'Pause, un indice', '', c.indices >= H.length ? 'Tu les as tous' : '')}${btn('raccrocher', c.kind === 'rdv' || c.kind === 'visite' ? 'Prendre congé' : 'Raccrocher')}${tts ? (voixOn() ? btn('reecouter', 'Réécouter') : '') + (sonPlateforme ? '' : btn('voix', voixOn() ? 'Couper la voix' : 'Activer la voix')) : ''}</div><span id="son"></span></aside>
<div class="fil"><div class="bulles" id="bulles" aria-live="polite">${c.turns.map(t => `<div class="bu ${t.q}">${fr(t.t)}</div>`).join('')}</div><form class="dire" id="f-dire"><div id="err"></div><p id="etat" role="status"></p>${dict ? '<div class="rang micro"><button type="button" class="b p" data-a="micro" id="bmic">Parler</button><button type="button" class="b" data-a="annuler" id="bann" hidden>Effacer</button></div>' : ''}<div class="rang ecrit"><textarea id="dire" aria-label="Ta réponse" maxlength="1500" placeholder="${dict ? 'Ou écris ici' : 'Écris comme tu parlerais'}"></textarea><button class="b ${dict ? '' : 'p'}" id="benv">Envoyer</button></div></form></div></div>`;
  },
  debrief() {
    const o = X.deb, d = o.d, c = o.c;
    return `<div class="res"><div>${A.face(c.p, c.humeur)}<div><h1>${esc(o.res.titre)}</h1><p style="margin-top:8px">${esc(o.res.texte)}</p></div></div></div><main>${o.err ? `<div class="err"><p>${esc(o.err)}</p>${btn('redeb', 'Réessayer l\'analyse')}</div>` : !d && c.n ? '<p>Claude relit votre échange. Compte quelques secondes…</p>' : ''}
${d ? `<div class="deux"><section>${d.citation ? `<h2>Ce qui a marché</h2><blockquote>« ${esc(d.citation)} »</blockquote>` : '<h2>Le point de départ</h2>'}<p>${esc(d.pourquoi)}</p><h2 style="margin-top:14px">Ce que ${esc(c.p.prenom)} pensait</h2><p>${esc(d.pensee)}</p><h2 style="margin-top:14px">Toi ou la chance ?</h2><p>${esc(d.part_de_chance)}</p></section><section class="cle"><h2>À travailler</h2><p>${esc(d.ameliorer)}</p><p><b>Tu aurais pu dire :</b></p><blockquote>« ${esc(d.reformulation)} »</blockquote></section></div>
<section><h2>Tes notes</h2>${Object.entries(d.notes).map(([k, x]) => `<div class="note"><b>${E.SKILLS[k]}</b>${pts(x.n)}<small>${esc(x.preuve)}</small></div>`).join('')}<p class="pt">Une compétence qui n'a pas été testée n'est pas notée.</p></section>` : ''}
<div class="rang">${c.n && !o.vieux ? btn('rejouer', 'Rejouer cet échange') : ''}${btn(o.vieux ? 'vue:entrainement' : 'vue:bureau', 'Continuer', 'p')}</div><details><summary>Relire la conversation</summary><div class="bulles">${c.turns.map(t => `<div class="bu ${t.q}">${fr(t.t)}</div>`).join('')}</div></details></main>`;
  },
  bilan() {
    const b = E.bilan(S), m = Object.keys(E.SKILLS).map(k => [k, S.skills[k]]).filter(x => x[1].length), dif = m.map(([k, l]) => [k, l.slice(-3).reduce((a, x) => a + x.n, 0) / Math.min(3, l.length) - l.slice(0, 3).reduce((a, x) => a + x.n, 0) / Math.min(3, l.length), E.moy(S, k)]), best = dif.slice().sort((a, b) => b[2] - a[2])[0], bas = dif.slice().sort((a, b) => a[2] - b[2])[0];
    return page(S.fini === 'faillite' ? 'Le compte est bloqué' : 'Tes 90 jours', `<p style="font-size:19px">${S.stats.appels} contacts tentés, ${S.stats.non} refus encaissés, ${S.stats.devis} devis envoyés, ${S.stats.signes} signés.</p><div class="chiffres"><div><b>${eur(b.ca)}</b>encaissé des clients</div><div><b>${eur(b.net)}</b>bénéfice réel sur la période</div><div><b>${eur(S.cash - S.dep)}</b>d'écart avec ton argent de départ</div><div><b>${S.brav}</b>points de courage</div></div>
<div class="deux"><section><h2>Compétences</h2>${dif.map(([k, d, v]) => `<div class="note"><b>${E.SKILLS[k]}</b>${pts(v)}<small>${S.skills[k].length < 4 ? 'Pas assez de notes pour voir une évolution' : d > .3 ? 'En progrès' : d < -.3 ? 'En baisse' : 'Stable'}</small></div>`).join('') || '<p>Aucune conversation analysée.</p>'}</section><section class="cle"><h2>À garder pour la suite</h2>${best ? `<p><b>Ton appui :</b> ${E.SKILLS[best[0]].toLowerCase()}.</p><p><b>Ton prochain chantier :</b> ${E.SKILLS[bas[0]].toLowerCase()}.</p>` : ''}<p>Missions faites dans la vraie vie : ${Object.values(S.missions).filter(x => x.ok).length}. C'est le chiffre qui compte le plus.</p></section></div><p>Gagner ici ne prédit pas tes revenus réels. Le jeu simplifie le marché, le temps et les gens.</p><div class="rang">${btn('vue:creer', 'Nouvelle partie', 'p')}${btn('vue:entrainement', 'Continuer les exercices')}</div>`);
  },
  reglages() {
    return page('Réglages et règles', `<section><h2>Partie</h2><p>${({ compte: 'Ta partie est enregistrée sur ton compte Claude, en privé.', local: 'Ta partie est enregistrée sur cet appareil seulement.', erreur: 'Le dernier enregistrement en ligne a échoué. Une copie reste sur cet appareil.' })[sauveInfo]} Tu as fait ${S.conv || 0} demandes à Claude : une par réplique, une par débrief.</p><div class="rang">${btn('muet', S.muet ? 'Activer la sonnerie' : 'Couper la sonnerie')}${tts ? btn('voix', voixOn() ? 'Couper la voix' : 'Faire parler les personnages') : ''}${btn('vue:titre', 'Écran d\'accueil')}</div>${tts ? '' : '<p class="pt">La voix des personnages n\'est pas disponible dans cette fenêtre.</p>'}</section>
<section><h2>Les règles françaises du jeu</h2><p>Vérifiées en ${E.REGLES.date}, et simplifiées. Contrôle toujours avant de les appliquer pour de vrai.</p><dl style="grid-template-columns:minmax(0,1fr)">${E.REGLES.lignes.map(l => `<div><dt><b>${l[0]}</b></dt><dd>${l[1]}</dd></div>`).join('')}</dl></section>`);
  }
};
const appelables = () => S.pros.filter(p => p.appelJ !== S.day && (p.todo || ['repere', 'contact'].includes(p.st) || p.st === 'devis' && p.devis.day < S.day || S.fac.some(f => f.pid === p.id && f.st === 'retard')));
const chercher = () => { const n = how => E.peut(S, ...E.COUT[how], how !== 'annuaire'); return `<div class="actions"><button class="b" data-a="chercher:annuaire" ${n('annuaire') ? 'disabled' : ''}>Chercher en ligne<small>45 min, trois noms</small></button><button class="b" data-a="chercher:terrain" ${n('terrain') ? 'disabled' : ''}>Aller sur le terrain<small>1 h 30, trois noms avec des indices</small></button><button class="b" data-a="chercher:reseau" ${n('reseau') ? 'disabled' : ''}>Demander à ton réseau<small>1 h, un contact chaud</small></button></div>`; };
const missionLigne = (t, i) => { const m = S.missions[i]; return `<div class="ligne" style="flex-wrap:wrap"><span><b>Semaine ${i + 1}</b><small>${esc(t)}</small>${m && m.ok ? `<small>Ton retour : ${esc(m.note)}</small>` : ''}</span>${m && m.ok ? '<span class="et bon">Faite</span>' : `<form class="rang" data-m="${i}" style="flex:1 1 100%"><input id="mi-${i}" aria-label="Ce qui s'est passé" placeholder="Que s'est-il passé ?" maxlength="300" style="flex:1 1 200px;width:auto"><button class="b">C'est fait</button></form>`}</div>`; };
const missionCarte = () => { const i = Math.min(12, Math.ceil(S.day / 7) - 1); return S.missions[i] ? '' : `<section class="cle" style="margin-top:8px"><h3>Mission de la semaine, dans la vraie vie</h3><p>${esc(T.missions[i])}</p><p>${btn('vue:entrainement', 'Raconter ce que j\'ai fait')}</p></section>`; };

/* ---------- rendu ---------- */
function dessine() {
  if (!S && !['titre', 'creer'].includes(V.n)) V = { n: 'titre' }; if (V.n === 'conv' && !S.cur) V = { n: 'bureau' }; if (V.n === 'debrief' && !X.deb) V = { n: 'bureau' }; if (V.n === 'facture' && !X.fac && !S.ctr.some(t => t.id === +V.id && t.st === 'afact')) V = { n: 'bureau' };
  app.innerHTML = VUES[V.n](V.id); app.style.height = V.n === 'conv' || V.n === 'titre' ? '100%' : '';
  app.querySelectorAll('input[id],textarea[id],select[id]').forEach(e => { if (e.id in D) e.type === 'checkbox' ? e.checked = D[e.id] : e.type !== 'radio' && (e.value = D[e.id]); });
  if (V.n === 'conv') { const b = $('bulles'); b.scrollTop = b.scrollHeight; if (matchMedia('(hover:hover)').matches) (dict ? $('bmic') : $('dire')).focus(); if (occupe) attend(); etatAppel(); if (tts && tts.soundButton) tts.soundButton($('son'), { tone: 'dark' }).then(x => { if (x !== sonPlateforme) { sonPlateforme = x; if (V.n === 'conv' && !occupe) dessine(); } }).catch(() => {}); }
  else if (sonPlateforme && tts) tts.soundButton(null).catch(() => {});
}
const va = (n, id) => { V = { n, id }; dessine(); scrollTo(0, 0); };
const oublie = pre => Object.keys(D).forEach(k => k.startsWith(pre) && delete D[k]);
app.addEventListener('input', e => { const t = e.target; if (t.id && t.type !== 'radio') D[t.id] = t.type === 'checkbox' ? t.checked : t.value; });
app.addEventListener('change', e => { const t = e.target; if (t.name === 'offre') { D['r-offre'] = t.value; const z = $('z-libre'); z.hidden = t.value !== 'libre'; z.style.display = z.hidden ? 'none' : 'grid'; } if (t.name === 'diff') D['r-diff'] = t.value; if (t.tagName === 'SELECT') D[t.id] = t.value; });
app.addEventListener('keydown', e => { if (e.target.id === 'dire' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('f-dire').requestSubmit(); } });

/* ---------- conversations ---------- */
function ouvre(kind, id, sujet) { X = {}; S.cur = E.ouvrir(S, kind, id, { sujet }); delete D.dire; sauver(); va('conv'); dit(S.cur.p, S.cur.turns[0].t); }
function appelle(id, kind, how, sujet) {
  const r = E.contacter(S, id, how); if (r.err) return toast(r.err); sauver();
  if (how === 'appel') sonne();
  if (r.ok) return how === 'appel' ? setTimeout(() => ouvre(kind, id, sujet), S.muet ? 0 : 700) : ouvre(kind, id, sujet);
  toast(how === 'appel' ? 'Ça sonne dans le vide. Réessaie un autre jour.' : 'Il n\'y a personne sur place aujourd\'hui.'); dessine();
}
function attend() { if (!$('pense')) $('bulles').insertAdjacentHTML('beforeend', `<div class="bu pense" id="pense">${esc(S.cur.p.prenom)} réfléchit…</div>`); $('benv').disabled = true; $('dire').readOnly = true; etatAppel(); const b = $('bulles'); b.scrollTop = b.scrollHeight; }
async function parle(t) {
  const c = S.cur; t = t.trim(); if (!t || occupe) return; if (ecoute && dict) dict.stop().catch(() => {});
  occupe = true; $('err').innerHTML = ''; $('bulles').insertAdjacentHTML('beforeend', `<div class="bu moi" id="envoi">${esc(t)}</div>`); attend();
  try {
    const r = await demander(P.parle(S, c, t), true); if (S.cur !== c || c.fin) return; E.tour(S, c, t, r); occupe = false; delete D.dire; sauver();
    if (V.n !== 'conv') return; const der = c.turns[c.turns.length - 1].t; dit(c.p, der);
    if (c.fin) { dessine(); $('f-dire').innerHTML = `<div class="rang"><p>La conversation est finie.</p>${btn('finir', 'Voir le résultat', 'p pousse')}</div>`; } else dessine();
  } catch (e) {
    if (S.cur !== c) return; occupe = false; if (V.n !== 'conv') return; ['envoi', 'pense'].forEach(i => $(i) && $(i).remove()); $('benv').disabled = false; $('dire').readOnly = false; $('dire').value = D.dire = t; etatAppel();
    if (!e || e.code !== 'cancelled') $('err').innerHTML = `<div class="err"><p>${esc(erreur(e))}</p>${btn('renvoyer', 'Réessayer')}</div>`;
  } finally { if (S.cur !== c) occupe = false; }
}
function finir() { const c = S.cur; if (!c) return va('bureau'); if (ctl) ctl.abort(); tais(); if (ecoute && dict) dict.stop().catch(() => {}); const res = E.clore(S, c); X.deb = { c, res }; S.cur = null; occupe = false; sauver(); va('debrief'); if (c.n) analyse(); }
async function analyse() {
  const o = X.deb; o.err = ''; dessine();
  try {
    o.d = P.lireDebrief(o.c, await demander(P.debrief(S, o.c, o.res)));
    if (!o.c.replay) { Object.entries(o.d.notes).forEach(([k, x]) => { S.skills[k].push({ day: S.day, n: x.n }); if (S.skills[k].length > 40) S.skills[k].shift(); }); S.debriefs.unshift({ day: S.day, kind: o.c.kind, nom: moi(o.c.p), res: o.res, d: o.d, c: { n: o.c.n, humeur: o.c.humeur, turns: o.c.turns, p: { prenom: o.c.p.prenom, g: o.c.p.g, face: o.c.p.face } } }); S.debriefs.length = Math.min(S.debriefs.length, 12); }
    sauver();
  } catch (e) { o.err = erreur(e); }
  if (V.n === 'debrief' && X.deb === o) dessine();
}

/* ---------- actions ---------- */
const fait = r => { if (r && r.err) { toast(r.err); return false; } sauver(); return true; };
const ACT = {
  vue: n => { X.mail = X.exo = X.fac = null; if (n === 'mails') { S.mails.forEach(m => { if (!m.lu) { m.lu = true; X.lu = X.lu || m.id; } }); sauver(); } va(n); }, continuer: () => va(S.fini ? 'bilan' : S.cur ? 'conv' : 'bureau'), filtre: f => { X.filtre = f; dessine(); }, fiche: id => { X.mail = null; va('fiche', +id); },
  tuto: () => ouvre('tuto'), appel: id => appelle(+id, 'appel', 'appel'), visite: id => appelle(+id, 'visite', 'visite'), nego: id => appelle(+id, 'nego', 'appel'), impaye: id => { const f = S.fac.find(f => f.pid === +id && f.st === 'retard'); appelle(+id, 'impaye', 'appel', `Facture ${f.n} de ${f.m} €, qui devait être payée le jour ${f.due}`); }, suite: id => appelle(+id, 'suite', 'appel'),
  todo: id => { const p = E.p(S, +id); appelle(+id, p.todo.k, 'appel', p.todo.s); },
  rdv: id => { const r = S.rdv.find(r => r.pid === +id && r.day === S.day); if (!r) return; const no = E.peut(S, E.COUT.rdv[0], 0); if (no) return toast(no); S.time -= E.COUT.rdv[0]; S.nrj = Math.max(0, S.nrj - E.COUT.rdv[1]); S.rdv = S.rdv.filter(x => x !== r); ouvre('rdv', +id); },
  info: id => { if (fait(E.renseigner(S, +id))) dessine(); }, mail: id => { X.mail = null; va('mail', +id); }, devis: id => va('devis', +id), facture: id => { X.fac = null; oublie('k-'); va('facture', +id); },
  relance: id => { if (fait(E.relancer(S, +id))) { toast('Relance envoyée.'); dessine(); } }, relfac: id => { const f = S.fac.find(f => f.pid === +id && f.st === 'retard'); if (fait(E.relanceFacture(S, f.id, f.rel > 0))) { toast('Courrier envoyé.'); dessine(); } },
  travail: id => { const r = E.travailler(S, +id); if (fait(r)) { toast(r.livre ? 'Travail livré. Tu peux facturer.' : 'Une heure de travail de faite.'); dessine(); } },
  chercher: h => { const r = E.chercher(S, h); if (fait(r)) { toast('Nouveau dans ton carnet : ' + r.ids.map(i => moi(E.p(S, i))).join(', ') + '.'); X.filtre = 'act'; va('carnet'); } },
  boulot: () => { if (fait(E.boulot(S))) { toast('Journée travaillée : 70 € de plus.'); dessine(); } },
  dormir: () => {
    const r = S.rdv.find(r => r.day === S.day); if (r && !X.sur) { X.sur = 1; return toast(`Tu as encore rendez-vous avec ${moi(E.p(S, r.pid))} aujourd'hui. Appuie encore si tu veux vraiment le rater.`); }
    X = {}; E.lendemain(S); sauver(); const n = $('nuit'); n.textContent = `${cap(E.jour(S.day))}, jour ${S.day}`; n.classList.remove('on'); void n.offsetWidth; n.classList.add('on'); va(S.fini ? 'bilan' : 'bureau');
  },
  indice: () => { S.cur.indices++; sauver(); dessine(); }, raccrocher: finir, finir, renvoyer: () => parle($('dire').value), micro, annuler: () => finDictee(false), reecouter: () => { if (ecoute) return; const c = S.cur, l = c.turns.filter(t => t.q === 'eux').pop(); dit(c.p, l.t); }, voix: () => { S.voix = !voixOn(); if (!S.voix) tais(); sauver(); dessine(); }, muet: () => { S.muet = !S.muet; sauver(); dessine(); },
  redeb: analyse, revoir: i => { const d = S.debriefs[i]; X.deb = { c: d.c, res: d.res, d: d.d, vieux: 1 }; va('debrief'); },
  rejouer: () => { const a = X.deb.c, n = E.ouvrir(S, a.kind, a.pid, { replay: 1, sujet: a.sujet }); Object.assign(n, a.dep, { turns: [a.turns[0]], probOk: false, rdvJ: a.rdvJ, rdvH: a.rdvH, prix: a.prixDep || a.prix, dep: a.dep }); S.cur = n; delete D.dire; sauver(); va('conv'); toast('Répétition : rien ne changera dans ta partie.'); },
  exo: k => { X.exo = null; oublie('x-'); va('exo', k); }, exore: k => { X.exo = null; va('exo', k); }, exonext: k => { X.exo = null; X.exoN = (X.exoN || 0) + 1; oublie('x-'); va('exo', k); }
};
app.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; const [a, ...r] = b.dataset.a.split(':'); if (ACT[a]) ACT[a](r.join(':')); });
const v = i => $(i) ? $(i).value : '';
async function avecClaude(f, suite) { occupe = true; dessine(); try { await f(); occupe = false; suite && suite(); } catch (e) { occupe = false; dessine(); const z = $('err'); if (z) z.innerHTML = `<p class="err">${esc(erreur(e))}</p>`; } }
app.addEventListener('submit', async e => {
  e.preventDefault(); const f = e.target;
  if (f.dataset.m) { const i = +f.dataset.m, t = v('mi-' + i).trim(); if (!t) return toast('Écris en quelques mots ce qui s\'est passé.'); S.missions[i] = { ok: 1, note: t }; E.brave(S, 10, 'Missions réelles'); sauver(); toast('Dix points de courage. C\'est la partie qui compte vraiment.'); return dessine(); }
  if (f.id === 'f-dire') return parle(v('dire'));
  if (occupe) return;
  if (f.id === 'f-creer') {
    const o = { graine: crypto.getRandomValues(new Uint32Array(1))[0], joueur: v('n-nom'), offre: f.offre.value, diff: f.diff.value, budget: v('n-budget'), perso: v('n-perso'), heures: v('n-heures') };
    const go = () => { S = E.nouvelle(o); X = {}; D = {}; sauver(); va('bureau'); };
    if (o.offre !== 'libre') return go();
    const L = { nom: v('l-nom').trim(), desc: v('l-desc').trim(), prix: v('l-prix'), rec: v('l-rec') === '1' }; if (!L.nom || L.desc.length < 10) return toast('Donne un nom à ton offre et décris-la en une phrase.');
    return avecClaude(async () => { const r = await demander(P.marche(L)); o.libre = Object.assign(L, { seg: Array.isArray(r.seg) ? r.seg : [], probs: Array.isArray(r.probs) ? r.probs : [] }); }, go);
  }
  if (f.id === 'f-mail') { const id = +f.dataset.id, ob = v('m-objet').trim(), co = v('m-corps').trim(); if (co.length < 20) return toast('Ton message est trop court.'); return avecClaude(async () => { const r = await demander(P.mail(S, E.p(S, id), ob, co)); if (!E.txt(r.conseil, 9)) throw {}; E.envoyerMail(S, id, r); X.mail = { note: E.clamp(+r.note || 0, 0, 5), conseil: E.txt(r.conseil, 500) }; oublie('m-'); sauver(); }, dessine); }
  if (f.id === 'f-exo') { const k = f.dataset.k, t = v('x-rep').trim(); if (!t) return toast('Écris une réponse d\'abord.'); return avecClaude(async () => { const r = await demander(P.exercice(k, T.exos[k][(X.exoN || 0) % 3], t)), n = E.clamp(Math.round(+r.n) || 0, 0, 5); if (!n) throw {}; X.exo = { n, bien: E.txt(r.bien, 400), ameliorer: E.txt(r.ameliorer, 400), exemple: E.txt(r.exemple, 500) }; S.skills[k].push({ day: S.day, n }); sauver(); }, dessine); }
  if (f.id === 'f-devis') { const id = +f.dataset.id; if (fait(E.devis(S, id, { fait: v('q-fait'), exclu: v('q-exclu'), prix: v('q-prix'), ac: v('q-ac'), delai: v('q-delai'), paie: v('q-paie') }))) { oublie('q-'); toast('Devis envoyé. Laisse-lui un peu de temps, puis relance.'); va('fiche', id); } }
  if (f.id === 'f-facture') { const r = E.facturer(S, +f.dataset.id, [...f.querySelectorAll(':checked')].map(x => x.value)); if (fait(r)) { X.fac = r; oublie('k-'); va('facture', f.dataset.id); } }
});

/* ---------- démarrage ---------- */
function start(d) {
  if (d && d.S) { S = relier(d.S); V = d.V || V; D = d.D || {}; if (V.n === 'debrief') V = { n: 'bureau' }; }
  else try { S = lire(JSON.parse(localStorage.getItem(CLE))); } catch (e) {}
  dessine(); chargerDb();
  const c = window.claude; if (!c || !c.use) return;
  c.use('tts').then(t => { tts = t; if (t) { t.onState && t.onState(({ state }) => { parleEux = state === 'starting' || state === 'speaking'; etatAppel(); }); t.onSound && t.onSound(({ on }) => { const avant = sonOn; sonOn = on; if (on && !avant && sonPlateforme && V.n === 'conv' && S.cur) ACT.reecouter(); }); } if (t && V.n === 'conv' && !occupe) dessine(); }).catch(() => {});
  c.use('dictation').then(d => { dict = d; if (!d) return; d.onPartial(({ text }) => { const z = $('dire'); if (z && !z.readOnly) z.value = D.dire = base + text; }); d.onFinal(({ text }) => { base += text.trim() + ' '; const z = $('dire'); if (z && !z.readOnly) z.value = D.dire = base; }); d.onState(({ state }) => { ecoute = state === 'listening'; etatAppel(); }); if (V.n === 'conv' && !occupe) dessine(); }).catch(() => {});
}
const hot = window.claude && window.claude.hot; if (hot && hot.snapshot) hot.snapshot(() => S ? { S: JSON.parse(JSON.stringify(S)), V, D } : { V, D });
if (hot && hot.ready) hot.ready(start); else start(hot && hot.data);
}
