/* Gîte — l'équilibrage d'un petit cargo.
 *
 * Toute la pièce tient dans une phrase : le joueur ne dispose d'aucun levier
 * au monde, hormis l'ENDROIT où il pose la masse. Tout le reste en découle —
 * le moment, la fermeture, les vifs — et il n'y a donc rien à arbitrer dans
 * ce code qui ne soit déjà dans cette phrase.
 *
 * Trois grandeurs sont calculées, et nulle part ailleurs :
 *   · le MOMENT   — Σ masse × côté × bras de la couche. C'est la gîte.
 *   · la FERMETÉ  — le centre de gravité monte avec la charge haute, et la
 *                   coque perd de sa résistance : le ressort qui la ramène vers
 *                   le droit s'affaiblit. C'est ce qui la fait tanguer.
 *   · les VIFS    — un liquide hors du fond n'est pas une masse : c'est une
 *                   surface libre, et elle travaille même quand on l'a comptée.
 */
(() => {
'use strict';

/* ─────────────────────────────── la coque ─────────────────────────────── */

const COQUE   = { t: 34, cg: 0.30 };                        // coque nue, sous le fond
const BRAS    = { fond: 0.80, combine: 1.00, pont: 1.16 };  // levier de gîte par couche
const HAUT    = { fond: 0.24, combine: 0.55, pont: 0.90 };  // hauteur du centre de gravité
const SURFACE = 0.30;                                       // moment d'un vif mal arrimé
const BRASSAGE = 2.2;                                       // ce que vaut un vif secoué
const DUREE_BRASSAGE = 5;

/* Deux ballasts d'aile, que le joueur NE REMPLIT PAS au chargement : c'est le
   seul levier en mer. Une pompe y passe 6 t d'eau d'un bord à l'autre, ce qui
   déplace le moment de 12,6 unités — de quoi rendre le droit ce qui penche. */
const LESTE = { total: 24, unite: 6, bras: 1.05, cg: 0.24 };

/* Ce que la mer emporte et ne rend pas. Un liquide dans une cale haute migrate
   du côté bas et Y RESTE : chaque vague qui incline la coque pousse un peu de
   ce liquide, et l'équilibre se dégrade vague après vague.
   ⚠ C'est la SEULE chose qu'une vague puisse dégrader durablement — et c'est
   donc la seule qu'on puisse corriger. Précharger « du côté de la vague » pour
   la contrer ne marche pas : sur un oscillateur, l'extrême vaut |équilibre| +
   amplitude, décaler l'équilibre ne fait qu'ajouter. */
const GLISSEMENT = 0.0025;

const BANDES = { hMax: 18, hAlerte: 12, hSur: 6, hMoor: 5 };
const PHYS   = { gain: 34, om: 2.0, zeta: 0.22, slam: 0.70, loll: 0.045 };

/* Les places comptent autant que les refus de type : sans elles, tout le
   manifeste finit au fond, la gîte tombe à zéro par construction, et le jeu
   s'évanouit en une décision. */
const TIERS = {
  fond:    { nom: 'fond',    court: 'FOND',    places: 4 },
  combine: { nom: 'combiné', court: 'COMBINÉ', places: 6 },
  pont:    { nom: 'pont',    court: 'PONT',    places: 6 },
};

const HOLDS = [
  { id: 'bf', tier: 'fond',    bande: 'babord',  side: -1, x: 166 },
  { id: 'tf', tier: 'fond',    bande: 'tribord', side:  1, x: 294 },
  { id: 'bc', tier: 'combine', bande: 'babord',  side: -1, x: 166 },
  { id: 'tc', tier: 'combine', bande: 'tribord', side:  1, x: 294 },
  { id: 'bp', tier: 'pont',    bande: 'babord',  side: -1, x: 166 },
  { id: 'tp', tier: 'pont',    bande: 'tribord', side:  1, x: 294 },
];
const parId = (id) => HOLDS.find((h) => h.id === id);

/* Géométrie du dessin — le même pivot que celui de la physique, sinon la
   coque mentirait sur sa propre inclinaison. */
const PIVOT  = { x: 230, y: 470 };
const CASE   = { w: 96, h: 52 };
const TIER_Y = { pont: 300, combine: 366, fond: 432 };
const LESTE_Y = 460;                       // les ballasts d'aile, sous les cales

/* Glyphes volontairement banals : ▦ et ⇱ manquent à la moitié des polices de
   bureau, et une caisse illisible sur une coque qui penche n'est pas un détail. */
const TYPES = {
  vrac: { glyph: '▪', nom: 'vrac sec', aide: 'Va où tu peux.' },
  bas:  { glyph: '▼', nom: 'au fond',  aide: 'Refuse tout sauf le fond : cette machine doit rider bas.' },
  haut: { glyph: '▲', nom: 'pont',     aide: 'Ne descend pas sous le pont : trop haute pour y entrer.' },
  vifs: { glyph: '≈', nom: 'vifs',     aide: 'Veut le fond — sinon la surface libre travaille la coque.' },
};

/* ─────────────────────────────── les passages ─────────────────────────────── */

const PASSAGES = [
  {
    id: 'chenal', nom: 'Le Chenal', resume: 'Sept caisses, une seule houle annoncée. On apprend à compter.',
    graine: 20260930, force: 15, duree: 62, points: 100, face: false, rafales: false, pompes: 6,
    temps: [14, 31, 49],
    cailles: [
      { nom: 'Sacs de riz',      t: 4, type: 'vrac' },
      { nom: 'Bennes de bois',   t: 4, type: 'vrac' },
      { nom: 'Tôle emboutie',    t: 5, type: 'vrac' },
      { nom: 'Fil de cuivre',    t: 5, type: 'vrac' },
      { nom: 'Ciment',           t: 8, type: 'bas'  },
      { nom: 'Mât de rechange',  t: 3, type: 'haut' },
      { nom: 'Bidons de gasoil', t: 5, type: 'vifs' },
    ],
  },
  {
    id: 'passe-du-sud', nom: 'La Passe du Sud', resume: 'Six houles, deux liquides, et une caisse qui veut le pont.',
    graine: 771103, force: 20, duree: 70, points: 180, face: false, rafales: false, pompes: 5,
    temps: [10, 23, 36, 47, 58, 66],
    cailles: [
      { nom: 'Treuil de secours', t: 8, type: 'bas'  },
      { nom: 'Chariot élévateur', t: 6, type: 'bas'  },
      { nom: 'Cuve de mazout',    t: 7, type: 'vifs' },
      { nom: 'Fûts de goudron',   t: 4, type: 'vifs' },
      { nom: 'Conteneur haut',    t: 4, type: 'haut' },
      { nom: 'Grain en vrac',     t: 3, type: 'vrac' },
      { nom: 'Caisse à outils',   t: 5, type: 'vrac' },
      { nom: 'Tôle emboutie',     t: 5, type: 'vrac' },
      { nom: 'Bennes de bois',    t: 6, type: 'vrac' },
      { nom: 'Réserve de fanons', t: 4, type: 'vrac' },
    ],
  },
  {
    id: 'le-raz', nom: 'Le Raz', resume: 'Sept caisses vouées au fond, six cales, et la mer de bout en bout.',
    graine: 40714, force: 22, duree: 78, points: 300, face: true, rafales: false, pompes: 4,
    temps: [9, 20, 30, 40, 49, 58, 66, 73],
    cailles: [
      { nom: 'Groupe électrogène', t: 9, type: 'bas'  },
      { nom: 'Ballasts de fonte',  t: 7, type: 'bas'  },
      { nom: 'Ciment',             t: 5, type: 'bas'  },
      { nom: 'Réserve d’eau',      t: 8, type: 'vifs' },
      { nom: 'Cuve de mazout',     t: 6, type: 'vifs' },
      { nom: 'Fûts de goudron',    t: 5, type: 'vifs' },
      { nom: 'Barils de vin',      t: 4, type: 'vifs' },
      { nom: 'Mât de rechange',    t: 3, type: 'haut' },
      { nom: 'Cabine de guidage',  t: 4, type: 'haut' },
      { nom: 'Grain en vrac',      t: 5, type: 'vrac' },
      { nom: 'Sacs de riz',        t: 4, type: 'vrac' },
      { nom: 'Tôle emboutie',      t: 6, type: 'vrac' },
    ],
  },
  {
    id: 'rafale', nom: 'La Rafale', resume: 'Onze tonnes de vifs, trois caisses au pont, et des rafales sans prévenir.',
    graine: 990117, force: 25, duree: 88, points: 480, face: true, rafales: true, pompes: 4,
    temps: [8, 17, 25, 33, 41, 48, 55, 62, 68, 74, 79, 84],
    cailles: [
      { nom: 'Machine à glace',   t: 9, type: 'bas'  },
      { nom: 'Ballasts de fonte', t: 8, type: 'bas'  },
      { nom: 'Ciment',            t: 6, type: 'bas'  },
      { nom: 'Réserve d’eau',     t: 8, type: 'vifs' },
      { nom: 'Cuve de mazout',    t: 6, type: 'vifs' },
      { nom: 'Fûts de goudron',   t: 5, type: 'vifs' },
      { nom: 'Barils de vin',     t: 4, type: 'vifs' },
      { nom: 'Conteneur haut',    t: 4, type: 'haut' },
      { nom: 'Cabine de guidage', t: 3, type: 'haut' },
      { nom: 'Mât de rechange',   t: 4, type: 'haut' },
      { nom: 'Grain en vrac',     t: 5, type: 'vrac' },
      { nom: 'Tôle emboutie',     t: 6, type: 'vrac' },
      { nom: 'Sacs de riz',       t: 4, type: 'vrac' },
      { nom: 'Bennes de bois',    t: 5, type: 'vrac' },
    ],
  },
];

const SUCCES = [
  { id: 'premier-depart',  titre: 'Premier départ',  texte: 'Terminer une traversée.' },
  { id: 'premier-pompage',  titre: 'Premier pompage',  texte: 'Transférer du lest en mer.' },
  { id: 'sans-pompage',     titre: 'Sans pompage',     texte: 'Traverser sans transférer un seul litre d’eau d’un bord à l’autre.' },
  { id: 'gite-nulle',       titre: 'Gîte nulle',       texte: 'Amarrer à moins d’un degré de gîte.' },
  { id: 'au-fil-de-l-eau',  titre: 'Au fil de l’eau',  texte: 'Tenir plus de dix secondes au-delà de 6° sans coucher.' },
  { id: 'vifs-assamines',   titre: 'Vifs assaminés',   texte: 'Traverser avec tous les liquides au fond.' },
  { id: 'coque-basse',      titre: 'Coque basse',      texte: 'Traverser sans jamais rien poser au pont.' },
  { id: 'contre-la-houle',  titre: 'Contre la houle',  texte: 'Faire passer la gîte d’un côté à l’autre pendant la traversée.' },
  { id: 'chenal',           titre: 'Le Chenal',        texte: 'Terminer le premier passage.' },
  { id: 'passe-du-sud',     titre: 'La Passe du Sud',  texte: 'Terminer le deuxième passage.' },
  { id: 'le-raz',           titre: 'Le Raz',           texte: 'Terminer le passage du Raz.' },
  { id: 'rafale',           titre: 'La Rafale',        texte: 'Terminer les quatre passages.' },
];

/* ─────────────────────────────── l'Atlas ─────────────────────────────── */

/* Ce qu'on a DEMANDÉ vit dans random.json ; ce qu'on a OBTENU vit ici. La
   différence n'est pas académique : un visiteur non connecté n'obtient rien, et
   un jeu qui afficherait son bouton de registre sur la seule foi de sa
   déclaration afficherait un bouton mort. */
const atlas   = globalThis.atlasJeu || null;
const accorde = Object.assign(
  { progression: false, identite: false, classement: false, succes: false },
  (atlas && atlas.capacites) || {},
);

const CLE = 'gite.v1';
const VIERGE = { passages: {}, scores: {}, records: {}, succes: [], son: true };

let memoire = Object.assign({}, VIERGE);

function lire() {
  let local = null;
  try { local = JSON.parse(localStorage.getItem(CLE)); } catch (_) { local = null; }
  if (accorde.progression && atlas && typeof atlas.charger === 'function') {
    try {
      const distant = atlas.charger();
      if (distant && typeof distant === 'object' && Object.keys(distant).length) return Object.assign({}, VIERGE, distant);
    } catch (_) { /* on garde la mémoire locale */ }
  }
  return Object.assign({}, VIERGE, local);
}
function ecrire() {
  try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch (_) { /* une traversée ne tient pas dans une phrase */ }
  if (accorde.progression && atlas && typeof atlas.sauver === 'function') {
    try { atlas.sauver(memoire); } catch (_) { /* stockage de compte, facultatif */ }
  }
}

const pseudo = () => (accorde.identite && atlas && atlas.identite && atlas.identite.pseudo)
  ? String(atlas.identite.pseudo).slice(0, 19) : '';

const succesDebloques = new Set();
async function debloquer(id) {
  if (succesDebloques.has(id)) return;
  succesDebloques.add(id);
  if (!Array.isArray(memoire.succes)) memoire.succes = [];
  if (!memoire.succes.includes(id)) memoire.succes.push(id);
  ecrire();
  majCompteurSucces();
  if (accorde.succes && atlas && atlas.succes && typeof atlas.succes.debloquer === 'function') {
    try { await atlas.succes.debloquer(id); } catch (_) { /* le serveur refuse ce qui n'est pas déclaré */ }
  }
  const s = SUCCES.find((x) => x.id === id);
  if (s) annoncer('✦ ' + s.titre);
}

/* ─────────────────────────────── l'état ─────────────────────────────── */

const etat = {
  phase: 'accueil',          // accueil · chargement · traversee · accostage · rapport
  index: 0,
  cailles: [],
  tenant: null,              // id de la caisse en main
  selection: null,           // cale pointée au clavier
  gite: 0, vitesse: 0, salve: 0, slam: 0,
  t: 0, duree: 0, houle: [], prochaine: null,
  maxGite: 0, tenue: 0, giteMoor: 0,
  premiere: false, signeChange: 0, signeVu: 0,
  pompes: 0, pompesMax: 0, pompages: 0, brassage: 0,
  leste: { babord: LESTE.total / 2, tribord: LESTE.total / 2 }, derivee: 0,
  bouees: [],
};

/** Les trois grandeurs, en un seul endroit. */
function mesurer() {
  const secoue = etat.brassage > 0 ? BRASSAGE : 1;
  let t = COQUE.t + LESTE.total;
  let moment = (etat.leste.tribord - etat.leste.babord) * LESTE.bras + etat.derivee;
  let cgSomme = COQUE.t * COQUE.cg + LESTE.total * LESTE.cg;
  let vifsHaut = 0;
  for (const c of etat.cailles) {
    if (!c.holdId) continue;
    const h = parId(c.holdId);
    t += c.t;
    moment += c.t * h.side * BRAS[h.tier];
    cgSomme += c.t * HAUT[h.tier];
    if (c.type === 'vifs' && h.tier !== 'fond') { moment += c.t * h.side * SURFACE * secoue; vifsHaut += c.t; }
  }
  const cg = cgSomme / t;
  return {
    tonnage: t - COQUE.t, total: t, moment, cg, vifsHaut, secoue: secoue > 1,
    fermete: Math.max(0.30, Math.min(1.05, 1.05 - 1.05 * (cg - 0.25))),
    giteStatique: PHYS.gain * moment / t,
  };
}

/** Le moment par band, cumulative — c'est le tableau de bord du chargement. */
function momentsParBras() {
  const r = { babord: 0, tribord: 0 };
  r.babord = etat.leste.babord * LESTE.bras;
  r.tribord = etat.leste.tribord * LESTE.bras;
  for (const c of etat.cailles) {
    if (!c.holdId) continue;
    const h = parId(c.holdId);
    const bras = c.t * BRAS[h.tier]
      + (c.type === 'vifs' && h.tier !== 'fond' ? c.t * SURFACE * (etat.brassage > 0 ? BRASSAGE : 1) : 0);
    r[h.bande] += bras;
  }
  return r;
}

/** Transférer du lest d'un bord à l'autre. La seule action possible en mer. */
function pomper(vers) {
  if (etat.phase !== 'traversee' && etat.phase !== 'accostage') return false;
  if (etat.pompes <= 0) {
    el.caleLibre.classList.add('refus');
    el.caleLibreAide.textContent = 'Plus un litre d’eau en réserve. Le lest est figé.';
    refuser();
    journal('Plus de lest en réserve : la coque reste comme elle est.', true);
    return false;
  }
  const depart = vers < 0 ? 'tribord' : 'babord';
  const arrivee = vers < 0 ? 'babord' : 'tribord';
  if (etat.leste[depart] < LESTE.unite) {
    journal('Le ballast de ' + depart + ' est trop bas pour donner encore.', true);
    refuser();
    return false;
  }
  etat.leste[depart] -= LESTE.unite;
  etat.leste[arrivee] += LESTE.unite;
  etat.pompes--;
  etat.pompages++;
  if (etat.pompages === 1) debloquer('premier-pompage');
  gronder();
  journal('Lest transféré vers ' + arrivee + ' — 6 t d’eau passée de l’autre bord.', true);
  rendre();
  return true;
}

/* ─────────────────────────────── le son ─────────────────────────────── */

let audio = null;
function ton(freq, volume, type, duree) {
  if (!memoire.son) return;
  try {
    const Contexte = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Contexte) return;
    audio = audio || new Contexte();
    if (audio.state === 'suspended') audio.resume();
    const o = audio.createOscillator(), g = audio.createGain(), n = audio.currentTime;
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, n);
    o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.55), n + duree);
    g.gain.setValueAtTime(volume, n);
    g.gain.exponentialRampToValueAtTime(0.0001, n + duree);
    o.connect(g); g.connect(audio.destination);
    o.start(n); o.stop(n + duree + 0.02);
  } catch (_) { /* le son n'est jamais une condition de jeu */ }
}
const poserColis = () => ton(150, 0.16, 'triangle', 0.14);
const refuser    = () => ton(96, 0.13, 'sawtooth', 0.12);
const gronder    = () => ton(58, 0.30, 'sine', 1.05);
const toque      = () => ton(720, 0.11, 'sine', 0.5);
const sounder    = () => ton(70, 0.34, 'sawtooth', 1.4);

/* ─────────────────────────────── les nœuds ─────────────────────────────── */

const $ = (s) => document.querySelector(s);
const el = {
  coque: $('#coque'), ecume: $('#ecume'), bouees: $('#bouees'), cales: $('#cales'),
  liseuseGite: $('#liseuseGite'), liseuseGiteMot: $('#liseuseGiteMot'), aiguille: $('#aiguille'),
  aiguillePrevue: $('#aiguillePrevue'), reposGite: $('#reposGite'), ballasts: $('#ballasts'),
  barreBabord: $('#barreBabord'), barreTribord: $('#barreTribord'),
  valeurBabord: $('#valeurBabord'), valeurTribord: $('#valeurTribord'), bilanNote: $('#bilanNote'),
  pompePastilles: $('#pompePastilles'), pompeAide: $('#pompeAide'), piste: $('#piste'),
  blocGite: $('.liseuse .gite'), tonnage: $('#mesureTonnage'), fermete: $('#mesureFermete'),
  colis: $('#mesureColis'), vifsNote: $('#vifsNote'),
  journal: $('#journal'), marquePassage: $('#marquePassage'), pavillon: $('#pavillon'),
  phaseChargement: $('#phaseChargement'), phaseTraversee: $('#phaseTraversee'), phaseAccostage: $('#phaseAccostage'),
  caleColis: $('#caleColis'), caleLibre: $('#caleLibre'), caleLibreNom: $('#caleLibreNom'), caleLibreAide: $('#caleLibreAide'),
  boutonAppareiller: $('#boutonAppareiller'), boutonToutVider: $('#boutonToutVider'),
  houleBoite: $('.houle'), houleBarre: $('#houleBarre'), houleReste: $('#houleReste'),
  houleFleche: $('#houleFleche'), houleNom: $('#houleNom'),
  avanceeBarre: $('#avanceeBarre'), avanceeTexte: $('#avanceeTexte'), notePhase: $('#notePhase'),
  sousTitreTraversee: $('#sousTitreTraversee'),
  accostageChiffre: $('#accostageChiffre'), aiguilleAccostage: $('#aiguilleAccostage'), noteAccostage: $('#noteAccostage'),
  voileAccueil: $('#voileAccueil'), voileRapport: $('#voileRapport'), voileRegistre: $('#voileRegistre'),
  voileSucces: $('#voileSucces'), voileAide: $('#voileAide'), annonce: $('#annonce'),
  passages: $('#passages'), listeSucces: $('#listeSucces'), registreCorps: $('#registreCorps'),
  compteSucces: $('#compteSucces'), signatureAccueil: $('#signatureAccueil'), signatureRapport: $('#signatureRapport'),
  rapportKicker: $('#rapportKicker'), rapportTitre: $('#rapportTitre'), rapportNote: $('#rapportNote'),
  rapportLigne: $('#rapportLigne'), boutonRegistre: $('#boutonRegistre'), boutonSon: $('#boutonSon'),
  boutonSuivant: $('#boutonSuivant'), boutonRejouer: $('#boutonRejouer'), boutonRetour: $('#boutonRetour'),
  boutonCommencer: $('#boutonCommencer'), boutonSucces: $('#boutonSucces'), boutonSuccesAccueil: $('#boutonSuccesAccueil'),
  boutonFermerSucces: $('#boutonFermerSucces'), boutonFermerRegistre: $('#boutonFermerRegistre'),
  boutonAide: $('#boutonAide'), boutonFermerAide: $('#boutonFermerAide'),
};

const SVGNS = 'http://www.w3.org/2000/svg';
const fab = (nom, attrs, texte) => {
  const n = document.createElementNS(SVGNS, nom);
  for (const k in attrs) n.setAttribute(k, attrs[k]);
  if (texte != null) n.textContent = texte;
  return n;
};
const formater = (v, d) => Number(v).toFixed(d == null ? 1 : d).replace('.', ',') + '°';
const gros = (n) => Number(n || 0).toLocaleString('fr-FR');

/* ─────────────────────────────── le plan de houle ─────────────────────────────── */

/* Générateur déterministe : un passage se traverse toujours dans les mêmes
   conditions. Reprendre une traversée n'affronte pas un hasard neuf, elle affine
   le même placement. */
function alea(graine) {
  let s = graine >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
function planifier(p) {
  const rnd = alea(p.graine);
  return p.temps.map((t, i) => {
    const r = rnd();
    let side, kind = 'houle';
    if (p.face && r < 0.2) { side = 0; kind = 'face'; }
    else {
      side = rnd() < 0.5 ? -1 : 1;
      if (p.rafales && r > 0.8) kind = 'rafale';
    }
    return { t, side, kind, i, force: p.force * (kind === 'rafale' ? 1.42 : 1) * (0.86 + rnd() * 0.3) };
  });
}

/* ─────────────────────────────── le chargement ─────────────────────────────── */

function occupation(h, saufId) {
  return etat.cailles.filter((x) => x.holdId === h.id && x.id !== saufId).length;
}

function refus(c, h, remplissage) {
  if (c.type === 'bas' && h.tier !== 'fond') return 'Une caisse « au fond » refuse le ' + h.tier + ' : elle descend dans la cale de fond, ou rien.';
  if (c.type === 'haut' && h.tier === 'fond') return 'Une caisse de pont n’entre pas dans le fond : elle est trop haute.';
  if (c.type === 'haut' && h.tier === 'combine') return 'Une caisse de pont refuse le combiné : il lui faut le pont.';
  if (remplissage >= TIERS[h.tier].places) return 'La cale ' + h.bande + ' ' + h.tier + ' est pleine (' + TIERS[h.tier].places + ' places).';
  return null;
}

/* Les VIFS SUSPENDUS : un liquide dans une cale haute danse en permanence, et
   chaque vague qui incline la coque en pousse un peu plus bas. C'est la faute du
   chargement qui continue de travailler en mer, et la seule chose qu'on puisse
   voir s'aggraver. La pomper ne la répare pas — elle ne fait que rendre le droit
   ce qui penche. C'est la différence entre un rattrapage et une correction. */
function vifsSuspendus() {
  return etat.cailles.filter((c) => c.holdId && c.type === 'vifs' && parId(c.holdId).tier !== 'fond')
    .reduce((s, c) => s + c.t, 0);
}

function poser(h, c) {
  if (!c) return;
  const motif = refus(c, h, occupation(h, c.id));
  if (motif) {
    el.caleLibre.classList.add('refus');
    el.caleLibreAide.textContent = motif;
    refuser();
    journal(motif, true);
    return;
  }
  const etaitAQuai = !c.holdId;
  /* En mer, on ne touche plus au chargement : le seul geste est la pompe. Sans
     cette garde, un joueur pourrait « ranger » sa cargaison en mer, ce qui
     n'est ni réaliste ni sans importance. */
  if (etat.phase !== 'chargement' && !etaitAQuai) {
    journal('En mer, le chargement est fait. Il ne reste que le lest.', true);
    refuser();
    rendre();
    return;
  }
  c.holdId = h.id;
  etat.tenant = null;
  poserColis();
  journal('« ' + c.nom + ' » · ' + c.t + ' t en ' + h.bande + ' ' + h.tier + '.');
  rendre();
}
function prendre(c) {
  if (!c) return;
  etat.tenant = c.id;
  rendre();
}
function rendreAuQuai(c, silencieux) {
  if (!c || !c.holdId) return;
  if (!silencieux && etat.phase !== 'chargement') {
    journal('En mer, le chargement est fait. Il ne reste que le lest.', true);
    refuser();
    return;
  }
  c.holdId = null;
  if (!silencieux) journal('« ' + c.nom + ' » reprend le quai.', true);
}
function deposer() {
  const c = etat.cailles.find((x) => x.id === etat.tenant);
  if (c) rendreAuQuai(c, true);
  etat.tenant = null;
  rendre();
}
function prendreDessus(h) {
  const c = etat.cailles.find((x) => x.holdId === h.id && x.id !== etat.tenant);
  if (!c) { journal('La cale ' + h.bande + ' ' + h.tier + ' est vide.', true); rendre(); return; }
  rendreAuQuai(c, true);
  prendre(c);
  journal('« ' + c.nom + ' » en main — ' + c.t + ' t à déplacer.', true);
}
function viderTout() {
  let n = 0;
  for (const c of etat.cailles) if (c.holdId) { rendreAuQuai(c, true); n++; }
  etat.tenant = null;
  if (n) journal(n + ' caisse' + (n > 1 ? 's' : '') + ' remise' + (n > 1 ? 's' : '') + ' au quai.', true);
  rendre();
}
/** Le clic sur un bord de la coque, en mer, transfère du lest vers ce bord. */
function pomperVers(bande) {
  return pomper(bande === 'babord' ? -1 : 1);
}

/* ─────────────────────────────── le rendu ─────────────────────────────── */

function rendreCales() {
  el.cales.textContent = '';
  for (const h of HOLDS) {
    const y = TIER_Y[h.tier];
    const aBord = etat.cailles.filter((c) => c.holdId === h.id);
    const places = TIERS[h.tier].places;
    const trace = fab('rect', {
      class: 'cale-trace' + (etat.selection === h.id ? ' selection' : ''),
      x: h.x - CASE.w / 2, y: y - CASE.h / 2, width: CASE.w, height: CASE.h, rx: 3,
    });
    trace.dataset.hold = h.id;
    trace.setAttribute('role', 'button');
    trace.setAttribute('tabindex', '0');
    trace.setAttribute('aria-label', 'cale ' + h.bande + ' ' + h.tier + ', ' + aBord.length + ' sur ' + places + ' places'
      + (aBord.length ? ' : ' + aBord.map((c) => c.nom).join(', ') : ' : vide'));
    el.cales.appendChild(trace);

    if (!aBord.length) {
      el.cales.appendChild(fab('text', { class: 'cale-etiquette', x: h.x, y: y + 3 }, TIERS[h.tier].court));
      continue;
    }

    /* On empile par TYPE, pas par caisse : sept caisses de fond ne doivent pas
       déborder de leur cale, et « 17 t de bas » se lit d'un coup d'œil. */
    const lots = [];
    for (const c of aBord) {
      const dernierLot = lots[lots.length - 1];
      if (dernierLot && dernierLot.type === c.type) { dernierLot.t += c.t; dernierLot.n++; }
      else lots.push({ type: c.type, t: c.t, n: 1, premier: c.id });
    }
    const bh = Math.max(11, (CASE.h - 6 - 3 * (lots.length - 1)) / lots.length);
    const enMain = aBord.some((c) => c.id === etat.tenant);
    lots.forEach((lot, i) => {
      const top = y + CASE.h / 2 - 3 - (i + 1) * bh - i * 3;
      const bloc = fab('g', {});
      bloc.appendChild(fab('rect', {
        class: 'colis ' + lot.type + (enMain ? ' tenant' : ''),
        x: h.x - CASE.w / 2 + 3, y: top, width: CASE.w - 6, height: bh, rx: 2,
      }));
      if (bh >= 17) {
        bloc.appendChild(fab('text', { class: 'colis-txt', x: h.x, y: top + bh / 2 + 4 }, TYPES[lot.type].glyph));
        bloc.appendChild(fab('text', { class: 'colis-poids', x: h.x, y: top + bh / 2 + 15, 'font-size': 8 }, lot.t + ' t'));
      } else {
        bloc.appendChild(fab('text', { class: 'colis-poids', x: h.x, y: top + bh / 2 + 3.5, 'font-size': Math.max(8, Math.round(bh * 0.6)) }, lot.t + ' t'));
      }
bloc.dataset.caille = lot.premier;
      bloc.dataset.hold = h.id;
      bloc.appendChild(fab('title', {}, lot.n + ' caisse' + (lot.n > 1 ? 's' : '') + ' · ' + lot.t + ' t'));
      el.cales.appendChild(bloc);
    });

    el.cales.appendChild(fab('text', {
      class: 'cale-etiquette' + (aBord.length >= TIERS[h.tier].places ? ' plein' : ''),
      x: h.x, y: y - CASE.h / 2 - 6, 'font-size': 8,
    }, aBord.length + '/' + TIERS[h.tier].places));
  }

  /* Les deux ballasts d'aile : le SEUL levier en mer. Ils se remplissent et se
     vident pour de vrai, et on voit l'eau changer de bord. */
  el.ballasts.textContent = '';
  for (const cote of ['babord', 'tribord']) {
    const x = cote === 'babord' ? HOLDS[0].x : HOLDS[1].x;
    const t = etat.leste[cote];
    const part = Math.max(0, Math.min(1, t / LESTE.total));
    const bloc = fab('g', {});
    bloc.dataset.pompe = cote;
    bloc.setAttribute('role', 'button');
    bloc.setAttribute('tabindex', '0');
    const enMer = etat.phase === 'traversee' || etat.phase === 'accostage';
    bloc.setAttribute('aria-label', 'transférer du lest vers ' + cote + ' — ' + t + ' tonnes sur ' + LESTE.total
      + (enMer ? '' : ' : impossible, la coque est à quai'));
    bloc.appendChild(fab('rect', {
      class: 'ballast-coque',
      x: x - 42, y: LESTE_Y, width: 84, height: 18, rx: 2,
    }));
    const hautEau = LESTE_Y + 16 - part * 16;
    bloc.appendChild(fab('rect', {
      class: 'ballast-eau',
      x: x - 40, y: hautEau, width: 80, height: Math.max(1.5, LESTE_Y + 16 - hautEau), rx: 1.5,
    }));
    bloc.appendChild(fab('text', { class: 'ballast-txt', x, y: LESTE_Y + 13 }, t + ' t'));
    el.ballasts.appendChild(bloc);
  }
}

function rendreQuai() {
  el.caleColis.textContent = '';
  el.caleColis.classList.toggle('dense', etat.cailles.length > 9);
  for (const c of etat.cailles) {
    const li = document.createElement('li');
    if (c.id === etat.tenant) li.classList.add('tenant');
    else if (c.holdId) li.classList.add('charge');
    li.dataset.caille = c.id;
    const glyphe = document.createElement('span');
    glyphe.className = 'glyph ' + c.type;
    glyphe.textContent = TYPES[c.type].glyph;
    const nom = document.createElement('span');
    nom.textContent = c.nom;
    const ou = document.createElement('span');
    ou.className = 'where';
    ou.textContent = c.holdId ? (parId(c.holdId).bande + ' · ' + parId(c.holdId).tier) : TYPES[c.type].nom;
    const poids = document.createElement('span');
    poids.className = 'poids';
    poids.textContent = c.t + ' t';
    li.append(glyphe, nom, ou, poids);
    el.caleColis.appendChild(li);
  }
  if (!etat.cailles.some((c) => !c.holdId && c.id !== etat.tenant)) {
    const li = document.createElement('li');
    li.className = 'vide';
    li.textContent = etat.phase === 'chargement' ? 'Tout est à bord — tu peux appareiller.' : 'Le quai est vide.';
    el.caleColis.appendChild(li);
  }
}

function rendreMesures() {
  const m = mesurer();
  const g = Math.abs(etat.gite);
  el.liseuseGite.textContent = formater(etat.gite);
  el.liseuseGiteMot.textContent = Math.abs(etat.gite) < 0.4 ? 'coque droite' : (etat.gite > 0 ? 'de tribord' : 'de bâbord');
  el.aiguille.style.left = (50 + Math.max(-50, Math.min(50, etat.gite / BANDES.hMax * 50))) + '%';

  /* Tant qu'on charge, la gîte PRÉVUE est une autre aiguille. En mer, c'est le
     POINT DE REPOS — là où la coque se couche une fois le ballant amorti, donc la
     vérité sur son équilibre, dérive comprise. C'est ce qu'il faut regarder. */
  const prevue = etat.phase === 'chargement';
  el.aiguillePrevue.classList.toggle('repos', !prevue);
  el.aiguillePrevue.style.left = (50 + Math.max(-50, Math.min(50, m.giteStatique / BANDES.hMax * 50))) + '%';
  el.reposGite.textContent = formater(m.giteStatique);
  el.reposGite.className = Math.abs(m.giteStatique) >= BANDES.hSur ? 'alerte' : '';

  el.blocGite.classList.toggle('alerte', g >= BANDES.hSur && g < BANDES.hAlerte);
  el.blocGite.classList.toggle('peril', g >= BANDES.hAlerte);
  el.tonnage.textContent = m.tonnage + ' t';
  el.fermete.textContent = m.secoue ? 'chahutée' : m.fermete > 0.85 ? 'ferme' : m.fermete > 0.62 ? 'moyenne' : 'tendre';
  el.colis.textContent = etat.cailles.filter((c) => c.holdId).length + ' / ' + etat.cailles.length;
  el.vifsNote.hidden = m.vifsHaut === 0;
  if (m.vifsHaut) el.vifsNote.textContent = '⚠ ' + m.vifsHaut + ' t de vifs hors du fond — la surface libre travaille la coque.';
}

/* Le bilan du chargement, dans les mêmes unités que la coque : une barre par
   band, et la différence fait la gîte. C'est le seul endroit où le joueur peut
   vraiment raisonner au lieu de tâtonner. */
function rendreBilan() {
  const bras = momentsParBras();
  const m = mesurer();
  const max = Math.max(1, bras.babord, bras.tribord);
  el.barreBabord.style.width = (bras.babord / max * 100).toFixed(1) + '%';
  el.barreTribord.style.width = (bras.tribord / max * 100).toFixed(1) + '%';
  el.valeurBabord.textContent = bras.babord.toFixed(1).replace('.', ',');
  el.valeurTribord.textContent = bras.tribord.toFixed(1).replace('.', ',');
  const ecart = bras.babord - bras.tribord;
  const aBord = etat.cailles.filter((c) => c.holdId).length;
  el.bilanNote.textContent = !aBord
    ? 'La coque est vide : deux moments égaux s’annulent exactement.'
    : (Math.abs(m.giteStatique) < 0.4
      ? 'Moments égaux. Elle partira droite — jusqu’à la première houle.'
      : 'Elle partira à ' + formater(m.giteStatique) + ' de ' + (ecart > 0 ? 'bâbord' : 'tribord')
        + '. Déplacez ' + (ecart > 0 ? 'du tribord vers bâbord' : 'du bâbord vers tribord') + ' pour corriger.');
}

function rendrePompes() {
  if (etat.phase === 'accueil' || etat.phase === 'rapport') return;
  const n = etat.pompesMax;
  if (el.pompePastilles.children.length !== n) {
    el.pompePastilles.textContent = '';
    for (let i = 0; i < n; i++) el.pompePastilles.appendChild(document.createElement('i'));
  }
  [...el.pompePastilles.children].forEach((p, i) => p.className = i < etat.pompes ? '' : 'spent');
  el.pompeAide.textContent = etat.pompes === 0
    ? 'Plus une pompe : le chargement est figé.'
    : (etat.pompes === 1 ? 'Dernier transfert.' : 'Chaque pompage passe 6 t d’eau d’un bord à l’autre.');
}

/** La piste des houles : toutes, d'un coup. Passées en creux, à venir en couleur. */
function rendrePiste() {
  if (el.piste.children.length !== etat.houle.length) {
    el.piste.textContent = '';
    for (const h of etat.houle) {
      const li = document.createElement('li');
      li.style.left = (h.t / etat.duree * 100).toFixed(1) + '%';
      const cote = h.side === 0 ? '▼' : (h.side < 0 ? '◀' : '▶');
      const genre = h.kind === 'rafale' ? 'rafale' : h.kind === 'face' ? 'clapot' : 'houle';
      li.append(
        document.createTextNode(genre + ' ' + Math.round(h.t) + ' s'),
        (() => { const b = document.createElement('b'); b.textContent = cote; return b; })(),
        (() => { const i = document.createElement('i'); return i; })(),
      );
      li.className = h.kind === 'rafale' ? 'rafale' : h.kind === 'face' ? 'face' : '';
      el.piste.appendChild(li);
    }
  }
  [...el.piste.children].forEach((li, i) => {
    li.classList.toggle('passee', etat.houle[i].t < etat.t);
  });
}

function rendre() {
  rendreCales();
  rendreQuai();
  rendreMesures();
  rendreBilan();
  rendrePompes();
  const t = etat.cailles.find((x) => x.id === etat.tenant);
  el.caleLibre.classList.remove('refus');
  if (t) {
    el.caleLibreNom.textContent = '« ' + t.nom + ' » · ' + t.t + ' t · ' + TYPES[t.type].nom;
    el.caleLibreAide.textContent = TYPES[t.type].aide;
  } else {
    el.caleLibreNom.textContent = 'aucune caisse en main';
    el.caleLibreAide.textContent = 'Un clic sur un colis du quai, puis un clic sur une cale. Clic droit sur une cale pour en reprendre le dessus.';
  }
  const reste = etat.cailles.filter((c) => !c.holdId).length;
  el.boutonAppareiller.disabled = reste > 0;
  el.boutonAppareiller.textContent = reste > 0 ? 'Il reste ' + reste + ' au quai' : 'Appareiller';
}

function journal(txt, alerte) {
  el.journal.textContent = txt;
  el.journal.classList.toggle('alerte', !!alerte);
}
let annonceTimer = 0;
function annoncer(txt) {
  el.annonce.textContent = txt;
  el.annonce.hidden = false;
  clearTimeout(annonceTimer);
  annonceTimer = setTimeout(() => { el.annonce.hidden = true; }, 2400);
}

/* ─────────────────────────────── la boucle ─────────────────────────────── */

const calme = matchMedia('(prefers-reduced-motion: reduce)').matches;
let dernier = 0;

function boucle(ts) {
  const dt = Math.min(0.05, (ts - dernier) / 1000 || 0);
  dernier = ts;

  const m = mesurer();
  const k = m.fermete * (etat.slam > 0 ? PHYS.slam : 1);
  const w = PHYS.om * Math.sqrt(k);
  let acc = -w * w * (etat.gite - m.giteStatique) - 2 * PHYS.zeta * w * etat.vitesse;
  /* Au-delà de 8°, le bras de redressement décroît : la coque coule au lieu de
     se relever. Sans ce terme, une mauvaise répartition n'aurait aucune sanction
     réelle — la coque se porterait toute seule jusqu'à la fin. Le terme suit le
     SENS de la gîte : déjà à bâbord, elle s'enfonce vers bâbord. */
  if (Math.abs(etat.gite) > 8) acc += PHYS.loll * etat.gite * Math.abs(etat.gite);
  etat.vitesse += acc * dt;
  etat.gite += etat.vitesse * dt;
  if (etat.slam > 0) etat.slam -= dt;
  if (etat.brassage > 0) etat.brassage -= dt;

  const enMer = etat.phase === 'traversee' || etat.phase === 'accostage';
  if (enMer) {
    etat.t += dt;
    const g = Math.abs(etat.gite);
    if (g > etat.maxGite) etat.maxGite = g;
    etat.tenue = g > BANDES.hSur ? etat.tenue + dt : 0;
    if (g >= BANDES.hMax) echouer();
  }

  /* La coque suit la physique, jamais l'inverse. Le tassement vertical est un
     effort de rendu : il ne touche à aucun des trois termes ci-dessus. */
  const tasser = enMer ? Math.sin(etat.t * 2.1) * (1.6 + etat.salve * 9) : 0;
  el.coque.setAttribute('transform',
    'translate(0 ' + tasser.toFixed(2) + ') rotate(' + (etat.gite * 0.86).toFixed(2) + ' ' + PIVOT.x + ' ' + PIVOT.y + ')');

  etat.salve = Math.max(0, etat.salve - dt * 2.2);
  const ampleur = calme ? 1.2 : (3 + etat.salve * 14 + Math.abs(etat.vitesse) * 0.5);
  let d = 'M-24 372';
  for (let x = -24; x <= 484; x += 24) {
    const y = 372 - Math.sin((x + etat.t * 110) / 76) * ampleur - Math.sin((x - etat.t * 190) / 31) * ampleur * 0.4;
    d += ' Q' + (x + 12) + ' ' + y.toFixed(1) + ' ' + (x + 24) + ' 372';
  }
  el.ecume.setAttribute('d', d);

  /* Les bouées défilent quand on avance, et s'effacent au quai. */
  if (etat.bouees.length) {
    const coulisse = enMer ? etat.t * 26 : 0;
    el.bouees.style.opacity = enMer ? '1' : '0.25';
    etat.bouees.forEach((n, i) => {
      n.setAttribute('x', (((i * 132 - coulisse) % 528) + 528) % 528 - 34);
    });
  }

  if (etat.phase === 'traversee') phaseTraversee();
  else if (etat.phase === 'accostage') phaseAccostage();
  else rendreMesures();

  requestAnimationFrame(boucle);
}

/* ─────────────────────────────── les phases ─────────────────────────────── */

function phaseTraversee() {
  const m0 = () => mesurer().giteStatique;
  while (etat.prochaine && etat.t >= etat.prochaine.t) {
    const h = etat.prochaine;
    etat.prochaine = etat.houle[h.i + 1] || null;
    tomberHoule(h);
  }
  const suivant = etat.prochaine;
  if (suivant) {
    const reste = Math.max(0, suivant.t - etat.t);
    const precedente = etat.houle[suivant.i - 1];
    const fenetre = Math.max(3, suivant.t - (precedente ? precedente.t : 0));
    el.houleBarre.style.width = (Math.min(1, 1 - reste / fenetre) * 100).toFixed(1) + '%';
    el.houleReste.textContent = Math.ceil(reste) + ' s';
    const de = suivant.side === 0 ? 'de face' : (suivant.side < 0 ? 'de bâbord' : 'de tribord');
    const lisible = (suivant.kind === 'rafale' ? 'rafale ' : suivant.kind === 'face' ? 'clapot ' : 'houle ') + de;
    if (el.houleNom.textContent !== lisible) {
      el.houleFleche.textContent = suivant.side === 0 ? '▼' : (suivant.side < 0 ? '◀' : '▶');
      el.houleNom.textContent = lisible;
      el.sousTitreTraversee.textContent = suivant.side === 0
        ? 'Un clapot de face ne l’incline pas, mais il la secoue.'
        : 'La houle vient ' + de + ' — regardez où la coque se repose après le ballant.';
    }
    el.houleBoite.classList.toggle('imminent', reste < 2.2);
    el.notePhase.classList.toggle('alerte', reste < 2.2);
    el.notePhase.textContent = reste < 2.2
      ? 'Elle arrive.'
      : (vifsSuspendus()
        ? vifsSuspendus() + ' t de vifs en suspension : chaque vague en fera glisser un peu plus bas.'
        : (Math.abs(m0()) > BANDES.hSur
          ? 'Elle se repose à ' + formater(m0()) + ' de gîte — pompez du bon côté pour la ramener au droit.'
          : 'Rien à signaler : la coque se repose droite.'));
  } else {
    el.houleBarre.style.width = '100%';
    el.houleReste.textContent = '—';
    el.houleFleche.textContent = '—';
    el.houleNom.textContent = 'chenal abrité';
    el.notePhase.textContent = 'Plus de houle jusqu’à la passe.';
    el.notePhase.classList.remove('alerte');
  }
  el.avanceeBarre.style.width = Math.min(100, etat.t / etat.duree * 100).toFixed(1) + '%';
  el.avanceeTexte.textContent = Math.round(etat.t) + ' s / ' + etat.duree + ' s';
  rendrePiste();
  rendreMesures();
  if (etat.t >= etat.duree) entrerAccostage();
}

function entrerAccostage() {
  etat.phase = 'accostage';
  el.phaseTraversee.hidden = true;
  el.phaseAccostage.hidden = false;
  journal('Passe atteinte. Plus de houle — amenez la gîte sous ' + BANDES.hMoor + '°.', true);
  rendre();
}

function phaseAccostage() {
  const g = etat.gite;
  const droite = Math.abs(g) < BANDES.hMoor;
  el.accostageChiffre.textContent = formater(g);
  el.aiguilleAccostage.style.left = (50 + Math.max(-50, Math.min(50, g / BANDES.hMax * 50))) + '%';
  el.noteAccostage.classList.toggle('alerte', droite);
  el.noteAccostage.textContent = droite
    ? 'Droite. Elle va mouiller.'
    : (g > 0 ? 'Trop à tribord : allège tribord, ou charge bâbord.' : 'Trop à bâbord : allège bâbord, ou charge tribord.');
  rendreMesures();
  if (droite) { arriver(true); return; }
  if (etat.t >= etat.duree + 15) arriver(false);
}

function tomberHoule(h) {
  etat.salve = 1;
  if (!etat.premiere) { etat.premiere = true; journal('Première houle. La coque répond.', true); }
  if (h.side === 0) {
    etat.slam = 1.9;
    journal('Un clapot de face : la coque travaille, mais elle ne penche pas.', true);
    gronder();
    return;
  }
  const m = mesurer();
  const force = h.force / (0.55 + m.fermete);
  etat.vitesse += -h.side * force;
  /* Et la vague EMPORTE du liquide mal arrimé : elle le pousse du côté bas, où il
     reste. C'est la seule dégradation qu'une vague laisse derrière elle, et la
     seule qu'on puisse corriger ensuite. */
  const glisse = force * GLISSEMENT * (vifsSuspendus() + 6);
  etat.derivee += -h.side * glisse;
  journal(h.kind === 'rafale'
    ? 'Rafale de ' + (h.side < 0 ? 'bâbord' : 'tribord') + ' — ' + (vifsSuspendus() ? 'et les vifs ont glissé du côté bas.' : 'propre, rien n’a suivi.')
    : 'Houle de ' + (h.side < 0 ? 'bâbord' : 'tribord') + '.');
  gronder();
  const signe = Math.sign(etat.gite);
  if (signe) {
    if (etat.signeVu && signe !== etat.signeVu) {
      etat.signeChange++;
      if (etat.signeChange >= 2) debloquer('contre-la-houle');
    }
    etat.signeVu = signe;
  }
}

function demarrer(index) {
  const p = PASSAGES[index];
  etat.phase = 'chargement';
  etat.index = index;
  etat.cailles = p.cailles.map((c, i) => ({ id: i, holdId: null, t: c.t, type: c.type, nom: c.nom }));
  etat.tenant = null;
  etat.selection = null;
  etat.gite = 0; etat.vitesse = 0; etat.slam = 0; etat.salve = 0;
  etat.t = 0; etat.duree = p.duree;
  etat.houle = planifier(p);
  etat.prochaine = etat.houle[0] || null;
  etat.maxGite = 0; etat.tenue = 0; etat.giteMoor = 0;
  etat.pompes = p.pompes; etat.pompesMax = p.pompes; etat.pompages = 0; etat.brassage = 0;
  etat.leste = { babord: LESTE.total / 2, tribord: LESTE.total / 2 };
  etat.derivee = 0;
  etat.premiere = false; etat.signeChange = 0; etat.signeVu = 0;
  el.marquePassage.textContent = p.nom;
  el.phaseChargement.hidden = false;
  el.phaseTraversee.hidden = true;
  el.phaseAccostage.hidden = true;
  el.voileAccueil.hidden = true;
  el.voileRapport.hidden = true;
  rendre();
  journal(p.resume);
}

function appareiller() {
  if (etat.cailles.some((c) => !c.holdId)) return;
  etat.phase = 'traversee';
  etat.t = 0;
  etat.signeVu = 0;
  el.phaseChargement.hidden = true;
  el.phaseTraversee.hidden = false;
  const m = mesurer();
  journal('On appareille avec ' + m.tonnage + ' t — elle partira à ' + formater(m.giteStatique)
    + '. Première houle à ' + (etat.prochaine ? etat.prochaine.t : '—') + ' s.');
  rendre();
}

function arriver(propre) {
  etat.phase = 'rapport';
  etat.giteMoor = Math.abs(etat.gite);
  const p = PASSAGES[etat.index];
  const maxG = etat.maxGite;
  const ancien = memoire.records[p.id];

  if (!memoire.passages[p.id]) debloquer(p.id);
  if (p.id === 'rafale') debloquer('rafale');
  debloquer('premier-depart');
  if (propre && etat.giteMoor < 1) debloquer('gite-nulle');
  if (etat.pompages === 0) debloquer('sans-pompage');
  if (etat.tenue > 10) debloquer('au-fil-de-l-eau');
  if (mesurer().vifsHaut === 0 && etat.cailles.some((c) => c.type === 'vifs')) debloquer('vifs-assamines');
  if (etat.cailles.some((c) => c.holdId) && !etat.cailles.some((c) => c.holdId && parId(c.holdId).tier === 'pont')) debloquer('coque-basse');

  let score = 300 + p.points + Math.max(0, Math.round(560 - maxG * 26));
  if (propre) score += 220;
  if (maxG < 3) score += 120;
  if (etat.giteMoor < 1) score += 100;
  score = Math.max(50, Math.round(score));

  /* La couleur suit le fait, pas l'humeur : seul ce qui a raté est rouge. Un
   « PASSABLE » en rouge apprend au joueur à ignorer la couleur ensuite. */
  let note, classe;
  if (!propre) { note = 'ACCOSTAGE SAUVAGE'; classe = 'mal'; }
  else if (maxG < 3 && etat.giteMoor < 1) { note = 'SANS FAUTE'; classe = 'ok'; }
  else if (maxG < BANDES.hSur) { note = 'PROPRE'; classe = 'ok'; }
  else if (maxG < BANDES.hAlerte) { note = 'PASSABLE'; classe = ''; }
  else { note = 'TANGAGE'; classe = 'alerte'; }

  memoire.passages[p.id] = true;
  memoire.scores[p.id] = Math.max(memoire.scores[p.id] || 0, score);
  if (ancien == null || maxG < ancien) memoire.records[p.id] = Number(maxG.toFixed(1));
  ecrire();
  rendrePassages();

  el.rapportKicker.textContent = propre ? 'accostage' : 'accostage difficile';
  el.rapportTitre.textContent = propre ? 'Amarrée, gîte sous ' + BANDES.hMoor + '°' : 'Elle a mouillé de travers';
  el.rapportNote.textContent = note;
  el.rapportNote.className = 'note-finale ' + classe;
  el.rapportLigne.textContent =
    'Amarrée à ' + formater(etat.giteMoor) + ' de gîte.\n'
    + 'Plus grande gîte : ' + formater(maxG) + (ancien == null ? '' : '  (record ' + formater(ancien) + ')') + '\n'
    + 'Score : ' + gros(score) + ' points   ·   meilleur : ' + gros(memoire.scores[p.id]) + '\n'
    + (etat.pompages === 0
      ? 'Aucun transfert de lest en mer — le chargement tenait seul.'
      : etat.pompages + ' transfert' + (etat.pompages > 1 ? 's' : '') + ' de lest en mer, '
        + 'il en reste ' + etat.pompes + ' sur ' + etat.pompesMax + '.');
  el.signatureRapport.textContent = pseudo()
    ? pseudo() + (accorde.progression ? ' · score enregistré' : ' · score sur cet appareil')
    : (accorde.classement ? 'Connecté pour figurer au registre' : 'Score sur cet appareil');
  el.boutonSuivant.hidden = !(memoire.passages[p.id] && PASSAGES[etat.index + 1]);
  el.voileRapport.hidden = false;

  if (accorde.classement && atlas && typeof atlas.soumettreScore === 'function') {
    atlas.soumettreScore(score, p.nom + ' · ' + note).catch(() => {});
  }
}

/** La cale dont le moment a le plus pesé : sans elle, le naufrage n'apprend rien. */
function caleFautive() {
  let pire = null, poids = 0;
  for (const c of etat.cailles) {
    if (!c.holdId) continue;
    const h = parId(c.holdId);
    const p = c.t * BRAS[h.tier] * h.side;
    if (Math.abs(p) > poids) { poids = Math.abs(p); pire = { c, h }; }
  }
  return pire;
}

function echouer() {
  if (etat.phase === 'rapport') return;
  etat.phase = 'rapport';
  sounder();
  const cote = etat.gite > 0 ? 'tribord' : 'bâbord';
  const fautive = caleFautive();
  el.rapportKicker.textContent = 'couchée sur ' + cote;
  el.rapportTitre.textContent = 'Elle a couché';
  el.rapportNote.textContent = 'NAUFRAGE';
  el.rapportNote.className = 'note-finale mal';
  el.rapportLigne.textContent =
    'Plus grande gîte : ' + formater(etat.maxGite) + '\n'
    + 'Elle a passé ' + BANDES.hMax + '° sans se relever.\n'
    + (fautive
      ? 'La caisse la plus lourde de moment était « ' + fautive.c.nom + ' », '
        + fautive.c.t + ' t en ' + fautive.h.bande + ' ' + fautive.h.tier + '. '
        + (etat.brassage > 0 || fautive.c.type === 'vifs'
          ? 'Les vifs ajoutent un moment de surface libre que le manifeste ne mentionne pas.'
          : 'Allégez-la, ou mettez en face de quoi la compenser avant de partir.')
      : 'Le moment était trop grand, ou la charge trop haute.');
  el.signatureRapport.textContent = 'Rien n’est enregistré : ce passage n’a pas abouti.';
  el.boutonSuivant.hidden = true;
  el.voileRapport.hidden = false;
}

/* ─────────────────────────────── les écrans ─────────────────────────────── */

function premierOuvert() {
  const i = PASSAGES.findIndex((p) => !memoire.passages[p.id]);
  return i === -1 ? 0 : i;
}

function rendrePassages() {
  el.passages.textContent = '';
  PASSAGES.forEach((p, i) => {
    const fait = !!memoire.passages[p.id];
    const ouvert = i === 0 || !!memoire.passages[PASSAGES[i - 1].id];
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'passage';
    b.disabled = !ouvert;
    const titre = document.createElement('b');
    titre.textContent = p.nom;
    const resume = document.createElement('small');
    resume.textContent = ouvert
      ? p.resume + ' · ' + p.cailles.length + ' caisses · ' + p.temps.length + ' houles'
      : 'Terminez le passage précédent.';
    const etatB = document.createElement('span');
    etatB.className = 'etat' + (fait ? '' : ' ferme');
    etatB.textContent = fait ? '✔ ' + gros(memoire.scores[p.id]) + ' pts' : ouvert ? 'à faire' : 'fermé';
    b.append(titre, resume, etatB);
    b.addEventListener('click', () => demarrer(i));
    el.passages.appendChild(b);
  });
  el.signatureAccueil.textContent = pseudo()
    ? pseudo() + (accorde.progression ? ' · progression sur le compte' : ' · progression sur cet appareil')
    : 'Progression sur cet appareil';
}

function majCompteurSucces() {
  el.compteSucces.textContent = succesDebloques.size + '/' + SUCCES.length;
  el.boutonSuccesAccueil.textContent = 'carnet de bord · ' + succesDebloques.size + '/' + SUCCES.length;
}

/** Le carnet reste atteignable depuis la carte d'accueil : c'est là qu'on regarde
    en revenant, et l'écran d'accueil couvre l'en-tête. */
function ouvrirSucces() { rendreSucces(); el.voileSucces.hidden = false; }

function rendreSucces() {
  el.listeSucces.textContent = '';
  for (const s of SUCCES) {
    const li = document.createElement('li');
    const obtenu = succesDebloques.has(s.id);
    if (obtenu) li.classList.add('obtenu');
    const e = document.createElement('span');
    e.className = 'etat';
    e.textContent = obtenu ? '✔' : '·';
    const bloc = document.createElement('div');
    const b = document.createElement('b');
    b.textContent = s.titre;
    const sm = document.createElement('small');
    sm.textContent = s.texte;
    bloc.append(b, sm);
    li.append(e, bloc);
    el.listeSucces.appendChild(li);
  }
}

async function ouvrirRegistre() {
  el.registreCorps.textContent = 'Le registre se consulte…';
  el.voileRegistre.hidden = false;
  let lignes = [];
  if (accorde.classement && atlas && typeof atlas.classement === 'function') {
    try {
      const brut = await atlas.classement(10);
      lignes = Array.isArray(brut) ? brut : (brut && Array.isArray(brut.scores) ? brut.scores : []);
    } catch (_) { lignes = []; }
  }
  const box = document.createElement('div');
  box.className = 'classement-liste';
  if (!lignes.length) {
    const p = document.createElement('p');
    p.className = 'accroche';
    p.textContent = accorde.classement
      ? 'Personne n’a encore inscrit de traversée. Soyez le premier.'
      : 'Le registre est hors d’atteinte : il faut être connecté pour y figurer. Votre score, lui, reste sur cet appareil.';
    box.appendChild(p);
  } else {
    lignes.forEach((r, i) => {
      const li = document.createElement('div');
      const mien = r.pseudo && pseudo() && r.pseudo === pseudo();
      li.className = 'classement-ligne' + (mien ? ' moi' : '');
      const n = document.createElement('span');
      n.textContent = String(i + 1);
      const nom = document.createElement('span');
      nom.textContent = r.pseudo || r.nom || 'sans nom';
      const sc = document.createElement('span');
      sc.textContent = gros(r.score) + ' pts';
      li.append(n, nom, sc);
      box.appendChild(li);
    });
  }
  el.registreCorps.textContent = '';
  el.registreCorps.appendChild(box);
}

/* ─────────────────────────────── les commandes ─────────────────────────────── */

/* En mer, la coque n'est plus une cible de rangement : on ne bouge plus la
   cargaison, on transfère du lest. Un clic sur un bord, ou sur un ballast. */
function surCale(e) {
  if (e.type === 'contextmenu') e.preventDefault();
  const pompe = e.target.closest('[data-pompe]');
  if (pompe) { pomperVers(pompe.dataset.pompe); return; }
  const enMer = etat.phase === 'traversee' || etat.phase === 'accostage';
  const zone = e.target.closest('[data-hold]');
  const bloc = e.target.closest('[data-caille]');
  const enMain = etat.cailles.find((c) => c.id === etat.tenant);

  if (enMer) {
    const h = zone ? parId(zone.dataset.hold) : (bloc ? parId(bloc.dataset.hold) : null);
    if (!h) return;
    pomperVers(h.bande);
    return;
  }
  if (zone && enMain) { etat.selection = zone.dataset.hold; poser(parId(zone.dataset.hold), enMain); return; }
  if (bloc) {
    const c = etat.cailles.find((x) => x.id === Number(bloc.dataset.caille));
    if (!c) return;
    if (c.id === etat.tenant) { deposer(); return; }
    rendreAuQuai(c);
    prendre(c);
    journal('« ' + c.nom + ' » en main — ' + c.t + ' t à déplacer.', true);
    return;
  }
  if (zone) {
    const h = parId(zone.dataset.hold);
    etat.selection = h.id;
    if (e.type === 'contextmenu' || e.shiftKey) prendreDessus(h);
    else rendre();
  }
}

/* Les chiffres ne font QUE choisir la cale ; en mer, ← et → pompent le lest. */
function touches(e) {
  if (e.key === 'm' || e.key === 'M') { basculerSon(); return; }
  if (e.key === 'Escape') { deposer(); return; }
  if (!el.voileAccueil.hidden) return;

  const enMer = etat.phase === 'traversee' || etat.phase === 'accostage';
  if (enMer) {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'q') { pomper(-1); return; }
    if (e.key === 'ArrowRight' || e.key === 'd') { pomper(1); return; }
    return;
  }

  const n = Number(e.key);
  if (n >= 1 && n <= HOLDS.length) {
    const h = HOLDS[n - 1];
    etat.selection = h.id;
    const enMain = etat.cailles.find((c) => c.id === etat.tenant);
    if (enMain) poser(h, enMain);
    else rendre();
    return;
  }
  if (e.key === 'e' || e.key === 'E') {
    if (!etat.selection) return;
    const h = parId(etat.selection);
    const enMain = etat.cailles.find((c) => c.id === etat.tenant);
    if (enMain) poser(h, enMain);
    else prendreDessus(h);
  }
}

function basculerSon() {
  memoire.son = !memoire.son;
  ecrire();
  el.boutonSon.setAttribute('aria-pressed', String(memoire.son));
  el.boutonSon.textContent = memoire.son ? '♪ son' : '♪ couper';
  if (memoire.son) toque();
}

function quitterVoiles() {
  el.voileAccueil.hidden = true;
  el.voileRapport.hidden = true;
  el.voileRegistre.hidden = true;
  el.voileSucces.hidden = true;
  el.voileAide.hidden = true;
}

function init() {
  memoire = lire();
  if (!Array.isArray(memoire.succes)) memoire.succes = [];
  memoire.succes.forEach((id) => succesDebloques.add(id));

  el.bouees.textContent = '';
  etat.bouees = [0, 1, 2, 3].map(() => { const n = fab('text', { x: 0, y: 352, 'font-size': 15 }, '⚑'); el.bouees.appendChild(n); return n; });

  el.cales.addEventListener('click', surCale);
  el.cales.addEventListener('contextmenu', surCale);
  el.caleColis.addEventListener('click', (e) => {
    const li = e.target.closest('[data-caille]');
    if (!li) return;
    const c = etat.cailles.find((x) => x.id === Number(li.dataset.caille));
    if (!c) return;
    if (c.id === etat.tenant) { deposer(); return; }
    rendreAuQuai(c);
    prendre(c);
    journal('« ' + c.nom + ' » en main — ' + c.t + ' t à déplacer.', true);
  });
  el.boutonAppareiller.addEventListener('click', appareiller);
  el.boutonToutVider.addEventListener('click', viderTout);
  el.boutonSon.addEventListener('click', basculerSon);
  el.boutonSucces.addEventListener('click', ouvrirSucces);
  el.boutonSuccesAccueil.addEventListener('click', ouvrirSucces);
  el.boutonFermerSucces.addEventListener('click', () => { el.voileSucces.hidden = true; });
  el.boutonRegistre.addEventListener('click', ouvrirRegistre);
  el.boutonFermerRegistre.addEventListener('click', () => { el.voileRegistre.hidden = true; });
  el.boutonAide.addEventListener('click', () => { el.voileAide.hidden = false; });
  el.boutonFermerAide.addEventListener('click', () => { el.voileAide.hidden = true; });
  el.boutonCommencer.addEventListener('click', () => demarrer(premierOuvert()));
  el.boutonRejouer.addEventListener('click', () => { quitterVoiles(); demarrer(etat.index); });
  el.boutonSuivant.addEventListener('click', () => { quitterVoiles(); demarrer(etat.index + 1); });
  el.boutonRetour.addEventListener('click', () => {
    quitterVoiles();
    etat.phase = 'accueil';
    rendrePassages();
    el.voileAccueil.hidden = false;
  });
  document.addEventListener('keydown', touches);

  if (accorde.classement) el.boutonRegistre.hidden = false;
  if (pseudo()) { el.pavillon.hidden = false; el.pavillon.textContent = pseudo(); }
  el.boutonSon.setAttribute('aria-pressed', String(memoire.son));
  el.boutonSon.textContent = memoire.son ? '♪ son' : '♪ couper';

  rendrePassages();
  majCompteurSucces();
  rendre();
  journal('Le cargo est à quai. On charge.');
  requestAnimationFrame((ts) => { dernier = ts; boucle(ts); });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();