---
{
  "title": "Zword sur GitHub — Sur quoi repose l’explication d’un binaire par une IA ?",
  "description": "Comment confronter le pseudo-code de style C et les réponses MCP de Zword aux octets d’origine, et ce que couvrent l’analyse et les mesures comparatives.",
  "language": "fr",
  "translationKey": "2026-12-09-zword-binary-analysis-evidence",
  "routeSlug": "2026-12-09-zword-binary-analysis-evidence",
  "kind": "post",
  "publishedAt": "2026-12-09T14:39:07+09:00",
  "categories": [
    "rust"
  ],
  "tags": [
    "rust",
    "zword",
    "binary-analysis",
    "mcp",
    "ai"
  ],
  "reviewedAt": "2026-12-09",
  "reviewStatus": "source-audited",
  "reviewScope": "La documentation officielle, le code source et les tests du serveur MCP, ainsi que la méthode comparative, ont été examinés au commit 13399e6 de sai2fast/zword. L’outil n’a pas été installé, aucune analyse binaire n’a été lancée et les performances n’ont pas été remesurées.",
  "reviewSources": [
    "https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md",
    "https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md"
  ]
}
---

À partir du seul exécutable, une IA pourrait affirmer « Cette fonction compare deux valeurs ». Pour vérifier cette réponse, il faut savoir quelle instruction effectue la comparaison et si le nom de la fonction figurait dans le fichier ou a été déduit par l’outil. **Zword** est un moteur libre d’analyse binaire écrit en Rust pour répondre à ce genre de questions. Il propose une interface en ligne de commande et un serveur MCP destiné aux agents d’IA. Ses résultats peuvent être confrontés aux octets d’origine et à leurs positions dans le fichier. [Dépôt officiel de Zword](https://github.com/sai2fast/zword/tree/13399e63690f8a15fdede1657a841b2aa420dcf6)

## De l’exécutable au pseudo-code de style C

Zword lit des formats exécutables tels qu’ELF, PE et Mach-O et établit la correspondance entre les octets du fichier et les adresses mémoire. Il repère ensuite fonctions et branchements et convertit les instructions propres à chaque processeur en une représentation intermédiaire commune. Le décompilateur s’en sert pour reconstituer les variables, les types et le flot de contrôle et pour produire du pseudo-code de style C. Dans la documentation du projet, l’analyse du binaire entier porte sur **les fonctions découvertes avec le profil d’analyse choisi**. Les zones exécutables inexplorées et les limites de fonctions incertaines doivent être signalées séparément. [Architecture de Zword](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/architecture.md)

Prenons la version de diffusion d’un petit utilitaire compilé par votre équipe. Un `if` dans le pseudo-code aide à lire rapidement la structure du branchement. Pour localiser celui-ci dans le fichier, on se reporte à l’instruction et aux octets d’origine. La compilation peut faire disparaître des noms de variables et des types. La lisibilité du pseudo-code ne suffit donc pas à établir que ces noms et types figuraient dans le code source. La spécification de Zword indique comment des marqueurs tels que `unknown` ou `partial` signalent des valeurs ou des comportements que l’outil n’a pu reconstituer. [Spécification du pseudo-code](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/pseudocode-semantics.md)

## Distinguer observation et inférence dans les réponses MCP

Le code du serveur MCP associe `named_by` aux noms lus dans les symboles ou les tables d’exportation du fichier et `name_inferred_from` aux noms inférés par l’outil. Des tests vérifient que les réponses compactes conservent les octets d’origine servant de preuve. Selon l’outil, une réponse tronquée peut indiquer où reprendre avec `next_offset` ou `next_call`. Lors de la revue d’une explication produite par une IA, on peut ainsi distinguer **ce qui est inscrit dans le fichier, ce que le moteur a reconstitué et ce que l’IA a interprété**. En particulier, l’absence d’un élément dans une réponse `partial` ne suffit pas à conclure qu’il manque dans le fichier. [Implémentation du serveur MCP](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/src/bin/zword-mcp.rs)

Le schéma et le pseudo-code résument le raisonnement d’une revue en lecture seule portant sur un fichier produit par votre équipe. Les éléments de preuve de la réponse sont confrontés aux octets correspondants du fichier d’origine. Les chaînes illustrent le verdict de la revue et sont distinctes de la sortie réelle du serveur MCP.

![Si les octets d’origine étayent l’affirmation, la conclusion se limite aux octets vérifiés. À défaut, le verdict reste en suspens pour une réponse partial. Dans les autres cas, l’affirmation reste non vérifiée.](/assets/img/architecture/zword-evidence-review-fr.svg)

```
review(original_file, reply, claim):
    if original_bytes_support(original_file, reply.evidence, claim):
        return "supported for the checked bytes"
    if reply.status == "partial":
        return "unresolved in a partial response"
    return "unverified"
```

## Ce que couvre la comparaison

Le dépôt documente une comparaison de pseudo-code avec une référence figée de Ghidra 12.2, sur **105 fonctions sélectionnées dans cinq binaires**. L’une d’entre elles n’a pas été notée à la suite d’un dépassement du délai dans Ghidra. L’évaluation compte des indicateurs de lisibilité comme le nombre de lignes, la profondeur d’imbrication et les conversions de type. La vérification du comportement est traitée séparément. Les entrées et les sorties de référence figées sont préparées hors du dépôt. Le volet consacré au parcours de l’agent rejoue des appels d’outils enregistrés sans faire tourner de modèle. Les chiffres décrivent les résultats de cet échantillon et le périmètre des vérifications. Mesurer l’exactitude des réponses d’un agent en situation réelle ou les performances sur d’autres binaires demanderait d’autres essais. [Résultats de la comparaison](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/docs/benchmark-results.md) · [Méthode et conditions sur les entrées](https://github.com/sai2fast/zword/blob/13399e63690f8a15fdede1657a841b2aa420dcf6/benchmarks/scorecard/README.md)

L’intérêt de la structure des réponses de Zword tient à ce qu’elle montre **jusqu’où l’on peut vérifier l’explication d’une IA**. Même pour un petit utilitaire compilé par votre équipe, remonter d’une affirmation aux octets d’origine et repérer les points encore ouverts permet d’étayer son jugement.

*Périmètre de la revue · La documentation officielle, le code source et les tests du serveur MCP, ainsi que la méthode comparative, ont été examinés au commit `13399e6` de `sai2fast/zword`. L’outil n’a pas été installé, aucune analyse binaire n’a été lancée et les performances n’ont pas été remesurées.*
