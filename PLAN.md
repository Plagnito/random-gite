# Plan — Gîte

## Intention

Un jeu d'équilibrage, pas un jeu de réflexes. On est l'officier de chargement d'un
petit cargo au crépuscule : les caisses sortent du quai, la mer passe, et le seul
levier du joueur est **où** il pose la masse — puis, une fois en mer, **de quel
côté il passe le lest**.

## Le pivot du jeu

La coque porte six cales : deux bands (bâbord / tribord) × trois couches (fond /
combiné / pont), chacune avec un nombre de places. Toute la pièce découle de trois
grandeurs :

- **le moment** — Σ masse × côté × bras de la couche. C'est la gîte. Deux caisses
  égales de chaque côté s'annulent exactement.
- **la fermeture** — plus le centre de gravité est haut, moins la coque est stable :
  un pont chargé la fait tanguer.
- **les vifs** — un conteneur de liquide mal arrimé hors du fond ajoute une
  *surface libre*, et il ne s'arrête pas à l'appareillage.

Les deux barres du bilan affichent le moment de chaque bord, en tonnes-mètres :
c'est le seul endroit où le joueur puisse raisonner au lieu de tâtonner.

## La mer, et ce qu'elle peut vraiment faire

> ⚠ **Ce que deux simulations ont refusé, et qu'il vaut la peine d'écrire.**
> La version initiale apprenait au joueur à « charger du côté d'où vient la vague »
> pour la contrer. C'est **faux**, et la physique le dit sans ambiguïté : sur un
> oscillateur forcé, l'extrême atteint vaut |équilibre| + amplitude. Décaler
> l'équilibre du côté opposé n'annule rien — ça **ajoute**. Les deux versions
> simulées donnaient la coque plus instable que de ne rien faire du tout.

Une vague ne peut donc pas être contrée, seulement encaissée. Ce qu'elle peut faire,
en revanche, c'est **emporter du liquide mal arrimé** : le liquide migrate du côté
bas et y reste. L'équilibre se dégrade donc vague après vague — une erreur qui
s'accumule, et la seule qu'on puisse corriger ensuite.

## Boucle

1. **Chargement** (temps arrêté) — tout le manifeste doit trouver sa cale, avec ses
   refus : le « bas » ne monte pas au pont, le « pont » ne descend pas au fond, les
   cales sont limitées en places, et les vifs veulent le fond.
2. **Traversée** (temps réel) — les houles tombent, annoncées par un compte à
   rebours et par une piste qui montre toute la séquence. La cargaison est figée.
   Le seul geste est de transférer 6 t d'eau d'un ballast à l'autre — un budget
   en réserves, de plus en plus serré.
3. **Accostage** — plus de houle, quinze secondes pour ramener la gîte sous 5°.
4. **Rapport** — note, score, et envoi au registre si le visiteur est connecté.

## Ce qu'il faut regarder, en mer

L'aiguille pleine est la gîte *instantanée*. L'aiguille en pointillés est le
**point de repos** : là où la coque se couche une fois le ballant amorti, donc la
vérité sur son équilibre, dérive comprise. C'est ce nombre qu'il faut ramener sous
5° en pompant du bon côté.

## Le refus

Échouer n'est pas rare : on coule à 18° de gîte, et une répartition à 14° de façon
permanente n'est pas encore perdue — c'est un jeu qui « marche » mal. Le naufrage
désigne la caisse la plus lourde de moment, pour que la faute soit nommée.

## Ce que le jeu ne prétend pas

Une coque bien chargée n'a besoin d'aucun pompage : les réserves servent à
rattraper une faute, pas à compenser une bonne répartition. Les deux versions
précédentes du plan promettaient le contraire ; les chiffres ici viennent de la
simulation, pas de l'intention.
