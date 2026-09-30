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
const TIER_Y = { pont: 300, combine: 372, fond: 444 };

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
    graine: 20260930, force: 15, duree: 62, points: 100, face: false, rafales: false,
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
    graine: 771103, force: 20, duree: 70, points: 180, face: false, rafales: false,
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
    graine: 40714, force: 22, duree: 78, points: 300, face: true, rafales: false,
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
    graine: 990117, force: 25, duree: 88, points: 480, face: true, rafales: true,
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
  { id: 'sans-retouche',    titre: 'Sans retouche',    texte: 'Traverser sans déplacer un seul colis après l’appareillage.' },
  { id: 'gite-nulle',       titre: 'Gîte nulle',       texte: 'Amarrer à moins d’un degré de gîte.' },
  { id: 'au-fil-de-l-eau', titre: 'Au fil de l’eau',  texte: 'Tenir plus de dix secondes au-delà de 6° sans coucher.' },
  { id: 'vifs-assamines',   titre: 'Vifs assainis',   texte: 'Traverser avec tous les liquides au fond.' },
  { id: 'coque-basse',      titre: 'Coque basse',      texte: 'Traverser sans jamais rien poser au pont.' },
  { id: 'transbordement',   titre: 'Transbordement',   texte: 'Déplacer un colis une fois la première houle passée.' },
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
  deplacements: 0, premiere: false, signeChange: 0, signeVu: 0,
  bouees: [],
};

/** Les trois grandeurs, en un seul endroit. */
function mesurer() {
  let t = COQUE.t, moment = 0, cgSomme = COQUE.t * COQUE.cg, vifsHaut = 0;
  for (const c of etat.cailles) {
    if (!c.holdId) continue;
    const h = parId(c.holdId);
    t += c.t;
    moment += c.t * h.side * BRAS[h.tier];
    cgSomme += c.t * HAUT[h.tier];
    if (c.type === 'vifs' && h.tier !== 'fond') { moment += c.t * h.side * SURFACE; vifsHaut += c.t; }
  }
  const cg = cgSomme / t;
  return {
    tonnage: t - COQUE.t, total: t, moment, cg, vifsHaut,
    fermete: Math.max(0.30, Math.min(1.05, 1.05 - 1.05 * (cg - 0.25))),
    giteStatique: PHYS.gain * moment / t,
  };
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
  blocGite: $('.liseuse .gite'), tonnage: $('#mesureTonnage'), fermete: $('#mesureFermete'),
  colis: $('#mesureColis'), vifsNote: $('#vifsNote'),
  journal: $('#journal'), marquePassage: $('#marquePassage'), pavillon: $('#pavillon'),
  phaseChargement: $('#phaseChargement'), phaseTraversee: $('#phaseTraversee'), phaseAccostage: $('#phaseAccostage'),
  caleColis: $('#caleColis'), caleLibre: $('#caleLibre'), caleLibreNom: $('#caleLibreNom'), caleLibreAide: $('#caleLibreAide'),
  boutonAppareiller: $('#boutonAppareiller'), boutonToutVider: $('#boutonToutVider'),
  houleBoite: $('.houle'), houleBarre: $('#houleBarre'), houleFleche: $('#houleFleche'), houleNom: $('#houleNom'),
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

/** Un déplacement en mer compte, et peut rapporter — sauf avant la première houle. */
function marquerDeplacement() {
  if (etat.phase === 'chargement') return;
  etat.deplacements++;
  if (etat.premiere) debloquer('transbordement');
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
  c.holdId = h.id;
  etat.tenant = null;
  if (etat.phase !== 'chargement' && !etaitAQuai) marquerDeplacement();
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
  c.holdId = null;
  if (!silencieux) {
    if (etat.phase !== 'chargement') marquerDeplacement();
    journal('« ' + c.nom + ' » reprend le quai.', true);
  }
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
/** Raccourci de mer : le dessus d'une cale passe à sa jumelle d'en face. */
function transborder(h) {
  const c = etat.cailles.find((x) => x.holdId === h.id && x.id !== etat.tenant);
  if (!c) { journal('Rien à transborder de ce côté.', true); return; }
  const oppose = HOLDS.find((x) => x.bande !== h.bande && x.tier === h.tier);
  const motif = refus(c, oppose, occupation(oppose, c.id));
  if (motif) {
    el.caleLibre.classList.add('refus');
    el.caleLibreAide.textContent = motif;
    refuser();
    journal(motif, true);
    return;
  }
  c.holdId = oppose.id;
  marquerDeplacement();
  poserColis();
  journal('« ' + c.nom + ' » transbordée vers ' + oppose.bande + '.', true);
  rendre();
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
      class: 'cale-etiquette' + (aBord.length >= places ? ' plein' : ''),
      x: h.x, y: y - CASE.h / 2 - 6, 'font-size': 8,
    }, aBord.length + '/' + places));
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
  el.blocGite.classList.toggle('alerte', g >= BANDES.hSur && g < BANDES.hAlerte);
  el.blocGite.classList.toggle('peril', g >= BANDES.hAlerte);
  el.tonnage.textContent = m.tonnage + ' t';
  el.fermete.textContent = m.fermete > 0.85 ? 'ferme' : m.fermete > 0.62 ? 'moyenne' : 'tendre';
  el.colis.textContent = etat.cailles.filter((c) => c.holdId).length + ' / ' + etat.cailles.length;
  el.vifsNote.hidden = m.vifsHaut === 0;
  if (m.vifsHaut) el.vifsNote.textContent = '⚠ ' + m.vifsHaut + ' t de vifs hors du fond — la surface libre travaille la coque.';
}

function rendre() {
  rendreCales();
  rendreQuai();
  rendreMesures();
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
    const de = suivant.side === 0 ? 'de face' : (suivant.side < 0 ? 'de bâbord' : 'de tribord');
    const lisible = (suivant.kind === 'rafale' ? 'rafale ' : suivant.kind === 'face' ? 'clapot ' : 'houle ') + de;
    if (el.houleNom.textContent !== lisible) {
      el.houleFleche.textContent = suivant.side === 0 ? '▼' : (suivant.side < 0 ? '◀' : '▶');
      el.houleNom.textContent = lisible;
      el.sousTitreTraversee.textContent = suivant.side === 0
        ? 'Un clapot de face ne l’incline pas, mais il la secoue.'
        : 'La houle vient ' + de + ' — chargez ' + (suivant.side < 0 ? 'bâbord' : 'tribord') + ' avant qu’elle ne tombe.';
    }
    el.houleBoite.classList.toggle('imminent', reste < 2.2);
    el.notePhase.classList.toggle('alerte', reste < 2.2);
    el.notePhase.textContent = reste < 2.2
      ? 'Elle arrive. Transborde.'
      : (suivant.side === 0
        ? 'Un clapot de face n’incline rien : occupez-vous à tout remettre d’équerre.'
        : 'Chargez du côté d’où vient la vague — c’est ce qui la rattrape.');
  } else {
    el.houleBarre.style.width = '100%';
    el.houleFleche.textContent = '—';
    el.houleNom.textContent = 'chenal abrité';
    el.notePhase.textContent = 'Plus de houle jusqu’à la passe.';
    el.notePhase.classList.remove('alerte');
  }
  el.avanceeBarre.style.width = Math.min(100, etat.t / etat.duree * 100).toFixed(1) + '%';
  el.avanceeTexte.textContent = Math.round(etat.t) + ' s / ' + etat.duree + ' s';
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
  /* Une coque tendre encaisse davantage : le même clapot la jette plus loin. */
  const m = mesurer();
  etat.vitesse += -h.side * h.force / (0.55 + m.fermete);
  journal(h.kind === 'rafale'
    ? 'Rafale de ' + (h.side < 0 ? 'bâbord' : 'tribord') + ' — celle-là, il fallait l’avoir vue venir.'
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
  etat.deplacements = 0; etat.premiere = false; etat.signeChange = 0; etat.signeVu = 0;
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
  journal('On appareille avec ' + m.tonnage + ' t — gîte ' + formater(m.giteStatique)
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
  if (etat.deplacements === 0) debloquer('sans-retouche');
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
    + (etat.deplacements === 0 ? 'Aucun colis déplacé en mer.' : etat.deplacements + ' transbordement' + (etat.deplacements > 1 ? 's' : '') + ' en mer.');
  el.signatureRapport.textContent = pseudo()
    ? pseudo() + (accorde.progression ? ' · score enregistré' : ' · score sur cet appareil')
    : (accorde.classement ? 'Connecté pour figurer au registre' : 'Score sur cet appareil');
  el.boutonSuivant.hidden = !(memoire.passages[p.id] && PASSAGES[etat.index + 1]);
  el.voileRapport.hidden = false;

  if (accorde.classement && atlas && typeof atlas.soumettreScore === 'function') {
    atlas.soumettreScore(score, p.nom + ' · ' + note).catch(() => {});
  }
}

function echouer() {
  if (etat.phase === 'rapport') return;
  etat.phase = 'rapport';
  sounder();
  const cote = etat.gite > 0 ? 'tribord' : 'bâbord';
  el.rapportKicker.textContent = 'couchée sur ' + cote;
  el.rapportTitre.textContent = 'Elle a couché';
  el.rapportNote.textContent = 'NAUFRAGE';
  el.rapportNote.className = 'note-finale mal';
  el.rapportLigne.textContent =
    'Plus grande gîte : ' + formater(etat.maxGite) + '\n'
    + 'Elle a passé ' + BANDES.hMax + '° sans se relever : le moment était trop grand, ou la charge trop haute.\n'
    + (etat.deplacements ? etat.deplacements + ' transbordement' + (etat.deplacements > 1 ? 's' : '') + ' en mer.'
                         : 'Rien n’a bougé en mer — et il aurait fallu quelque chose.');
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

/* Le clic n'a pas à deviner s'il a touché une caisse ou une cale : avec une
   caisse en main, tout le rectangle est une cible de pose ; sans, on prend le
   dessus. Sinon, poser dans une cale déjà remplie obligerait à viser le bord. */
function surCale(e) {
  if (e.type === 'contextmenu') e.preventDefault();
  const zone = e.target.closest('[data-hold]');
  const bloc = e.target.closest('[data-caille]');
  const enMain = etat.cailles.find((c) => c.id === etat.tenant);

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

/* Les chiffres ne font QUE choisir la cale — y compris en mer. Transborder était
   jusqu'ici leur effet de bord, ce qui rendait la cale sélectionnée et la cale
   touchée indiscernables : deux pressions de suite faisaient deux choses. */
function touches(e) {
  if (e.key === 'm' || e.key === 'M') { basculerSon(); return; }
  if (e.key === 'Escape') { deposer(); return; }
  if (!el.voileAccueil.hidden) return;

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
    else if (etat.phase === 'traversee' || etat.phase === 'accostage') transborder(h);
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