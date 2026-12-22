<!-- impeccable:product-schema 1 -->
# Petit développement

## Platform
web

## Users
Cyclistes au long cours, seuls ou à deux, qui ont déjà une trace GPX (Komoot, RideWithGPS,
une véloroute officielle) et la préparent à la maison sur ordinateur, puis la suivent sur un
téléphone, dehors, souvent avec peu de réseau. En second lieu, leurs proches, qui lisent un
carnet partagé.

## Product Purpose
Transformer une trace GPX en journées de vélo : la découper, choisir où dormir, emporter un GPX
par jour, puis raconter et compter ce qui a été roulé.

## Positioning
Un outil libre, sans compte ni serveur, qui accepte deux manières de voyager : tout prévoir, ou
avancer au jour le jour sans plan.

## Operating Context
Voyages plats comme montagneux : un GPX sans altitude est un cas normal. Un voyage de dix jours
au plus se prévoit en entier ; au-delà, les journées s'ajoutent après coup. L'usage sur la route
est bref, en plein soleil, d'une main.

## Capabilities and Constraints
Import GPX, découpage réglable, nuits déplaçables, campings, eau, météo, export GPX par jour,
carnet avec photos et vidéos, dépenses partagées, fonctionnement hors ligne. Fichiers statiques,
sans build ni framework. Les voyages vivent dans le navigateur ; Firebase est facultatif et ne
sert qu'au carnet partagé. Les services tiers ne sont contactés qu'à la demande, hors fond de carte.

## Brand Commitments
Nom : Petit développement (le petit braquet, celui des montées) ; « petit développement » en minuscules dans le logo,
`petit-developpement` dans les adresses, « Petit dév. » sous l'icône. Langue : français, tutoiement.

## Evidence on Hand
Écrit pendant un voyage réel d'environ 3 000 km mené sans étapes prévues.
Aucun chiffre d'usage ni témoignage : ne pas en inventer.

## Product Principles
1. La trace d'abord : tout se lit et se règle dessus.
2. Le plat vaut la montagne : aucune fonction n'exige l'altitude.
3. Prévoir est un choix, jamais une condition.
4. Dire où sont les données, surtout quand elles ne sont nulle part ailleurs.

## Accessibility & Inclusion
WCAG 2 A/AA vérifié par axe sur chaque vue. Cibles d'environ 44 px, zoom autorisé, nuits
déplaçables au clavier et par boutons, animations retirées si le système le demande. La couleur
d'une journée est toujours doublée de son numéro.
