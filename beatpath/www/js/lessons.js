/* BeatPath — contenu pédagogique. Les pas du step sequencer sont numérotés de 1 à 16
   (1 mesure en 4/4 = 4 temps = 16 pas). Dans le piano roll, une colonne = une croche. */

const HOUSE = { kick: [1, 5, 9, 13], clap: [5, 13], hat: [3, 7, 11, 15] };
const TRAP = { kick: [1, 4, 11], snare: [9], hat: [1, 3, 5, 7, 9, 11, 13, 15] };
const eq = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
const fmtSteps = a => a.length ? a.join(', ') : 'aucun';
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

INSTRUMENTS.synth = { name: 'Lead', color: '#4cc3ff' };
INSTRUMENTS.keys = { name: 'Keys', color: '#8ef06b' };

const UNITS = [
  /* ---------------------------------------------------------------- */
  {
    id: 'u1', title: 'Premiers pas', subtitle: 'L’interface & le vocabulaire', color: '#8b5cf6', icon: '🎛️',
    lessons: [
      {
        id: 'u1l1', title: 'Bienvenue au studio', icon: '👋',
        ex: [
          { type: 'info', title: 'Les 4 fenêtres à connaître', visual: 'windows',
            text: 'Dans FL Studio tu passes ton temps dans 4 fenêtres :<ul><li><b>Channel Rack</b> — tes sons et tes rythmes (le step sequencer)</li><li><b>Piano Roll</b> — tes mélodies et tes accords</li><li><b>Playlist</b> — l’arrangement : tu poses tes patterns dans le temps</li><li><b>Mixer</b> — le volume, le panoramique et les effets</li></ul>' },
          { type: 'mcq', q: 'Où écris-tu une mélodie note par note ?', options: ['Le Mixer', 'Le Piano Roll', 'La Playlist', 'Le navigateur'], answer: 1,
            why: 'Le Piano Roll sert à placer des notes : hauteur à la verticale, temps à l’horizontale.' },
          { type: 'match', q: 'Relie chaque fenêtre à son rôle', pairs: [['Channel Rack', 'Rythmes & sons'], ['Piano Roll', 'Mélodies'], ['Playlist', 'Arrangement'], ['Mixer', 'Volume & effets']] },
          { type: 'info', title: 'Un pattern, c’est quoi ?', visual: 'pattern',
            text: 'Un <b>pattern</b> est un bloc de musique réutilisable (souvent 1 à 4 mesures) : un beat, une mélodie, une ligne de basse… Tu le crées dans le Channel Rack / Piano Roll, puis tu le <b>copies dans la Playlist</b> autant de fois que tu veux.' },
          { type: 'mcq', q: 'Tu as fait un super beat de 1 mesure. Comment le faire durer tout le morceau ?', options: ['Le refaire à la main 64 fois', 'Le poser plusieurs fois dans la Playlist', 'Monter le tempo', 'L’exporter en MP3'], answer: 1,
            why: 'On pose le même pattern plusieurs fois dans la Playlist : c’est tout l’intérêt des patterns.' },
          { type: 'mcq', q: 'Où règles-tu le volume d’un son par rapport aux autres ?', options: ['Dans le Mixer', 'Dans le Piano Roll', 'Dans les paramètres audio', 'Dans la Playlist'], answer: 0,
            why: 'Chaque son est envoyé sur une piste du Mixer, avec son propre fader de volume.' },
        ],
      },
      {
        id: 'u1l2', title: 'Tempo & mesures', icon: '⏱️',
        ex: [
          { type: 'info', title: 'Le BPM', text: 'Le <b>tempo</b> se mesure en <b>BPM</b> (battements par minute). Plus le BPM est haut, plus le morceau va vite.<br><br>Repères :<ul><li>Lo-fi / hip-hop chill : 70–90</li><li>House : 120–128</li><li>Trap : 130–150 (ressenti « moitié »)</li><li>Drum & bass : 170–175</li></ul>',
            demo: { type: 'pattern', bpm: 124, bars: 2, steps: HOUSE }, demoLabel: 'Écouter un beat à 124 BPM' },
          { type: 'mcq', q: 'Écoute ces deux beats. Lequel est le plus rapide ?', options: [
            { label: 'Beat A', play: { type: 'pattern', bpm: 85, bars: 1, steps: HOUSE } },
            { label: 'Beat B', play: { type: 'pattern', bpm: 140, bars: 1, steps: HOUSE } }], answer: 1, why: 'Le beat B est à 140 BPM, le A à 85 BPM.' },
          { type: 'tempo', q: 'Règle le tempo pour un morceau de house', target: 126, tol: 3, start: 90, why: 'La house tourne autour de 120–128 BPM.', hint: 'Vise entre 123 et 129 BPM.' },
          { type: 'info', title: 'Mesures & temps', visual: 'bar',
            text: 'La plupart des musiques sont en <b>4/4</b> : une <b>mesure</b> = <b>4 temps</b>.<br><br>Dans le step sequencer, chaque temps est découpé en 4 petites cases : une mesure fait donc <b>16 pas</b>. Les temps tombent sur les pas <b>1, 5, 9 et 13</b>.' },
          { type: 'mcq', q: 'Combien de pas compte une mesure dans le step sequencer ?', options: ['4', '8', '16', '32'], answer: 2, why: '4 temps × 4 pas = 16 pas.' },
          { type: 'mcq', q: 'Sur quel pas tombe le 3ᵉ temps de la mesure ?', options: ['Pas 3', 'Pas 9', 'Pas 12', 'Pas 13'], answer: 1, why: 'Temps 1 = pas 1, temps 2 = pas 5, temps 3 = pas 9, temps 4 = pas 13.' },
          { type: 'tempo', q: 'Écoute la référence puis retrouve son tempo', target: 90, tol: 4, start: 140, reference: true, why: 'C’était 90 BPM : un tempo typique de lo-fi.', hint: 'C’est plutôt lent…' },
        ],
      },
      {
        id: 'u1l3', title: 'Raccourcis essentiels', icon: '⌨️',
        ex: [
          { type: 'info', title: 'Va plus vite avec le clavier', visual: 'keys',
            text: 'Sur ordi, les touches <b>F</b> ouvrent les fenêtres :<ul><li><b>F5</b> — Playlist</li><li><b>F6</b> — Channel Rack</li><li><b>F7</b> — Piano Roll</li><li><b>F9</b> — Mixer</li></ul><b>Espace</b> lance / arrête la lecture et <b>Ctrl + S</b> sauvegarde (fais-le souvent !).' },
          { type: 'match', q: 'Relie chaque touche à sa fenêtre', pairs: [['F5', 'Playlist'], ['F6', 'Channel Rack'], ['F7', 'Piano Roll'], ['F9', 'Mixer']] },
          { type: 'mcq', q: 'Tu veux écouter ton beat. Quelle touche ?', options: ['Entrée', 'Espace', 'F1', 'Échap'], answer: 1, why: 'Espace = lecture / stop.' },
          { type: 'mcq', q: 'Quel raccourci peut te sauver des heures de travail ?', options: ['Ctrl + S', 'Ctrl + Q', 'Alt + F4', 'F12'], answer: 0, why: 'Ctrl + S sauvegarde ton projet. Sauvegarde souvent !' },
          { type: 'order', q: 'Remets dans l’ordre une session de prod classique', answer: ['Choisir le tempo', 'Faire le beat', 'Écrire la mélodie', 'Arranger', 'Mixer', 'Exporter'] },
        ],
      },
    ],
  },
  /* ---------------------------------------------------------------- */
  {
    id: 'u2', title: 'Ton premier beat', subtitle: 'Le Channel Rack', color: '#ff5d73', icon: '🥁',
    lessons: [
      {
        id: 'u2l1', title: 'Le kick', icon: '💥',
        ex: [
          { type: 'info', title: 'Le Channel Rack', visual: 'rack',
            text: 'Chaque ligne = un son (kick, snare, hi-hat…). Chaque case = un <b>pas</b>. Allume une case et le son joue à ce moment-là.<br><br>Les pads sont groupés par 4 : un groupe = un temps.' },
          { type: 'info', title: 'Le « four on the floor »', text: 'Le <b>kick</b> (grosse caisse) est le cœur du beat. En house et en électro, on le met sur <b>chaque temps</b> : pas 1, 5, 9 et 13. On appelle ça le <b>four on the floor</b>.',
            demo: { type: 'pattern', bpm: 124, bars: 2, steps: { kick: [1, 5, 9, 13] } }, demoLabel: 'Écouter' },
          { type: 'steps', q: 'Place un kick sur chaque temps', rows: ['kick'], target: { kick: [1, 5, 9, 13] }, bpm: 124,
            hint: 'Allume le 1er pad de chaque groupe de 4.' },
          { type: 'mcq', q: 'Le kick joue sur les pas 1, 5, 9, 13. Ça s’appelle…', options: ['Un roulement', 'Le four on the floor', 'Un contretemps', 'Un break'], answer: 1, why: '4 kicks par mesure, un par temps : four on the floor.' },
          { type: 'steps', q: 'Variante : kick sur les temps 1 et 3 seulement', rows: ['kick'], target: { kick: [1, 9] }, bpm: 100,
            hint: 'Temps 1 = pas 1, temps 3 = pas 9.' },
        ],
      },
      {
        id: 'u2l2', title: 'Snare & clap', icon: '👏',
        ex: [
          { type: 'info', title: 'Le backbeat', text: 'Le <b>clap</b> ou la <b>snare</b> (caisse claire) tombe sur les temps <b>2 et 4</b> : c’est le <b>backbeat</b>. Dans le step sequencer : pas <b>5 et 13</b>.',
            demo: { type: 'pattern', bpm: 124, bars: 2, steps: { kick: [1, 5, 9, 13], clap: [5, 13] } }, demoLabel: 'Écouter kick + clap' },
          { type: 'steps', q: 'Ajoute le clap sur les temps 2 et 4', rows: ['kick', 'clap'], pattern: { kick: [1, 5, 9, 13] }, locked: ['kick'], target: { kick: [1, 5, 9, 13], clap: [5, 13] }, bpm: 124,
            hint: 'Temps 2 = pas 5, temps 4 = pas 13.' },
          { type: 'mcq', q: 'Sur quels temps joue le backbeat ?', options: ['1 et 3', '2 et 4', 'Tous', 'Seulement le 1'], answer: 1, why: 'Le backbeat est sur les temps 2 et 4.' },
          { type: 'mcq', q: 'Lequel de ces beats a le clap au bon endroit (temps 2 et 4) ?', options: [
            { label: 'Beat A', play: { type: 'pattern', bpm: 110, bars: 2, steps: { kick: [1, 5, 9, 13], clap: [5, 13] } } },
            { label: 'Beat B', play: { type: 'pattern', bpm: 110, bars: 2, steps: { kick: [1, 5, 9, 13], clap: [1, 9] } } }], answer: 0, why: 'Dans le B, le clap tombe en même temps que le kick sur les temps 1 et 3.' },
          { type: 'steps', q: 'Beat hip-hop : kick sur 1 et 11, snare sur 5 et 13', rows: ['kick', 'snare'], target: { kick: [1, 11], snare: [5, 13] }, bpm: 92,
            hint: 'Le kick du pas 11 arrive juste après le 3ᵉ temps : ça donne du groove.' },
        ],
      },
      {
        id: 'u2l3', title: 'Les hi-hats', icon: '✨',
        ex: [
          { type: 'info', title: 'Faire avancer le beat', text: 'Les <b>hi-hats</b> donnent l’énergie. En <b>croches</b>, on en met un pas sur deux : 1, 3, 5, 7, 9, 11, 13, 15. En <b>contretemps</b>, seulement entre les temps : 3, 7, 11, 15 (typique de la house).',
            demo: { type: 'pattern', bpm: 124, bars: 2, steps: { kick: [1, 5, 9, 13], clap: [5, 13], hat: [3, 7, 11, 15] } }, demoLabel: 'Écouter les contretemps' },
          { type: 'steps', q: 'Mets les hi-hats en croches (un pas sur deux, en partant du 1)', rows: ['kick', 'clap', 'hat'], pattern: { kick: [1, 5, 9, 13], clap: [5, 13] }, locked: ['kick', 'clap'],
            target: { hat: [1, 3, 5, 7, 9, 11, 13, 15] }, bpm: 118, hint: '1, 3, 5, 7, 9, 11, 13, 15.' },
          { type: 'mcq', q: 'Écoute : lequel a des hi-hats en double-croches (sur tous les pas) ?', options: [
            { label: 'Beat A', play: { type: 'pattern', bpm: 100, bars: 1, steps: { kick: [1, 9], snare: [5, 13], hat: range(1, 16) } } },
            { label: 'Beat B', play: { type: 'pattern', bpm: 100, bars: 1, steps: { kick: [1, 9], snare: [5, 13], hat: [1, 3, 5, 7, 9, 11, 13, 15] } } }], answer: 0, why: 'Le A joue un hi-hat sur chacun des 16 pas : c’est plus serré, plus rapide.' },
          { type: 'steps', q: 'Hi-hats en contretemps (entre les kicks)', rows: ['kick', 'hat'], pattern: { kick: [1, 5, 9, 13] }, locked: ['kick'],
            target: { hat: [3, 7, 11, 15] }, bpm: 124, hint: 'Pile au milieu de chaque groupe de 4 : pas 3, 7, 11, 15.' },
        ],
      },
      {
        id: 'u2l4', title: 'Beat trap', icon: '🔥',
        ex: [
          { type: 'info', title: 'Le half-time', text: 'En <b>trap</b> le tempo est rapide (~140 BPM) mais la snare ne joue qu’<b>une fois par mesure</b>, sur le <b>3ᵉ temps</b> (pas 9). Ça donne cette sensation lourde, « au ralenti ». Les hi-hats, eux, courent vite.',
            demo: { type: 'pattern', bpm: 140, bars: 2, steps: TRAP }, demoLabel: 'Écouter un beat trap' },
          { type: 'steps', q: 'Pose la snare trap sur le 3ᵉ temps', rows: ['kick', 'snare', 'hat'], pattern: { kick: [1, 4, 11], hat: TRAP.hat }, locked: ['kick', 'hat'], target: { snare: [9] }, bpm: 140,
            hint: '3ᵉ temps = pas 9.' },
          { type: 'mcq', q: 'Pourquoi un beat trap à 140 BPM semble « lent » ?', options: ['Le kick est trop fort', 'La snare joue une fois par mesure (half-time)', 'Il n’y a pas de hi-hats', 'Il est en 3/4'], answer: 1, why: 'Avec la snare sur le temps 3 seulement, on ressent un tempo divisé par deux.' },
          { type: 'steps', q: 'Ajoute un roulement de hi-hats : tous les pas de 13 à 16', rows: ['snare', 'hat'], pattern: { snare: [9], hat: [1, 3, 5, 7, 9, 11] }, locked: ['snare'],
            target: { hat: [1, 3, 5, 7, 9, 11, 13, 14, 15, 16] }, bpm: 140, hint: 'Garde les croches et allume 13, 14, 15 et 16.' },
          { type: 'mcq', q: 'Quel instrument fait souvent la basse en trap ?', options: ['Une guitare', 'Le 808', 'Un violon', 'Un hi-hat'], answer: 1, why: 'Le 808, une basse grave et longue, est la signature de la trap.' },
        ],
      },
      {
        id: 'u2l5', title: 'Défi : beat house', icon: '🏆',
        ex: [
          { type: 'info', title: 'À toi de jouer !', text: 'Pas d’aide cette fois : construis un beat house complet.<ul><li>Kick sur les 4 temps</li><li>Clap sur les temps 2 et 4</li><li>Open hat en contretemps</li></ul>', demo: { type: 'pattern', bpm: 124, bars: 2, steps: { kick: [1, 5, 9, 13], clap: [5, 13], openhat: [3, 7, 11, 15] } }, demoLabel: 'Écouter le résultat attendu' },
          { type: 'steps', q: 'Construis le beat house', rows: ['kick', 'clap', 'openhat'], target: { kick: [1, 5, 9, 13], clap: [5, 13], openhat: [3, 7, 11, 15] }, bpm: 124,
            hint: 'Kick 1-5-9-13, clap 5-13, open hat 3-7-11-15.' },
          { type: 'mcq', q: 'Ton kick et ton clap jouent tous les deux sur le pas 5. C’est…', options: ['Une erreur', 'Normal : le clap renforce le 2ᵉ temps', 'Interdit en house', 'Un bug'], answer: 1, why: 'En house le clap se superpose au kick sur les temps 2 et 4.' },
          { type: 'steps', q: 'Bonus : ajoute un shaker sur tous les pas pairs', rows: ['kick', 'clap', 'shaker'], pattern: { kick: [1, 5, 9, 13], clap: [5, 13] }, locked: ['kick', 'clap'],
            target: { shaker: [2, 4, 6, 8, 10, 12, 14, 16] }, bpm: 124, hint: '2, 4, 6, 8, 10, 12, 14, 16.' },
        ],
      },
    ],
  },
  /* ---------------------------------------------------------------- */
  {
    id: 'u3', title: 'Mélodies', subtitle: 'Le Piano Roll', color: '#4cc3ff', icon: '🎹',
    lessons: [
      {
        id: 'u3l1', title: 'Lire le piano roll', icon: '👀',
        ex: [
          { type: 'info', title: 'Deux axes', visual: 'pianoroll',
            text: '<ul><li><b>Vertical</b> = la hauteur de la note (le clavier à gauche). Plus c’est haut, plus c’est aigu.</li><li><b>Horizontal</b> = le temps. Plus une note est longue, plus elle dure.</li></ul>' },
          { type: 'mcq', q: 'Dans le piano roll, l’axe horizontal représente…', options: ['La hauteur', 'Le volume', 'Le temps', 'L’effet'], answer: 2, why: 'De gauche à droite, on avance dans le temps.' },
          { type: 'info', title: 'Les noms des notes', text: 'FL Studio utilise la notation anglaise :<br><b>C</b> = Do, <b>D</b> = Ré, <b>E</b> = Mi, <b>F</b> = Fa, <b>G</b> = Sol, <b>A</b> = La, <b>B</b> = Si.<br><br>Le chiffre indique l’octave : dans FL, le Do du milieu du clavier s’appelle <b>C5</b>.' },
          { type: 'match', q: 'Relie les notations', pairs: [['C', 'Do'], ['E', 'Mi'], ['G', 'Sol'], ['A', 'La']] },
          { type: 'mcq', q: 'Une note placée plus haut dans le piano roll sonne…', options: ['Plus fort', 'Plus aigu', 'Plus long', 'Plus tard'], answer: 1, why: 'La verticale = la hauteur : en haut c’est aigu, en bas c’est grave.' },
          { type: 'match', q: 'Encore un peu…', pairs: [['D', 'Ré'], ['F', 'Fa'], ['B', 'Si'], ['C5', 'Do du milieu']] },
        ],
      },
      {
        id: 'u3l2', title: 'Placer des notes', icon: '✏️',
        ex: [
          { type: 'piano', q: 'Place un Do (C5) au tout début', target: [{ p: 60, s: 0 }], hint: 'Ligne du bas, première colonne.' },
          { type: 'piano', q: 'Joue la gamme : Do, Ré, Mi, Fa — une note par colonne', target: [{ p: 60, s: 0 }, { p: 62, s: 1 }, { p: 64, s: 2 }, { p: 65, s: 3 }], hint: 'Monte d’une touche blanche à chaque colonne.' },
          { type: 'mcq', q: 'Do – Ré – Mi – Fa – Sol – La – Si – Do : combien de notes différentes ?', options: ['5', '7', '8', '12'], answer: 1, why: 'Le dernier Do est le même que le premier, une octave plus haut : il y a 7 notes.' },
          { type: 'piano', q: 'Redescends : Sol, Fa, Mi, Ré, Do', target: [{ p: 67, s: 0 }, { p: 65, s: 1 }, { p: 64, s: 2 }, { p: 62, s: 3 }, { p: 60, s: 4 }], hint: 'Commence sur Sol (G) et descends d’une touche blanche à chaque fois.' },
        ],
      },
      {
        id: 'u3l3', title: 'Longueur & octaves', icon: '📏',
        ex: [
          { type: 'info', title: 'La longueur des notes', text: 'Une note courte claque, une note longue tient. Choisis la longueur avec les boutons <b>Courte / Moyenne / Longue</b> avant de poser ta note.' },
          { type: 'piano', q: 'Pose un Mi (E) long au début, puis un Sol (G) court juste après', lengths: [1, 2, 4], checkLength: true,
            target: [{ p: 64, s: 0, l: 4 }, { p: 67, s: 4, l: 1 }], hint: 'Mi « Longue » en colonne 1 (4 cases), puis Sol « Courte » en colonne 5.' },
          { type: 'info', title: 'L’octave', text: 'Après Si, on retombe sur Do… mais plus aigu : c’est l’<b>octave</b>. Entre deux Do il y a <b>12 demi-tons</b> (les touches blanches + noires).',
            demo: { type: 'notes', bpm: 100, length: 8, notes: [{ p: 60, s: 0, l: 3 }, { p: 72, s: 4, l: 3 }] }, demoLabel: 'Écouter Do puis Do à l’octave' },
          { type: 'mcq', q: 'Combien de demi-tons dans une octave ?', options: ['7', '8', '10', '12'], answer: 3, why: '7 touches blanches + 5 noires = 12 demi-tons.' },
          { type: 'piano', q: 'Pose un Do grave (C5) et le Do à l’octave (C6) en même temps', target: [{ p: 60, s: 0 }, { p: 72, s: 0 }], hint: 'Les deux Do : ligne tout en bas et ligne tout en haut, colonne 1.' },
        ],
      },
      {
        id: 'u3l4', title: 'Les accords', icon: '🎶',
        ex: [
          { type: 'info', title: 'Accord majeur', text: 'Un <b>accord</b> = plusieurs notes jouées ensemble. L’accord de <b>Do majeur</b> = <b>Do – Mi – Sol</b>. Dans le piano roll, on les empile dans la même colonne.<br><br>Recette : fondamentale, +4 demi-tons, +3 demi-tons.',
            demo: { type: 'chord', notes: [60, 64, 67] }, demoLabel: 'Écouter Do majeur' },
          { type: 'piano', q: 'Construis l’accord de Do majeur (Do, Mi, Sol) au début', lengths: [1, 2, 4], length: 4, target: [{ p: 60, s: 0 }, { p: 64, s: 0 }, { p: 67, s: 0 }], hint: 'Empile Do, Mi et Sol dans la colonne 1.' },
          { type: 'info', title: 'Accord mineur', text: 'L’accord <b>mineur</b> sonne plus triste : fondamentale, <b>+3</b> demi-tons, puis +4. Exemple : <b>Ré mineur = Ré – Fa – La</b>.',
            demo: { type: 'chord', notes: [62, 65, 69] }, demoLabel: 'Écouter Ré mineur' },
          { type: 'mcq', q: 'Écoute. Lequel est un accord mineur (plus sombre) ?', options: [
            { label: 'Accord A', play: { type: 'chord', notes: [62, 66, 69] } },
            { label: 'Accord B', play: { type: 'chord', notes: [62, 65, 69] } }], answer: 1, why: 'B = Ré – Fa – La (mineur). A = Ré – Fa# – La (majeur).' },
          { type: 'piano', q: 'Construis Ré mineur (Ré, Fa, La) au début', lengths: [1, 2, 4], length: 4, target: [{ p: 62, s: 0 }, { p: 65, s: 0 }, { p: 69, s: 0 }], hint: 'Ré (D), Fa (F) et La (A), empilés en colonne 1.' },
        ],
      },
      {
        id: 'u3l5', title: 'Défi : à l’oreille', icon: '👂',
        ex: [
          { type: 'info', title: 'Reproduis ce que tu entends', text: 'Écoute le modèle autant que tu veux, puis recopie-le dans le piano roll. Le bouton <b>indice</b> montre la première note.' },
          { type: 'piano', q: 'Recopie cet arpège', ear: true, model: [{ p: 60, s: 0, l: 2 }, { p: 64, s: 2, l: 2 }, { p: 67, s: 4, l: 2 }, { p: 64, s: 6, l: 2 }], lengths: [1, 2, 4], length: 2,
            target: [{ p: 60, s: 0 }, { p: 64, s: 2 }, { p: 67, s: 4 }, { p: 64, s: 6 }], hint: 'Do – Mi – Sol – Mi, toutes les 2 colonnes.' },
          { type: 'piano', q: 'Recopie cette petite mélodie', ear: true, model: [{ p: 67, s: 0, l: 1 }, { p: 67, s: 1, l: 1 }, { p: 69, s: 2, l: 2 }, { p: 67, s: 4, l: 2 }, { p: 72, s: 6, l: 2 }], lengths: [1, 2, 4],
            target: [{ p: 67, s: 0 }, { p: 67, s: 1 }, { p: 69, s: 2 }, { p: 67, s: 4 }, { p: 72, s: 6 }], hint: 'Sol, Sol, La, Sol, puis le Do aigu.' },
        ],
      },
    ],
  },
  /* ---------------------------------------------------------------- */
  {
    id: 'u4', title: 'Arrangement', subtitle: 'La Playlist', color: '#ffb547', icon: '🧩',
    lessons: [
      {
        id: 'u4l1', title: 'La structure', icon: '🗺️',
        ex: [
          { type: 'info', title: 'Les sections d’un morceau', text: 'Un morceau électro typique :<ul><li><b>Intro</b> — on installe l’ambiance</li><li><b>Build-up</b> — la tension monte</li><li><b>Drop</b> — tout explose</li><li><b>Breakdown</b> — on respire</li><li><b>Outro</b> — on termine (pratique pour les DJ)</li></ul>Une section dure souvent <b>8 ou 16 mesures</b>.' },
          { type: 'order', q: 'Remets les sections d’un morceau électro dans l’ordre', answer: ['Intro', 'Build-up', 'Drop', 'Breakdown', 'Drop', 'Outro'] },
          { type: 'mcq', q: 'Combien de mesures dure le plus souvent une section ?', options: ['3 ou 5', '8 ou 16', '13', '100'], answer: 1, why: 'Les sections se comptent par 4 : 8 ou 16 mesures, c’est le standard.' },
          { type: 'mcq', q: 'Dans quelle section la tension monte avant l’explosion ?', options: ['L’outro', 'Le build-up', 'Le breakdown', 'L’intro'], answer: 1, why: 'Le build-up fait monter la tension jusqu’au drop.' },
          { type: 'order', q: 'Et un morceau rap / pop ?', answer: ['Intro', 'Couplet', 'Refrain', 'Couplet', 'Refrain', 'Outro'] },
        ],
      },
      {
        id: 'u4l2', title: 'Construire un morceau', icon: '🧱',
        ex: [
          { type: 'info', title: 'La Playlist', visual: 'playlist', text: 'Dans la Playlist, chaque ligne est une piste et chaque colonne une <b>mesure</b>. Tu poses tes patterns comme des briques. Faire entrer les instruments petit à petit, c’est la base d’un bon arrangement.' },
          { type: 'playlist', q: 'Intro : la mélodie seule sur les mesures 1–2. Puis batterie et basse entrent de la mesure 3 à 8.', lanes: ['melody', 'drums', 'bass'], blocks: { melody: [1, 2] }, bpm: 124,
            check(b) {
              if (!eq(b.melody, range(1, 8))) return 'La mélodie doit jouer sur toutes les mesures (1 à 8).';
              if (!eq(b.drums, range(3, 8))) return 'La batterie doit entrer à la mesure 3 et jouer jusqu’à 8.';
              if (!eq(b.bass, range(3, 8))) return 'La basse doit jouer de la mesure 3 à 8.';
            }, hint: 'Mélodie partout. Batterie et basse : des mesures 3 à 8.' },
          { type: 'mcq', q: 'Pourquoi ne pas tout lancer dès la première mesure ?', options: ['Ça fait planter FL', 'Pour créer de l’évolution et de la surprise', 'C’est interdit', 'Pour économiser le processeur'], answer: 1, why: 'Faire entrer les éléments petit à petit garde l’auditeur accroché.' },
          { type: 'playlist', q: 'Build-up : accords + hi-hats sur 1–4. Drop : accords + batterie + basse sur 5–8 (plus de hi-hats seuls).', lanes: ['chords', 'hats', 'drums', 'bass'], bpm: 126,
            check(b) {
              if (!eq(b.chords, range(1, 8))) return 'Les accords jouent du début à la fin (1 à 8).';
              if (!eq(b.hats, range(1, 4))) return 'Les hi-hats seuls : mesures 1 à 4 uniquement.';
              if (!eq(b.drums, range(5, 8))) return 'La batterie arrive au drop : mesures 5 à 8.';
              if (!eq(b.bass, range(5, 8))) return 'La basse arrive au drop : mesures 5 à 8.';
            }, hint: 'Accords : 1→8. Hi-hats : 1→4. Batterie et basse : 5→8.' },
        ],
      },
    ],
  },
  /* ---------------------------------------------------------------- */
  {
    id: 'u5', title: 'Mixage', subtitle: 'Le Mixer', color: '#4ee6c4', icon: '🎚️',
    lessons: [
      {
        id: 'u5l1', title: 'Les volumes', icon: '🔊',
        ex: [
          { type: 'info', title: 'Le fader', visual: 'mixer', text: 'Chaque son a sa piste dans le <b>Mixer</b>. Le <b>fader</b> règle son volume. Si une piste dépasse 0 dB le vumètre devient <b>rouge</b> : ça <b>sature</b> (clipping), le son grésille.' },
          { type: 'mixer', q: 'Le hi-hat couvre tout ! Mets le kick plus fort que tout le reste, et le hi-hat plus bas que le clap.', bpm: 120,
            channels: [{ id: 'kick', name: 'Kick', inst: 'kick', steps: HOUSE.kick }, { id: 'clap', name: 'Clap', inst: 'clap', steps: HOUSE.clap }, { id: 'hat', name: 'Hi-hat', inst: 'hat', steps: range(1, 16) }],
            values: { kick: { vol: 0.35 }, clap: { vol: 0.6 }, hat: { vol: 1 } },
            check(v) {
              if (v.kick.vol < 0.15 || v.clap.vol < 0.15 || v.hat.vol < 0.15) return 'Ne coupe aucun son complètement !';
              if (!(v.kick.vol > v.clap.vol && v.kick.vol > v.hat.vol)) return 'Le kick doit être le plus fort.';
              if (!(v.hat.vol < v.clap.vol)) return 'Le hi-hat doit être plus bas que le clap.';
            }, hint: 'Monte le kick, baisse le hi-hat sous le clap.' },
          { type: 'mcq', q: 'Le vumètre de ta piste devient rouge. Que se passe-t-il ?', options: ['Le son est parfait', 'Ça sature (clipping)', 'La piste est muette', 'L’effet est activé'], answer: 1, why: 'Rouge = au-dessus de 0 dB : ça sature. Baisse le fader.' },
          { type: 'mcq', q: 'Ton mix est trop fort partout. La meilleure solution ?', options: ['Tout baisser un peu', 'Mettre plus d’effets', 'Monter le master', 'Ajouter un kick'], answer: 0, why: 'Baisser les pistes garde l’équilibre tout en laissant de la marge (headroom).' },
        ],
      },
      {
        id: 'u5l2', title: 'Le panoramique', icon: '↔️',
        ex: [
          { type: 'info', title: 'Gauche / droite', text: 'Le bouton <b>PAN</b> place un son à <b>gauche</b> ou à <b>droite</b>. Ça donne de la largeur au mix.<br><br>Règle d’or : le <b>kick</b>, la <b>basse</b> et la <b>voix</b> restent <b>au centre</b>.<br><br><i>Glisse un knob vers le haut ou le bas. Double-tape pour le recentrer.</i>' },
          { type: 'mixer', q: 'Place le hi-hat à droite, le shaker à gauche, et remets le kick et le 808 au centre.', bpm: 100, controls: ['vol', 'pan'],
            channels: [{ id: 'kick', name: 'Kick', inst: 'kick', steps: [1, 9, 11] }, { id: 'bass', name: '808', inst: 'bass808', notes: [{ p: 36, s: 0, l: 6 }, { p: 36, s: 8, l: 3 }, { p: 39, s: 10, l: 5 }] },
              { id: 'hat', name: 'Hi-hat', inst: 'hat', steps: [1, 3, 5, 7, 9, 11, 13, 15] }, { id: 'shaker', name: 'Shaker', inst: 'shaker', steps: [2, 4, 6, 8, 10, 12, 14, 16] }],
            values: { kick: { pan: 0.7 }, bass: { pan: -0.5 } },
            check(v) {
              if (Math.abs(v.kick.pan) > 0.1) return 'Le kick doit rester au centre.';
              if (Math.abs(v.bass.pan) > 0.1) return 'Le 808 doit rester au centre.';
              if (v.hat.pan < 0.2) return 'Envoie le hi-hat vers la droite (D 20 ou plus).';
              if (v.shaker.pan > -0.2) return 'Envoie le shaker vers la gauche (G 20 ou plus).';
            }, hint: 'Double-tape les knobs du kick et du 808 pour les recentrer.' },
          { type: 'mcq', q: 'Quel son garde-t-on presque toujours au centre ?', options: ['Les hi-hats', 'Les percussions', 'La basse', 'Les effets'], answer: 2, why: 'Les graves (kick, basse) restent au centre pour un mix solide.' },
        ],
      },
      {
        id: 'u5l3', title: 'Les effets', icon: '🌌',
        ex: [
          { type: 'info', title: 'Les effets de base', text: '<ul><li><b>Reverb</b> — de l’espace, comme dans une grande salle</li><li><b>Delay</b> — un écho qui se répète</li><li><b>EQ</b> — booster / couper des fréquences</li><li><b>Compresseur</b> — égaliser les écarts de volume</li></ul>Dans FL Studio, on les ajoute dans les <b>slots d’effets</b> d’une piste du Mixer.' },
          { type: 'match', q: 'Relie chaque effet à ce qu’il fait', pairs: [['Reverb', 'Espace, salle'], ['Delay', 'Écho'], ['EQ', 'Fréquences'], ['Compresseur', 'Dynamique']] },
          { type: 'mcq', q: 'Écoute. Lequel a de la reverb ?', options: [
            { label: 'Son A', play: { type: 'pattern', bpm: 90, bars: 1, steps: { clap: [5, 13], kick: [1, 9] }, reverb: 0.9 } },
            { label: 'Son B', play: { type: 'pattern', bpm: 90, bars: 1, steps: { clap: [5, 13], kick: [1, 9] } } }], answer: 0, why: 'Le A traîne et résonne : c’est la reverb.' },
          { type: 'mixer', q: 'Ajoute de la reverb sur le clap (20 % ou plus) mais enlève-la du kick (moins de 10 %).', bpm: 96, controls: ['vol', 'rev'],
            channels: [{ id: 'kick', name: 'Kick', inst: 'kick', steps: [1, 9, 11] }, { id: 'clap', name: 'Clap', inst: 'clap', steps: [5, 13] }],
            values: { kick: { rev: 0.6 } },
            check(v) {
              if (v.kick.rev >= 0.1) return 'Trop de reverb sur le kick : il devient flou. Descends sous 10 %.';
              if (v.clap.rev < 0.2) return 'Mets au moins 20 % de reverb sur le clap.';
            }, hint: 'Knob REVERB du kick tout en bas, celui du clap vers le haut.' },
          { type: 'mcq', q: 'Où ajoute-t-on un effet dans FL Studio ?', options: ['Dans la Playlist', 'Dans un slot d’une piste du Mixer', 'Dans le navigateur', 'Dans les options'], answer: 1, why: 'Chaque piste du Mixer a des slots d’effets.' },
        ],
      },
      {
        id: 'u5l4', title: 'Faire de la place (EQ)', icon: '🧹',
        ex: [
          { type: 'info', title: 'Le low cut', text: 'Les graves, c’est le territoire du <b>kick</b> et de la <b>basse</b>. Sur les autres sons (mélodie, hi-hats…), on coupe les graves inutiles avec un <b>low cut</b> (filtre passe-haut). Le mix devient plus clair.' },
          { type: 'mcq', q: 'Écoute. Lequel a un low cut (moins de graves) ?', options: [
            { label: 'Son A', play: { type: 'notes', bpm: 100, length: 16, inst: 'keys', notes: [{ p: 48, s: 0, l: 8 }, { p: 55, s: 0, l: 8 }, { p: 60, s: 0, l: 8 }, { p: 64, s: 0, l: 8 }, { p: 47, s: 8, l: 8 }, { p: 55, s: 8, l: 8 }, { p: 62, s: 8, l: 8 }] } },
            { label: 'Son B', play: { type: 'notes', bpm: 100, length: 16, inst: 'keys', hp: 600, notes: [{ p: 48, s: 0, l: 8 }, { p: 55, s: 0, l: 8 }, { p: 60, s: 0, l: 8 }, { p: 64, s: 0, l: 8 }, { p: 47, s: 8, l: 8 }, { p: 55, s: 8, l: 8 }, { p: 62, s: 8, l: 8 }] } }],
            answer: 1, why: 'Le B est plus fin, moins « boueux » : les graves sont coupés.' },
          { type: 'mixer', q: 'Coupe les graves du lead (low cut à 150 Hz ou plus) sans toucher au 808 (sous 50 Hz).', bpm: 100, controls: ['vol', 'hp'],
            channels: [{ id: 'bass', name: '808', inst: 'bass808', notes: [{ p: 33, s: 0, l: 7 }, { p: 33, s: 8, l: 3 }, { p: 36, s: 11, l: 5 }] },
              { id: 'lead', name: 'Lead', inst: 'synth', notes: [{ p: 57, s: 0, l: 2 }, { p: 60, s: 3, l: 2 }, { p: 64, s: 6, l: 2 }, { p: 62, s: 10, l: 4 }] }],
            values: { bass: { hp: 20 }, lead: { hp: 20 } },
            check(v) {
              if (v.bass.hp > 50) return 'Le 808 a besoin de ses graves : garde son low cut sous 50 Hz.';
              if (v.lead.hp < 150) return 'Monte le low cut du lead à 150 Hz ou plus.';
            }, hint: 'Tourne le knob LOW CUT du lead vers le haut.' },
          { type: 'mcq', q: 'Sur quel son NE mets-tu PAS de gros low cut ?', options: ['Le hi-hat', 'Le lead', 'Le 808', 'La reverb'], answer: 2, why: 'Le 808 est fait de graves : le couper le viderait.' },
        ],
      },
    ],
  },
  /* ---------------------------------------------------------------- */
  {
    id: 'u6', title: 'Projet final', subtitle: 'Ton premier morceau', color: '#ff7ad9', icon: '🚀',
    lessons: [
      {
        id: 'u6l1', title: 'Le beat', icon: '🥁',
        ex: [
          { type: 'info', title: 'Ton projet', text: 'On met tout ensemble ! Étape 1 : un beat trap à 140 BPM. Libre à toi, mais il faut au minimum :<ul><li>un kick sur le pas 1</li><li>la snare sur le 3ᵉ temps (pas 9)</li><li>au moins 6 hi-hats</li></ul>' },
          { type: 'steps', q: 'Crée ton beat trap', rows: ['kick', 'snare', 'hat', 'openhat'], bpm: 140,
            check(p) {
              if (!p.kick.includes(1)) return 'Il faut un kick sur le pas 1.';
              if (!p.snare.includes(9)) return 'La snare doit être sur le pas 9 (3ᵉ temps).';
              if (p.snare.includes(5) || p.snare.includes(13)) return 'En half-time, pas de snare sur les pas 5 et 13 !';
              if (p.hat.length < 6) return `Ajoute des hi-hats : ${p.hat.length}/6 minimum.`;
            }, hint: 'Kick sur 1, snare sur 9 seulement, et au moins 6 hi-hats.' },
        ],
      },
      {
        id: 'u6l2', title: 'La mélodie', icon: '🎹',
        ex: [
          { type: 'info', title: 'Écris ta mélodie', text: 'Compose une mélodie libre sur le beat. Astuce : reste sur les notes de <b>La mineur</b> (les touches blanches) et ça sonnera toujours bien. Au moins <b>5 notes</b>, et commence sur un <b>La</b> (A) pour poser la tonalité.' },
          { type: 'piano', q: 'Compose ta mélodie (au moins 5 notes, la 1ʳᵉ sur un La)', lengths: [1, 2, 4], free: true, low: 57, high: 76, bpm: 140,
            backing: [{ inst: 'bass808', p: 33, s: 0, l: 4 }, { inst: 'bass808', p: 33, s: 4, l: 2 }, { inst: 'bass808', p: 36, s: 6, l: 2 }],
            check(n) {
              if (n.length < 5) return `Encore un effort : ${n.length}/5 notes.`;
              const first = n.reduce((a, b) => (b.s < a.s ? b : a));
              if (first.p % 12 !== 9) return 'Ta mélodie doit commencer par un La (A).';
              if (n.some(x => isBlack(x.p))) return 'Reste sur les touches blanches pour rester en La mineur.';
            }, hint: 'Pose un La dans la 1ʳᵉ colonne, puis 4 notes blanches de ton choix.' },
        ],
      },
      {
        id: 'u6l3', title: 'Le mix final', icon: '🎧',
        ex: [
          { type: 'mixer', q: 'Mix final : kick le plus fort, 808 centré, lead avec un peu de reverb (15 %+) et un low cut (120 Hz+).', bpm: 140, controls: ['vol', 'pan', 'rev', 'hp'],
            channels: [{ id: 'kick', name: 'Kick', inst: 'kick', steps: [1, 4, 11] }, { id: 'snare', name: 'Snare', inst: 'snare', steps: [9] },
              { id: 'bass', name: '808', inst: 'bass808', notes: [{ p: 33, s: 0, l: 3 }, { p: 33, s: 3, l: 4 }, { p: 36, s: 10, l: 6 }] },
              { id: 'lead', name: 'Lead', inst: 'synth', notes: [{ p: 69, s: 0, l: 2 }, { p: 72, s: 3, l: 2 }, { p: 76, s: 6, l: 3 }, { p: 74, s: 10, l: 4 }] }],
            values: { kick: { vol: 0.5 }, bass: { pan: 0.4, vol: 0.6 }, lead: { vol: 0.7 } },
            check(v) {
              const others = ['snare', 'bass', 'lead'];
              if (others.some(k => v[k].vol >= v.kick.vol)) return 'Le kick doit être le plus fort.';
              if (Math.abs(v.bass.pan) > 0.1) return 'Recentre le 808.';
              if (v.lead.rev < 0.15) return 'Ajoute un peu de reverb sur le lead (15 % ou plus).';
              if (v.lead.hp < 120) return 'Mets un low cut sur le lead (120 Hz ou plus).';
              if (v.kick.rev > 0.15 || v.bass.rev > 0.15) return 'Pas trop de reverb sur le kick et le 808 (15 % max).';
            }, hint: 'Kick au max, double-tape le PAN du 808, puis REVERB et LOW CUT du lead.' },
          { type: 'order', q: 'Dernière étape : remets l’export dans l’ordre', answer: ['Sauvegarder le projet', 'Fichier → Exporter', 'Choisir WAV ou MP3', 'Lancer le rendu', 'Faire écouter !'] },
        ],
      },
    ],
  },
];

const ALL_LESSONS = UNITS.flatMap(u => u.lessons.map(l => ({ ...l, unit: u })));
