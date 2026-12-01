---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "es",
  "translationKey": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "routeSlug": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "kind": "post",
  "title": "Controles Astro: por qué un PR aprobado no despliega",
  "description": "Separa validación Astro y publicación Pages. Comprueba refs, dependencias correctas y condiciones de despliegue con 24 casos y seis mutaciones fallidas.",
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
  "draftSha256": "d4fd7c353a177c018c1da7a9480989253b8b6c57da9514dc19ccf0c30d2c5e47",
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

Una compilación PR correcta demuestra que pasaron sus controles configurados. Aquí no publica al candidato: producción requiere además ref `main`, evento permitido y dependencia de compilación correcta. Si un push a `main` cumple las condiciones, el sitio puede reutilizar los archivos estáticos verificados en una ejecución exitosa del PR.

**Práctica anterior con Jekyll.** Jekyll usaba `proof-html` y `bundler-audit`. Astro ahora usa `site-checks.yml` para validar y `site-quality-gates.yml` para Pages. Los controles Ruby afectan a las herramientas antiguas; no auditan las dependencias npm del sitio.

## Separar validación y despliegue

![Validar candidato, aplicar condición main y evento, desplegar artefacto comprobado](/assets/diagrams/technical/es-2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.svg)

El [workflow del sitio](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml) pasa `${{ github.sha }}` al verificador común. El [workflow reutilizable](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml) descarga ese ref, tiene tarea de compilación y permisos contents de solo lectura, y deja false la opción de artefacto Pages salvo que se active al invocarlo. La [documentación GitHub de `workflow_call`](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) describe esa interfaz.

Las comprobaciones configuradas cubren fallos distintos:

| Comprobación | Qué puede demostrar |
| --- | --- |
| Pruebas Python y Node | Contratos probados de recopilación, idioma, publicación y renderizado |
| Ejemplos extraídos | Casos seleccionados en sus herramientas registradas |
| `npm run check` | Reglas de contenido y tipos/esquema Astro |
| `npm run build` | Salida estática, enlaces internos, imágenes, anclas y cobertura de migración |

Comprobar enlaces internos no demuestra disponibilidad externa. Un ejemplo aprobado no verifica todo comportamiento productivo y un artículo válido puede tener afirmaciones sin respaldo. El workflow tampoco ejecuta una auditoría general de vulnerabilidades npm.

## Cuándo reutiliza GitHub Pages una compilación del PR

Tras una compilación nueva que supera las comprobaciones, el flujo conserva `dist` en dos artefactos de Actions. `site-build-output` contiene los archivos generados, incluidos los ocultos. `site-build-evidence` registra el repositorio, el ID de la ejecución y su intento, el commit extraído, el ID del árbol de Git y el resumen criptográfico del sitio. El diagrama anterior y el ejemplo de JavaScript de abajo describen las condiciones de despliegue. El [flujo reutilizable](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml) y el [script de artefactos](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py) deciden si se puede reutilizar la compilación.

**Buscar un candidato.** Tras extraer el código, el flujo solo busca un candidato en un push a `main` que solicite un artefacto de Pages. Consulta los PR asociados al commit extraído y exige que el PR esté fusionado en `main`, que ambas ramas pertenezcan al mismo repositorio y que `merge_commit_sha` coincida con el SHA del commit extraído. Consulta hasta 20 ejecuciones exitosas de `pull_request` en `site-quality-gates.yml` cuyo `head_sha` coincida con el `head.sha` actual del PR. Elige la primera que tenga exactamente un artefacto vigente de cada nombre y supere la comprobación de evidencia.

**Comprobar la evidencia antes de descargar el sitio.** El script comprueba el tamaño y el SHA-256 del archivo de evidencia con el resumen que devuelve GitHub. El ZIP debe contener un único JSON, también con un límite de tamaño. Comprueba el esquema, el repositorio, el ID de ejecución y el intento, la ruta del flujo, el evento y el éxito. Tanto la ejecución como su repositorio de origen deben pertenecer a este repositorio. Luego compara el ID de árbol registrado con `HEAD^{tree}`. El ID identifica la instantánea de archivos que sigue Git, con sus rutas, contenidos y modos. El SHA de la rama del PR sirve para buscar ejecuciones. El PR puede analizar el commit de fusión de prueba de GitHub, cuyo SHA puede diferir del definitivo aunque el árbol coincida. El SHA extraído queda registrado como referencia y el árbol se usa para esta comparación. En este punto se comprueba el formato del resumen del sitio.

**Verificar el sitio descargado o compilar de nuevo.** Si la búsqueda no encuentra evidencia admisible, o la consulta o comprobación de evidencia produce un error que el script contempla, el flujo ejecuta la compilación y sus comprobaciones. Una ejecución manual en `main` pasa directamente a esta ruta. Una vez seleccionada una ejecución, el flujo descarga `site-build-output`, comprueba el árbol otra vez y vuelve a calcular el resumen del sitio con las rutas ordenadas y sus hashes SHA-256, incluidos los archivos ocultos. Lo compara con el resumen registrado en la evidencia. El script rechaza enlaces simbólicos, archivos de metadatos del repositorio y sitios vacíos o sin `index.html`. Si falla la descarga o la verificación en esta fase, falla el job y se bloquea el despliegue. Si la ruta elegida termina correctamente, el flujo empaqueta el `dist` resultante para Pages. Las [pruebas del script](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py) cubren la admisión de candidatos, las discrepancias en la evidencia y los cambios en los hashes de archivos.

**Observado en el PR #255.** La [ejecución del PR](https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259) compiló el commit de fusión de prueba de GitHub y guardó la evidencia. El job de despliegue se omitió. La [ejecución del push a main](https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879) seleccionó esa ejecución, descargó y verificó el sitio, omitió la compilación nueva y completó el despliegue de Pages. Los siguientes comandos de solo lectura requieren GitHub CLI autenticada. La primera columna mostró dos SHA de commit distintos y la segunda mostró el mismo ID de árbol, `669e716061122e3a8c2ea50cad00816be60a2216`. Los comandos comparan metadatos de Git de esas ejecuciones. Los registros de Actions documentan la verificación y el despliegue.

```sh
repo=youdozi/youdozi.github.io
for commit in \
  bdd1aa2324d32ef52e0774d0af3ba2c584b8ce13 \
  2a4ad85b4c3d0e58b432823e7b546275c89515a0
do
  gh api "repos/$repo/git/commits/$commit" --jq '[.sha, .tree.sha] | undefined'
done
```

## Reproducir los contratos de despliegue seleccionados

Con Node 24, ejecuta `npm ci` en una copia del repositorio. Guarda el archivo completo como `deploy-contract.mjs` en la raíz y ejecuta:

```sh
node deploy-contract.mjs
```

El script comprueba valores YAML reales y modela la condición fija sobre 24 combinaciones. Seis objetos workflow alterados deliberadamente deben fallar el contrato. No tiene operaciones de despliegue ni red.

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

La salida comprobada es:

```text
24 policy-model combinations and 6 rejected workflow mutations passed.
```

El modelo solo permite compilaciones correctas en `main` con `push` o `workflow_dispatch`. Rechaza las demás, incluida una rama de función despachada manualmente. `pull_request` suele usar el ref de fusión del PR, por lo que su éxito no cumple la condición. GitHub documenta [condiciones](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions) y [dependencias correctas](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs).

Es un modelo del ref/evento y dependencia correcta, no un intérprete Actions. Prueba éxito y fallo; no simula cancelación, ancestros omitidos, planificación, autorización, procedencia ni Pages. Las aserciones YAML hacen fallar una política modificada para revisión explícita, en vez de probar silenciosamente el modelo antiguo contra la configuración nueva.

## Confirmar el resultado publicado

Tras aprobar y fusionar, inspecciona commit de main, compilación y tarea deploy. Un PR verde con `deploy: skipped` es normal; compilar bien no demuestra publicación. Pages usa el artefacto comprobado según el [patrón Astro Pages](https://docs.astro.build/en/guides/deploy/github/).

Tras completarse el job de despliegue, comprueba el sitio público. Abre el artículo público y sus enlaces de idiomas; comprueba canonical, fechas y sitemap. IndexNow corre después con pasos tolerantes a fallos, así que puede fallar aunque Pages funcione. Aceptación de notificaciones y presencia en sitemap tampoco demuestran indexación ni impresiones.

El [artículo del flujo candidato](/en/posts/2026-04-07-jekyll-github-actions-content-pipeline/) explica la revisión Draft PR previa. Separa controles técnicos y decisión de publicar; ninguno sustituye comprobar las afirmaciones.

La [guía para verificar un despliegue público en Pages](../2026-11-29-github-pages-live-check/) detalla cómo comprobar el sitio publicado.
