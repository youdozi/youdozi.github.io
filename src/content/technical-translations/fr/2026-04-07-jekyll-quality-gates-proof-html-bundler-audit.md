---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "fr",
  "translationKey": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "routeSlug": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "kind": "post",
  "title": "Contrôles qualité Astro : ce que prouvent les PR verts et les déploiements",
  "description": "Séparer validation et déploiement Pages, puis contrôler le commit, les vérifications, l’artefact et les URL publiées.",
  "categories": [
    "blog",
    "automation"
  ],
  "tags": [
    "astro",
    "github-actions",
    "github-pages",
    "quality-gates",
    "testing"
  ],
  "sourcePath": "src/content/posts/en/2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.md",
  "sourceSha256": "89fe7ec5cdd3938796400b66e5bf593e4cc4b11e6792726be8e40044ef6ddf73",
  "draftSha256": "7443394aeeb77e71a1f241f0a4e115d5eb7e802d0611072910428db018c2c229",
  "manifestPath": ".pipeline/technical-translations/batch-125/manifest.json",
  "manifestSha256": "79ad5495944b82524e35461815d365ac8c995c5bb7e4ec6cf5e41eea45693a40",
  "publishedAt": "2026-10-31T15:35:43.034Z",
  "updatedAt": "2026-10-31T15:35:43.034Z",
  "approval": {
    "kind": "human",
    "reviewedBy": "youdozi",
    "pullRequest": 125,
    "approvedAt": "2026-10-31T15:35:43.034Z",
    "basis": "User explicitly requested applying all missing technical-post languages, review, verification and deployment on 2026-11-01, with standing PR merge authorization. Human approval denotes publication authorization; linguistic review is performed by AI, not human/native review. The editorial revision and updated hashes are submitted for review in the Pages build reuse PR."
  }
}
---
Une construction PR réussie établit que ses contrôles configurés ont réussi. Sur ce site, ce résultat ne publie pas le candidat : le déploiement en production exige en plus la ref `main`, un événement autorisé et une dépendance de construction réussie. Lorsqu’un push sur `main` remplit les conditions, le site peut réutiliser les fichiers statiques vérifiés par une exécution réussie du PR.

**Ancien exercice avec Jekyll.** La configuration Jekyll utilisait `proof-html` et `bundler-audit`. Le parcours Astro actuel utilise `site-checks.yml` pour la validation et `site-quality-gates.yml` pour le déploiement Pages. Les contrôles Ruby concernent toujours l’ancienne chaîne d’outils ; ils n’auditent pas les dépendances npm utilisées pour construire ce site.

## Séparer validation et déploiement

![Vérifier le candidat, appliquer la condition main/événement et déployer l’artefact vérifié](/assets/diagrams/technical/fr-2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.svg)

Le [workflow du site](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml) transmet `${{ github.sha }}` au vérificateur partagé. Le [workflow réutilisable](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml) extrait cette ref d’entrée, possède un job de construction et des permissions contents en lecture seule, et garde son option d’artefact Pages à false sauf activation par un appelant. La [documentation `workflow_call`](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) de GitHub décrit cette interface.

Les contrôles configurés couvrent des échecs différents :

| Contrôle | Ce qu’il peut établir |
| --- | --- |
| Tests Python et Node | Contrats testés de collecte, langue, publication et rendu |
| Exemples extraits des articles | Cas d’exécution sélectionnés des exemples sur leurs chaînes d’outils consignées |
| `npm run check` | Règles de contenu et contrôles de types/schéma Astro |
| `npm run build` | Sortie statique, liens internes, images, ancres et couverture de migration |

Un contrôle de lien interne n’établit pas la disponibilité des URL externes. Un exemple réussi n’établit pas tous les comportements de production, et un article bien formé peut toujours contenir une affirmation sans preuve. Le workflow actif n’exécute pas non plus d’audit général des vulnérabilités npm.

## Quand GitHub Pages réutilise un build de PR

Après un nouveau build dont les vérifications ont réussi, le workflow conserve `dist` dans deux artefacts Actions. `site-build-output` contient les fichiers générés, y compris les fichiers cachés. `site-build-evidence` enregistre le dépôt, l’identifiant d’exécution et le numéro de tentative, le commit extrait, l’identifiant de l’arbre Git et l’empreinte du site. Le schéma ci-dessus et l’exemple JavaScript ci-dessous décrivent les conditions de déploiement. Le [workflow réutilisable](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml) et le [script de gestion des artefacts](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py) décident de la réutilisation.

**Rechercher un candidat.** Après le checkout, le workflow recherche un candidat uniquement pour un push sur `main` qui demande un artefact Pages. Il examine les PR associées au commit extrait et exige une PR fusionnée dans `main`, dont les deux branches appartiennent au même dépôt et dont le `merge_commit_sha` correspond au SHA extrait. Il consulte jusqu’à 20 exécutions réussies de `pull_request` dans `site-quality-gates.yml` dont le `head_sha` correspond au `head.sha` actuel de la PR. Il retient la première avec exactement un artefact non expiré de chaque nom et une preuve qui passe la vérification suivante.

**Vérifier la preuve avant de télécharger le site.** Le script vérifie la taille de l’archive et compare son SHA-256 à l’empreinte publiée par GitHub. Il lit l’unique fichier JSON de l’archive, également soumis à une limite de taille. Il vérifie le schéma, le dépôt, l’identifiant d’exécution et la tentative, le chemin du workflow, l’événement et la réussite. L’exécution et son dépôt de tête doivent appartenir à ce même dépôt. Il compare ensuite l’identifiant d’arbre enregistré à `HEAD^{tree}`. Cet identifiant désigne l’instantané suivi par Git, avec les chemins, le contenu et le mode des fichiers. Le SHA de la branche de la PR permet de retrouver les exécutions. Le test de la PR peut utiliser le commit de fusion provisoire de GitHub, dont le SHA peut différer du commit final même si leurs arbres coïncident. Le SHA extrait est enregistré pour référence et l’identifiant d’arbre sert à la comparaison. À ce stade, le script vérifie le format de l’empreinte du site.

**Vérifier le site téléchargé ou relancer le build.** Si la recherche ne trouve aucune preuve recevable, ou si la recherche ou le contrôle de la preuve rencontre une erreur gérée, le workflow lance le build et ses vérifications. Une exécution manuelle sur `main` suit directement ce parcours. Une fois l’exécution sélectionnée, le workflow télécharge `site-build-output`, contrôle de nouveau l’arbre et recalcule l’empreinte du site à partir des chemins triés et de leurs SHA-256, fichiers cachés compris. Le script compare l’empreinte recalculée à celle de la preuve. Il rejette les liens symboliques, les fichiers de métadonnées du dépôt, les sites vides et ceux sans `index.html`. Si le téléchargement ou la vérification échoue à ce stade, le job échoue et le déploiement est bloqué. Si le parcours choisi réussit, le workflow empaquette le `dist` obtenu pour Pages. Les [tests du script](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py) couvrent l’admissibilité des candidats, les incohérences de la preuve et les changements d’empreinte des fichiers.

**Observation sur la PR #255.** L’[exécution de la PR](https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259) a construit le site à partir du commit de fusion provisoire de GitHub et enregistré la preuve. Son job de déploiement a été ignoré. L’[exécution du push sur main](https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879) a choisi cette exécution de la PR, puis téléchargé et vérifié son site. Elle a terminé le déploiement sur Pages sans nouveau build. Les commandes en lecture seule ci-dessous nécessitent une GitHub CLI authentifiée. La première colonne a montré deux SHA de commit distincts et la deuxième un identifiant d’arbre identique, `669e716061122e3a8c2ea50cad00816be60a2216`. Ces commandes comparent les métadonnées Git des deux exécutions. Les journaux Actions consignent la vérification de l’artefact et le déploiement.

```sh
repo=youdozi/youdozi.github.io
for commit in \
  bdd1aa2324d32ef52e0774d0af3ba2c584b8ce13 \
  2a4ad85b4c3d0e58b432823e7b546275c89515a0
do
  gh api "repos/$repo/git/commits/$commit" --jq '[.sha, .tree.sha] | undefined'
done
```

## Reproduire les contrats de déploiement sélectionnés

Avec Node 24, exécutez `npm ci` dans une copie de ce dépôt. Enregistrez ce fichier complet sous `deploy-contract.mjs` à la racine du dépôt et exécutez :

```sh
node deploy-contract.mjs
```

Le script vérifie les véritables valeurs YAML, puis modélise la condition de déploiement fixe sur 24 combinaisons d’entrées. Six objets de workflow délibérément altérés doivent échouer au contrôle de contrat. Le script n’a aucune opération de déploiement ou de réseau.

### `deploy-contract.mjs`

```javascript
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import YAML from 'yaml';

const read = file => YAML.parse(readFileSync(`.github/workflows/${file}`, 'utf8'));
const site = read('site-quality-gates.yml');
const checks = read('site-checks.yml');
const condition = "github.ref == 'refs/heads/main' && (github.event_name == 'push' || github.event_name == 'workflow_dispatch')";
function verify(site, checks) {
    assert.equal(site.jobs.deploy.if, condition);
    assert.equal(site.jobs.deploy.needs, 'build');
    assert.equal(site.jobs.build.with.ref, '${{ github.sha }}');
    assert.equal(site.jobs.build.with.pages_artifact, '${{ ' + condition + ' }}');
    assert.deepEqual(Object.keys(checks.jobs), ['build']);
    assert.deepEqual(checks.permissions, { contents: 'read' });
    assert.equal(checks.on.workflow_call.inputs.pages_artifact.default, false);
    assert.equal(checks.jobs.build.steps[0].with.ref, '${{ inputs.ref }}');
    assert.ok(site.jobs.deploy.steps.some(step => step.uses === 'actions/deploy-pages@v4'));
}
verify(site, checks);

// A model of this fixed condition and successful dependency, not the Actions engine.
function allowed(ref, event, build) {
    return build === 'success' && ref === 'refs/heads/main' &&
        (event === 'push' || event === 'workflow_dispatch');
}
const expected = new Set([
    'refs/heads/main|push|success',
    'refs/heads/main|workflow_dispatch|success',
]);
let cases = 0;
for (const ref of ['refs/heads/main', 'refs/heads/develop', 'refs/heads/content/example', 'refs/pull/42/merge']) {
    for (const event of ['push', 'workflow_dispatch', 'pull_request']) {
        for (const build of ['success', 'failure']) {
            assert.equal(allowed(ref, event, build), expected.has(`${ref}|${event}|${build}`));
            cases++;
        }
    }
}

const mutations = [
    (site, checks) => { site.jobs.deploy.if = "github.event_name == 'pull_request'"; },
    (site, checks) => { site.jobs.deploy.needs = []; },
    (site, checks) => { site.jobs.build.with.ref = 'main'; },
    (site, checks) => { checks.permissions.pages = 'write'; },
    (site, checks) => { checks.on.workflow_call.inputs.pages_artifact.default = true; },
    (site, checks) => { checks.jobs.build.steps[0].with.ref = 'main'; },
];
for (const mutate of mutations) {
    const badSite = structuredClone(site), badChecks = structuredClone(checks);
    mutate(badSite, badChecks);
    assert.throws(() => verify(badSite, badChecks), assert.AssertionError);
}
console.log(`${cases} policy-model combinations and ${mutations.length} rejected workflow mutations passed.`);
```

La sortie vérifiée est :

```text
24 policy-model combinations and 6 rejected workflow mutations passed.
```

Seules les constructions réussies sur `main` avec `push` ou `workflow_dispatch` sont autorisées dans ce modèle. Toutes les autres combinaisons sont refusées, y compris une branche de fonctionnalité déclenchée manuellement. Une exécution `pull_request` utilise normalement une ref de fusion de pull request ; sa réussite ne satisfait donc pas la condition de déploiement du site. GitHub documente les [conditions de job](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions) et les [exigences de réussite des dépendances](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs).

C’est un modèle de la condition ref/événement sélectionnée et d’une dépendance de construction réussie, pas un interpréteur d’expressions Actions. Il teste les états de succès et d’échec ; il ne simule ni annulation, ni prédécesseurs ignorés, ni planification des runners, ni autorisation des tokens, ni provenance des artefacts, ni déploiement Pages. Les assertions YAML font échouer une politique modifiée pour examen explicite plutôt que de tester silencieusement l’ancien modèle avec une nouvelle configuration.

## Confirmer le résultat publié

Après approbation et fusion d’un candidat, inspectez le commit, le résultat de construction et le job de déploiement de l’exécution principale. Une exécution PR verte avec `deploy: skipped` est attendue ; une construction réussie seule ne prouve pas la publication. Le job Pages utilise l’artefact vérifié selon le [modèle de déploiement Astro Pages](https://docs.astro.build/en/guides/deploy/github/).

Une fois le job de déploiement réussi, ouvrez l’article public et ses liens de langue, puis vérifiez l’URL canonique, les dates des sources et l’entrée du sitemap. IndexNow s’exécute après le déploiement avec des étapes tolérant les échecs : il peut donc échouer alors que Pages réussit. L’acceptation d’une notification et la présence dans le sitemap ne prouvent pas non plus l’indexation ou les impressions dans les moteurs de recherche.

L’[article sur le workflow des candidats](/en/posts/2026-04-07-jekyll-github-actions-content-pipeline/) explique la revue Draft PR préalable. Conservez les contrôles techniques et la décision de publication comme responsabilités distinctes ; aucun ne remplace la vérification des affirmations de l’article.

Le [guide de vérification d’un déploiement Pages public](../2026-11-29-github-pages-live-check/) décrit les contrôles sur le site publié.
