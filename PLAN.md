# Plan — Gîte

## Intention

Un jeu d'équilibrage, pas un jeu de réflexes. On est l'officier de chargement d'un
petit cargo au crépuscule : les colis sortent du quai, la houle arrive à heure
fixe, et le seul levier du joueur est **où** il pose la masse.

## Le pivot du jeu

La coque porte six cales : deux bands (bâbord / tribord) × trois couches (fond /
combiné / pont). Toute la pièce découle de trois conséquences physiques :

- **le moment** — un colis à tribord fait gîter à tribord ; deux colis égaux de
  chaque côté ne font rien ;
- **la fermeture** — plus le centre de gravité est haut, moins la coque est
  stable : un pont trop chargé se met à tanguer toute seule ;
- **les vifs** — un conteneur de liquide mal arrimé (hors du fond) ajoute une
  *surface libre* : le moment réel n'est plus celui qu'on a calculé.

Le joueur n'a donc pas une liste de coups mais un **placement**, et une houle qui
annonce son côté : la bonne réponse est de charger **du côté d'où vient la
vague**, avant qu'elle ne tombe.

## Boucle

1. **Chargement** (temps arrêté) — tout le manifeste doit trouver sa cale, avec
   ses contraintes : le « bas » ne descend pas au pont, le « haut » ne descend
   pas au fond, les vifs veulent le fond.
2. **Traversée** (temps réel, ~1 min) — les houles tombent à intervalles
   annoncés. On peut transborder un colis à tout moment pour contrer.
3. **Accostage** — plus de houle, dix secondes pour ramener la gîte sous 5° et
   amarrer proprement.
4. **Rapport** — note, score, et envoi au registre si le visiteur est connecté.

## Interface

- Une coupe de coque vue de l'avant, qui **tourne vraiment** ; fil à plomb et
  horizon fixe pour lire la gîte sans chiffre.
- Jauge de houle toujours visible, avec le côté d'où elle vient.
- Les mots (« fond », « bâbord ») portent l'information autant que la couleur :
  la bande de gîte se lit au chiffre *et* à la teinte.

## Le refus

Échouer n'est pas Rare : on coule si la gîte dépasse 18°, et une mauvaise
répartition tient la coque à 14° de façon permanente — un jeu qui « marche »
mal, mais qui n'est pas encore perdu. L'accostage raté est l'autre issue : on
peut traverser proprement et rater la manœuvre finale.