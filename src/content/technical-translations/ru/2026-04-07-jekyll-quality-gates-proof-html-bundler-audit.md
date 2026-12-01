---
{
  "schemaVersion": 1,
  "state": "approved",
  "language": "ru",
  "translationKey": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "routeSlug": "2026-04-07-jekyll-quality-gates-proof-html-bundler-audit",
  "kind": "post",
  "title": "Контроли качества Astro: почему успешный PR не развёртывает сайт",
  "description": "Разделяйте проверку Astro и публикацию Pages. Проверьте ref коммита, успешные зависимости и условия развёртывания на 24 случаях и шести ошибочных мутациях.",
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
  "draftSha256": "7b79174f432de6181076d4f6a8c024ab72027ae5ab72d2404769b690622351b2",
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

Успешная сборка PR подтверждает прохождение настроенных проверок. На этом сайте она не публикует кандидата: производственное развёртывание дополнительно требует ref `main`, разрешённого события и успешной зависимой сборки. Если push в `main` отвечает условиям, сайт может повторно использовать статические файлы, проверенные в успешном запуске PR.

**Прежнее упражнение с Jekyll.** Тогда Jekyll использовала `proof-html` и `bundler-audit`. Текущий процесс Astro использует `site-checks.yml` для проверки и `site-quality-gates.yml` для Pages. Проверки Ruby относятся к прежним инструментам; они не проверяют npm-зависимости сборки этого сайта.

## Разделяйте проверку и развёртывание

![Проверка кандидата, условия main и события, развёртывание проверенного артефакта](/assets/diagrams/technical/ru-2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.svg)

[Workflow сайта](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml) передаёт `${{ github.sha }}` общему проверяющему workflow. [Повторно используемый workflow](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml) извлекает этот входной ref, содержит задачу сборки и права contents только для чтения, оставляя опцию Pages-артефакта false, если вызывающий её не включает. [Документация GitHub по `workflow_call`](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) описывает интерфейс.

Настроенные проверки охватывают разные ошибки:

| Проверка | Что подтверждает |
| --- | --- |
| Тесты Python и Node | Проверенные контракты сбора, языков, публикации и рендеринга |
| Извлечённые примеры статей | Выбранные случаи выполнения на записанных инструментах |
| `npm run check` | Правила контента и проверки типов/схемы Astro |
| `npm run build` | Статический результат, внутренние ссылки, изображения, якоря и охват миграции |

Проверка внутренних ссылок не подтверждает доступность внешних URL. Успешный пример не доказывает всё производственное поведение; корректно оформленная статья всё ещё может содержать необоснованное утверждение. Действующий workflow также не выполняет общий аудит уязвимостей npm.

## Когда GitHub Pages повторно использует сборку PR

После новой сборки и успешных проверок рабочий процесс сохраняет `dist` в двух артефактах Actions. `site-build-output` содержит сгенерированные файлы, включая скрытые. `site-build-evidence` хранит репозиторий, идентификатор запуска и номер попытки, извлечённый коммит, идентификатор дерева Git и хеш сайта. Диаграмма выше и пример JavaScript ниже описывают условия развёртывания. Решение о повторном использовании принимают [переиспользуемый рабочий процесс](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml) и [скрипт проверки артефактов](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py).

**Поиск кандидата.** После извлечения кода рабочий процесс ищет кандидата только при push в `main` с запросом артефакта Pages. Он находит PR, связанные с извлечённым коммитом, и проверяет, что PR слит в `main`, обе ветки принадлежат одному репозиторию, а `merge_commit_sha` совпадает с SHA извлечённого коммита. Он запрашивает до 20 успешных запусков `pull_request` рабочего процесса `site-quality-gates.yml`, у которых `head_sha` совпадает с текущим `head.sha` PR. Выбирается первый запуск, в котором есть ровно по одному непросроченному артефакту каждого имени и сведения о сборке проходят следующую проверку.

**Проверка сведений о сборке до скачивания сайта.** Скрипт проверяет размер архива и сверяет его SHA-256 с хешем, который вернул GitHub. В архиве должен быть единственный JSON-файл с ограничением по размеру. Скрипт проверяет схему, репозиторий, идентификатор запуска и номер попытки, путь рабочего процесса, событие и успешный результат. Сам запуск и репозиторий его исходной ветки должны относиться к этому репозиторию. Затем он сверяет записанный идентификатор дерева с `HEAD^{tree}`. Этот идентификатор обозначает снимок отслеживаемых Git файлов с их путями, содержимым и режимами. SHA вершины ветки PR нужен для поиска запусков. Проверка PR может использовать тестовый коммит слияния GitHub, SHA которого может отличаться от SHA итогового коммита даже при совпадении деревьев. SHA извлечённого коммита сохраняется для справки, а для сравнения служит идентификатор дерева. На этом этапе скрипт проверяет формат хеша сайта.

**Проверка скачанного сайта или новая сборка.** Если подходящих сведений о сборке нет или поиск либо проверка сведений завершились обработанной ошибкой, рабочий процесс запускает сборку и настроенные проверки. Ручной запуск на `main` сразу идёт по этому пути. После выбора запуска рабочий процесс скачивает `site-build-output`, повторно проверяет дерево и пересчитывает хеш сайта по отсортированным путям файлов и их SHA-256, включая скрытые файлы. Скрипт сравнивает результат с хешем из сведений о сборке. Он отклоняет символические ссылки, метаданные репозитория, пустой сайт и сайт без `index.html`. Если загрузка или проверка на этом этапе не удаётся, задание завершается ошибкой и развёртывание блокируется. При успехе выбранного пути рабочий процесс упаковывает полученный `dist` для Pages. [Тесты скрипта](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py) проверяют допустимость кандидатов, несовпадения в сведениях о сборке и изменения хешей файлов.

**Наблюдение в PR #255.** [Запуск PR](https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259) собрал сайт из тестового коммита слияния GitHub и сохранил сведения о сборке. Задание развёртывания было пропущено. [Запуск после push в main](https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879) выбрал этот запуск PR, скачал и проверил его сайт, пропустил новую сборку и завершил развёртывание на Pages. Команды только для чтения ниже требуют авторизации в GitHub CLI. В первом столбце были два разных SHA коммитов, а во втором один и тот же идентификатор дерева `669e716061122e3a8c2ea50cad00816be60a2216`. Команды сравнивают метаданные Git двух запусков. Проверка артефакта и развёртывание зафиксированы в журналах Actions.

```sh
repo=youdozi/youdozi.github.io
for commit in \
  bdd1aa2324d32ef52e0774d0af3ba2c584b8ce13 \
  2a4ad85b4c3d0e58b432823e7b546275c89515a0
do
  gh api "repos/$repo/git/commits/$commit" --jq '[.sha, .tree.sha] | undefined'
done
```

## Воспроизведите выбранные контракты развёртывания

С Node 24 выполните `npm ci` в checkout этого репозитория. Сохраните полный файл как `deploy-contract.mjs` в корне и запустите:

```sh
node deploy-contract.mjs
```

Скрипт проверяет реальные значения YAML, затем моделирует фиксированное условие развёртывания для 24 сочетаний входов. Шесть намеренно изменённых объектов workflow должны провалить контракт. Скрипт не имеет операций deploy или сети.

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

Проверенный вывод:

```text
24 policy-model combinations and 6 rejected workflow mutations passed.
```

Модель разрешает только успешные сборки на `main` с `push` или `workflow_dispatch`. Остальные сочетания отклоняются, включая ручной запуск feature-ветки. Запуск `pull_request` обычно использует ref слияния PR, поэтому его успех не проходит условие сайта. GitHub описывает [условия задач](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions) и [требования успешных зависимостей](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs).

Это модель выбранного ref/события с успешной зависимой сборкой, не интерпретатор выражений Actions. Она проверяет успех и ошибку, не имитируя отмену, пропущенных предков, планирование runner, авторизацию токена, происхождение артефактов или Pages deploy. Утверждения YAML заставляют изменённую политику падать для явной проверки, а не незаметно сравнивать старую модель с новой конфигурацией.

## Подтвердите опубликованный результат

После одобрения и слияния кандидата проверьте коммит запуска main, результат сборки и задачу deploy. Успешный PR с `deploy: skipped` ожидаем; одна успешная сборка не доказывает публикацию. Задача Pages использует проверенный артефакт по [схеме развёртывания Astro Pages](https://docs.astro.build/en/guides/deploy/github/).

После успешного задания развёртывания проверьте публичный сайт. Откройте публичную статью и языковые ссылки, проверьте canonical URL, даты источников и sitemap. IndexNow запускается после развёртывания с допускающими ошибку шагами, поэтому может падать при успехе Pages. Принятие уведомления и запись sitemap также не доказывают индексацию или показы в поиске.

[Статья о кандидатах](/en/posts/2026-04-07-jekyll-github-actions-content-pipeline/) объясняет предшествующий Draft PR review. Разделяйте технические проверки и решение публиковать; ни одно не заменяет проверки утверждений статьи.

[Руководство по проверке публичного развёртывания Pages](../2026-11-29-github-pages-live-check/) описывает проверку опубликованного сайта.
