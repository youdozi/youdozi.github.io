---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "de",
  "translationKey": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "routeSlug": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "kind": "post",
  "title": "Astro-Qualitätsprüfungen: Was grüne PRs und Deployments belegen",
  "description": "Validierung und Pages-Deployment trennen und Commit, Prüfungen, Artefakt und veröffentlichte URLs kontrollieren.",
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
  "draftSha256": "ad3948742ca47c49cf92b92857093f5bbd1b0ff796c14d1ac27e562497f577cc",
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
Ein bestandener PR-Build belegt, dass seine konfigurierten Prüfungen bestanden wurden. Auf dieser Website veröffentlicht dieses Ergebnis den Kandidaten nicht: Das Produktionsdeployment erfordert zusätzlich die Ref `main`, ein zulässiges Ereignis und eine erfolgreiche Build-Abhängigkeit. Bei einem Push auf `main`, der die Bedingungen erfüllt, kann die Website die in einem erfolgreichen PR-Lauf geprüften statischen Dateien wiederverwenden.

**Frühere Jekyll-Übung.** Die Jekyll-Einrichtung verwendete `proof-html` und `bundler-audit`. Der aktuelle Astro-Ablauf verwendet `site-checks.yml` zur Validierung und `site-quality-gates.yml` zum Pages-Deployment. Ruby-Prüfungen betreffen weiterhin die alte Toolchain; sie auditieren nicht die npm-Abhängigkeiten, mit denen diese Website gebaut wird.

## Validierung und Deployment trennen

![Kandidaten prüfen, Main-Ereignisbedingung anwenden und geprüftes Artefakt deployen](/assets/diagrams/technical/de-2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.svg)

Der [Website-Workflow](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml) übergibt `${{ github.sha }}` an die gemeinsame Prüfung. Der [wiederverwendbare Workflow](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml) checkt diese Eingabe-Ref aus, besitzt einen Build-Job und nur lesende Contents-Berechtigungen und lässt seine Pages-Artefaktoption auf false, sofern ein Aufrufer sie nicht aktiviert. GitHubs [`workflow_call`-Dokumentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) beschreibt diese Schnittstelle.

Die konfigurierten Prüfungen decken unterschiedliche Fehler ab:

| Prüfung | Was sie belegen kann |
| --- | --- |
| Python- und Node-Tests | Geprüfte Verträge zu Sammlung, Sprache, Veröffentlichung und Rendering |
| Extrahierte Artikelbeispiele | Die ausgewählten Ausführungsfälle der Beispiele auf ihren dokumentierten Toolchains |
| `npm run check` | Inhaltsregeln und Astro-Typ-/Schemaprüfungen |
| `npm run build` | Statische Ausgabe sowie interne Links, Bilder, Anker und Migrationsabdeckung |

Eine Prüfung interner Links belegt keine Erreichbarkeit externer URLs. Ein bestandenes Beispiel belegt nicht jedes Produktionsverhalten, und ein formal korrekter Artikel kann weiterhin unbelegte Aussagen enthalten. Der aktive Workflow führt auch kein allgemeines npm-Schwachstellenaudit aus.

## Wann GitHub Pages einen PR-Build wiederverwendet

Nach einem neuen Build mit bestandenen Prüfungen hält der Workflow `dist` in zwei Actions-Artefakten fest. `site-build-output` enthält die generierten Dateien einschließlich versteckter Dateien. `site-build-evidence` speichert Repository, Lauf-ID und Versuch, ausgecheckten Commit, Git-Tree-ID und den Hash der Website. Das Diagramm oben und das JavaScript-Beispiel unten zeigen die Deployment-Bedingungen. Der [wiederverwendbare Workflow](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml) und das [Hilfsskript für Artefakte](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py) entscheiden über die Wiederverwendung.

**Kandidaten suchen.** Nach dem Checkout sucht der Workflow nur bei einem Push auf `main` nach einem Kandidaten, wenn ein Pages-Artefakt angefordert wurde. Er sucht PRs zum ausgecheckten Commit und verlangt einen in `main` gemergten PR, dessen beide Branches im selben Repository liegen und dessen `merge_commit_sha` der ausgecheckten SHA entspricht. Er fragt bis zu 20 erfolgreiche `pull_request`-Läufe von `site-quality-gates.yml` ab, deren `head_sha` der aktuellen `head.sha` des PR entspricht. Gewählt wird der erste Lauf mit je einem gültigen Artefakt beider Namen, der die folgende Nachweisprüfung besteht.

**Nachweis vor dem Download der Website prüfen.** Das Skript prüft die Archivgröße und vergleicht den SHA-256-Hash mit dem von GitHub gemeldeten Wert. Dann liest es die einzige JSON-Datei im Archiv, ebenfalls mit Größenlimit. Es prüft Schema, Repository, Lauf-ID und Versuch, Workflow-Pfad, Ereignis und Erfolg. Der Lauf und sein Head-Repository müssen zum selben Repository gehören. Die gespeicherte Tree-ID vergleicht es mit `HEAD^{tree}`. Diese ID bezeichnet den Stand der von Git erfassten Dateien mit Pfaden, Dateiinhalten und Modi. Die Head-SHA des PR-Branches dient der Suche nach Läufen. Der PR-Checkout kann auf GitHubs Test-Merge-Commit zeigen. Dessen SHA kann trotz identischem Tree vom endgültigen Commit abweichen. Die gespeicherte Commit-SHA dient als Referenz, für den Vergleich zählt die Tree-ID. Vom gespeicherten Website-Hash prüft das Skript hier zunächst das Format.

**Heruntergeladene Website prüfen oder neu bauen.** Findet die Suche keinen geeigneten Nachweis oder tritt dabei oder bei der Nachweisprüfung ein behandelter Fehler auf, führt der Workflow den Build und die konfigurierten Prüfungen aus. Ein manueller Lauf auf `main` geht direkt diesen Weg. Hat die Suche einen Lauf ausgewählt, lädt der Workflow `site-build-output` herunter, prüft den Tree erneut und berechnet den Website-Hash aus sortierten Dateipfaden und ihren SHA-256-Hashes neu, einschließlich versteckter Dateien. Das Skript vergleicht den neuen Hash mit dem Hash im Nachweis. Das Skript weist symbolische Links, Repository-Metadaten, eine leere Website und eine fehlende `index.html` zurück. Scheitert hier der Download oder die Prüfung, schlägt der Job fehl und das Deployment bleibt blockiert. Nach erfolgreichem Abschluss des gewählten Pfads verpackt der Workflow das resultierende `dist` für Pages. Die [Tests des Hilfsskripts](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py) prüfen die Eignung der Kandidaten, Abweichungen beim Nachweis und veränderte Datei-Hashes.

**Beobachtet bei PR #255.** Der [PR-Lauf](https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259) baute GitHubs Test-Merge-Commit und speicherte den Nachweis. Der Deployment-Job wurde übersprungen. Der [Lauf nach dem Push auf main](https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879) wählte diesen PR-Lauf, lud dessen Website herunter, prüfte sie und schloss den Pages-Deployment-Job ohne neuen Build ab. Die folgenden Nur-Lese-Befehle erfordern eine authentifizierte GitHub CLI. Die erste Spalte zeigte zwei verschiedene Commit-SHAs, die zweite dieselbe Tree-ID `669e716061122e3a8c2ea50cad00816be60a2216`. Die Befehle vergleichen Git-Metadaten dieses Laufpaars. Die Actions-Protokolle dokumentieren die Artefaktprüfung und das Deployment.

```sh
repo=youdozi/youdozi.github.io
for commit in \
  bdd1aa2324d32ef52e0774d0af3ba2c584b8ce13 \
  2a4ad85b4c3d0e58b432823e7b546275c89515a0
do
  gh api "repos/$repo/git/commits/$commit" --jq '[.sha, .tree.sha] | undefined'
done
```

## Die ausgewählten Deployment-Verträge reproduzieren

Führen Sie mit Node 24 `npm ci` in einem Checkout dieses Repositorys aus. Speichern Sie diese vollständige Datei als `deploy-contract.mjs` im Repository-Stamm und führen Sie Folgendes aus:

```sh
node deploy-contract.mjs
```

Das Skript prüft die tatsächlichen YAML-Werte und modelliert anschließend die feste Deployment-Bedingung für 24 Eingabekombinationen. Sechs absichtlich veränderte Workflow-Objekte müssen die Vertragsprüfung nicht bestehen. Das Skript besitzt keine Deployment- oder Netzwerkoperation.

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

Die geprüfte Ausgabe lautet:

```text
24 policy-model combinations and 6 rejected workflow mutations passed.
```

In diesem Modell sind nur erfolgreiche Builds auf `main` mit `push` oder `workflow_dispatch` zulässig. Alle anderen Kombinationen werden abgelehnt, auch ein manuell gestarteter Feature-Branch. Ein `pull_request`-Lauf verwendet gewöhnlich eine Pull-Request-Merge-Ref; sein Erfolg erfüllt daher nicht die Deployment-Bedingung dieser Website. GitHub dokumentiert sowohl [Job-Bedingungen](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions) als auch [Anforderungen an erfolgreiche Abhängigkeiten](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs).

Dies ist ein Modell der ausgewählten Ref-/Ereignisbedingung samt erfolgreicher Build-Abhängigkeit, kein Interpreter für Actions-Ausdrücke. Es testet Erfolgs- und Fehlerzustände; es simuliert weder Abbruch, übersprungene Vorgänger, Runner-Planung, Token-Autorisierung, Artefaktherkunft noch ein Pages-Deployment. Die YAML-Assertions lassen eine geänderte Richtlinie zur ausdrücklichen Prüfung scheitern, statt stillschweigend das alte Modell gegen eine neue Konfiguration zu testen.

## Das veröffentlichte Ergebnis bestätigen

Prüfen Sie nach Freigabe und Zusammenführung eines Kandidaten Commit, Build-Ergebnis und Deploy-Job des Main-Laufs. Ein grüner PR-Lauf mit `deploy: skipped` ist erwartbar; ein erfolgreicher Build allein belegt keine Veröffentlichung. Der Pages-Job verwendet das geprüfte Artefakt gemäß dem [Astro-Pages-Deployment-Muster](https://docs.astro.build/en/guides/deploy/github/).

Öffnen Sie nach erfolgreichem Deployment-Job den öffentlichen Artikel und seine Sprachlinks und prüfen Sie anschließend kanonische URL, Quelldaten und Sitemap-Eintrag. IndexNow läuft nach dem Deployment mit fehlertoleranten Schritten und kann daher scheitern, während Pages erfolgreich ist. Auch die Annahme einer Benachrichtigung und das Vorhandensein in der Sitemap belegen weder Suchmaschinenindexierung noch Impressionen.

Der [Artikel zum Kandidatenworkflow](/en/posts/2026-04-07-jekyll-github-actions-content-pipeline/) erläutert die vorgelagerte Draft-PR-Prüfung. Halten Sie technische Prüfungen und Veröffentlichungsentscheidung als getrennte Verantwortlichkeiten fest; keines ersetzt die Prüfung der Artikelaussagen.

Die [Anleitung zur Prüfung einer veröffentlichten Pages-Website](../2026-11-29-github-pages-live-check/) zeigt die Schritte am öffentlichen Ergebnis.
