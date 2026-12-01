---
{
  "title": "L’IA a-t-elle cassé la cryptographie sur réseaux euclidiens ? Ce que changent les travaux d’Anthropic",
  "description": "Un algorithme quantique améliore la croissance théorique du coût pour certains problèmes de réseaux euclidiens. Qu’en est-il de ML-KEM et de ML-DSA ?",
  "language": "fr",
  "translationKey": "2026-12-01-anthropic-lattice-cryptography",
  "routeSlug": "2026-12-01-anthropic-lattice-cryptography",
  "kind": "post",
  "publishedAt": "2026-12-01T19:06:21+09:00",
  "categories": [
    "security"
  ],
  "tags": [
    "cryptography",
    "post-quantum",
    "anthropic"
  ],
  "reviewedAt": "2026-12-01",
  "reviewStatus": "source-audited",
  "reviewScope": "Commit de publication, article, évaluation du CIRG, normes du NIST et analyse de Cloudflare recoupés. Exemple Python en deux dimensions exécuté.",
  "reviewSources": [
    "https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e",
    "https://github.com/anthropics/formal-math/tree/main/lattices",
    "https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf",
    "https://cirg.org/statements/1/",
    "https://csrc.nist.gov/pubs/fips/203/final",
    "https://csrc.nist.gov/pubs/fips/204/final",
    "https://blog.cloudflare.com/pq-is-still-safe/"
  ]
}
---

Anthropic a montré que, pour certains problèmes de réseaux euclidiens, la quantité de calcul quantique augmente moins vite avec la taille des entrées qu’on ne le savait jusqu’ici. Selon la première évaluation du Cryptography Incident Review Group (CIRG), appliquer l’algorithme aux paramètres actuels de ML-KEM et de ML-DSA demanderait encore bien plus de calcul que les meilleures attaques déjà connues. [Première évaluation du CIRG](https://cirg.org/statements/1/)

Le 30 novembre 2026 à 20 h 54 UTC (le 1ᵉʳ décembre à 5 h 54 en Corée), Anthropic a publié quatre articles et une formalisation en Lean 4. Selon l’entreprise, un modèle de recherche interne Claude non publié a découvert les résultats et des modèles d’IA ont rédigé la formalisation. Le premier article présente des algorithmes quantiques en temps quasi polynomial pour certains problèmes difficiles sur les réseaux euclidiens et, sous certaines conditions, pour Ring-LWE et Module-LWE. [Commit de publication](https://github.com/anthropics/formal-math/commit/44431b0b294e191241f480adc840c811fda1f44e) · [Documents de recherche](https://github.com/anthropics/formal-math/tree/main/lattices) · [Premier article](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf)

## Réseaux euclidiens et petites erreurs

Un réseau euclidien est l’ensemble des points obtenus en multipliant des flèches linéairement indépendantes (les vecteurs de base) par des entiers, puis en les additionnant. Plusieurs bases peuvent engendrer le même réseau. À gauche, on va deux fois à droite puis une fois vers le haut. À droite, on suit une diagonale vers le haut et la droite, puis on va une fois à droite. Les deux trajets arrivent en (2, 1).

![Deux vues du même réseau. À gauche, deux pas à droite puis un pas vers le haut. À droite, un pas en diagonale vers le haut et la droite puis un pas à droite. Les deux trajets se terminent au même point rouge.](/assets/img/architecture/lattice-two-bases.svg)

Avec Python 3, on peut calculer les coordonnées de la figure à partir des deux bases et de leurs coefficients entiers respectifs.

```python
def lattice_point(u, v, a, b):
    return (a * u[0] + b * v[0], a * u[1] + b * v[1])


print(lattice_point((1, 0), (0, 1), 2, 1))
print(lattice_point((1, 1), (1, 0), 1, 1))
```

Sous Python 3.13, les deux lignes affichent `(2, 1)`. Dans un plan, on peut placer un point cible et repérer à l’œil le point du réseau le plus proche. Dans le problème général du vecteur le plus proche en grande dimension, il faut tenir compte des distances à la cible dans de nombreuses directions. La figure montre comment engendrer un point du réseau.

Dans le problème d’apprentissage avec erreurs (LWE), on observe les résultats d’équations qui contiennent une valeur secrète, avec une petite erreur ajoutée à chaque résultat. L’hypothèse est qu’il est difficile de retrouver le secret à partir de ces observations. Module-LWE fait intervenir la structure algébrique des polynômes et des modules. Elle rend le calcul et la représentation plus efficaces et offre des régularités à étudier en cryptanalyse.

## Le rôle des deux normes du NIST

| Norme | Rôle |
| --- | --- |
| ML-KEM · [FIPS 203](https://csrc.nist.gov/pubs/fips/203/final) | Permet à deux parties d’établir un secret partagé. Un chiffrement symétrique utilise ce secret pour chiffrer les données. |
| ML-DSA · [FIPS 204](https://csrc.nist.gov/pubs/fips/204/final) | Produit et vérifie des signatures numériques. La clé publique permet de vérifier que la signature correspond à la clé de signature et que le message est intact. Un système de confiance distinct, par exemple des certificats, relie la clé publique à une personne ou à une organisation. |

## Ce que change le premier article

L’un des principaux outils du premier article est l’échantillonnage suivant une gaussienne discrète sur le réseau dual, associé au réseau initial. Avec une pondération en forme de cloche, plus un point est éloigné du centre, moins il a de chances d’être choisi. Claude a servi à découvrir les résultats mathématiques. L’article analyse les algorithmes quantiques dans un modèle de calcul. Les documents Lean publics aident à vérifier les énoncés et les preuves. Nous avons recoupé les sources publiques sans relancer les vérifications Lean ni tester la récupération de clés des normes sur du matériel quantique. [Premier article](https://github.com/anthropics/formal-math/blob/main/lattices/papers/01-quasi-polynomial-quantum-algorithms.pdf) · [Documents Lean 4](https://github.com/anthropics/formal-math/tree/main/lattices)

La complexité temporelle décrit la vitesse à laquelle la quantité de calcul augmente avec la taille de l’entrée. L’amélioration décrite dans la note du CIRG concerne le cas où le rang <var>k</var> du module (le nombre de composantes) reste fixe et où le degré <var>n</var> des composantes polynomiales augmente sur des anneaux cyclotomiques de degré égal à une puissance de deux. En laissant de côté les facteurs polynomiaux en la longueur de l’entrée, la borne de temps est <var>n</var><sup>O(log <var>n</var>)</sup>. Les niveaux de sécurité supérieurs de ML-KEM et de ML-DSA maintiennent <var>n</var> = 256 et augmentent le rang du module. La quantité de calcul requise pour les paramètres déployés doit être évaluée à part. L’article traite de problèmes précis et ne permet pas de conclure sur tous les réseaux euclidiens, RSA ou AES. [Évaluation et notes du CIRG](https://cirg.org/statements/1/)

## Ce qu’il faut suivre en production

Le CIRG recommande de poursuivre la transition vers la cryptographie post-quantique et de concevoir des systèmes où chaque algorithme peut être remplacé au besoin. Répertorier les algorithmes et les paramètres employés par les bibliothèques TLS, les certificats et les systèmes de gestion des clés aide à cerner les effets d’un remplacement. Le 1ᵉʳ décembre, Cloudflare a également publié son évaluation, selon laquelle les résultats n’affectent pas la sécurité des systèmes déployés. La question pour les prochaines recherches est de savoir si elles réduiront le coût d’une attaque avec les paramètres effectivement déployés. [Recommandations du CIRG](https://cirg.org/statements/1/) · [Analyse de Cloudflare](https://blog.cloudflare.com/pq-is-still-safe/)

Sources publiques examinées au 1ᵉʳ décembre 2026.
