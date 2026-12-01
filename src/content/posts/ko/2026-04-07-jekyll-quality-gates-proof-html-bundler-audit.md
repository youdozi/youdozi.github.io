---
title: "Astro 품질 게이트: PR 검사 성공과 배포 조건 구분하기"
language: ko
translationKey: 2026-04-07-jekyll-quality-gates-proof-html-bundler-audit
routeSlug: 2026-04-07-jekyll-quality-gates-proof-html-bundler-audit
kind: post
publishedAt: 2026-04-07T13:40:00.000Z
categories:
  - blog
  - automation
tags:
  - astro
  - github-actions
  - github-pages
  - quality-gates
  - testing
legacyUrl: /blog/automation/jekyll-quality-gates-proof-html-bundler-audit/
description: Astro 검증과 GitHub Pages 게시를 구분합니다. 커밋 ref·선행 빌드·배포 조건을 입력 모델 24개와 실패해야 하는 변형 6개로 확인합니다.
legacySource: _posts/blog/automation/2026-04-07-jekyll-quality-gates-proof-html-bundler-audit.markdown
updatedAt: 2026-10-27T07:19:48.249Z
reviewedAt: "2026-10-27"
reviewStatus: revised
reviewScope: Current repository workflow contracts checked; paired offline JavaScript examples executed with mocked APIs and bounded deployment-policy tests.
archiveBodySha256: d9c0f36ce75e8201706759fcfd599f531cf18fbc0ed1d7fed43c406058cfc2d0
reviewSources:
  - https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows
  - https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs
  - https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions
  - https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow
  - https://docs.github.com/en/actions/concepts/security/github_token
  - https://docs.astro.build/en/guides/deploy/github/
  - https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/dev-content-pipeline.yml
  - https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml
  - https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml
  - https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml
  - https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py
  - https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py
  - https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259
  - https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879
---
PR 빌드의 성공은 설정된 검사가 통과했다는 뜻입니다. 이 사이트에서 후보를 게시하려면 `main` ref, 허용된 이벤트, 선행 빌드의 성공이라는 배포 조건도 충족해야 합니다. 조건을 충족한 `main` 푸시는 성공한 PR 실행에서 검사한 정적 파일을 재사용할 수 있습니다.

**이전 Jekyll 실습.** Jekyll 환경은 `proof-html`과 `bundler-audit`를 사용했습니다. 현재 Astro 경로는 `site-checks.yml`에서 검증하고 `site-quality-gates.yml`에서 Pages에 배포합니다. Ruby 검사는 이전 도구에 해당하며 현재 사이트를 빌드하는 npm 의존성을 감사하지 않습니다.

## 검증과 배포 나누기

![후보를 검사하고 main 이벤트 조건을 확인한 뒤 검사된 산출물을 배포하는 흐름](/assets/diagrams/2026-04-07-jekyll-quality-gates-proof-html-bundler-audit-ko.svg)

[사이트 워크플로](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml)는 `${{ github.sha }}`를 공통 검사기에 전달합니다. [재사용 워크플로](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml)는 입력받은 ref를 체크아웃하고, build 작업과 contents 읽기 권한을 가지며, 호출자가 활성화하지 않으면 Pages 산출물 옵션을 false로 유지합니다. 이러한 호출 구조는 GitHub의 [`workflow_call` 문서](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)에 설명되어 있습니다.

설정된 검사는 서로 다른 실패를 찾습니다.

| 검사 | 확인할 수 있는 범위 |
| --- | --- |
| Python·Node 테스트 | 수집·언어·게시·렌더링의 테스트된 계약 |
| 글에서 추출한 실행 예제 | 기록한 도구 조합에서 선택한 동작 사례 |
| `npm run check` | 콘텐츠 규칙과 Astro 타입·스키마 |
| `npm run build` | 정적 출력과 내부 링크·이미지·앵커·이관 누락 |

내부 링크 검사는 외부 URL의 접속 가능성을 보장하지 않습니다. 예제 통과가 모든 운영 동작을 입증하지도 않으며, 형식이 올바른 글에도 근거 없는 주장이 남을 수 있습니다. 현재 워크플로는 일반적인 npm 취약점 감사도 실행하지 않습니다.

## GitHub Pages가 PR 빌드를 재사용하는 조건

새 빌드가 검사를 통과하면 워크플로는 `dist`를 두 Actions 산출물로 남깁니다. `site-build-output`에는 숨김 파일을 포함한 사이트 파일을 담고, `site-build-evidence`에는 저장소, 실행 ID와 시도 번호, 체크아웃 커밋, Git 트리 ID, 사이트 해시를 기록합니다. 위 그림과 아래 JavaScript 예제는 배포 조건을 다룹니다. 재사용 여부는 [재사용 워크플로](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml)와 [산출물 헬퍼](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py)에서 결정합니다.

**후보 찾기.** 체크아웃한 뒤 Pages 산출물을 요청한 `main` 푸시에서만 후보를 찾습니다. 체크아웃 커밋과 연결된 PR 중 `main`에 병합됐고 두 브랜치가 모두 같은 저장소에 있으며 `merge_commit_sha`가 체크아웃 SHA와 같은 PR을 고릅니다. `head_sha`가 PR의 현재 `head.sha`와 같은 `site-quality-gates.yml`의 성공한 `pull_request` 실행을 최대 20개 조회합니다. 두 이름의 산출물이 만료되지 않은 상태로 각각 하나씩 있고 다음 증거 검사까지 통과한 첫 실행을 선택합니다.

**사이트를 받기 전에 증거 검사하기.** 헬퍼는 증거 압축 파일의 크기와 SHA-256을 확인합니다. 해시는 GitHub가 제공한 값과 비교하고, 압축 파일에 든 유일한 JSON 파일에도 크기 제한을 적용합니다. 스키마, 저장소, 실행 ID와 시도 번호, 워크플로 경로, 이벤트와 성공 여부를 확인합니다. 실행의 저장소와 head 저장소도 모두 이 저장소여야 합니다. 이어서 기록된 트리 ID를 `HEAD^{tree}`와 비교합니다. 트리 ID는 경로, 파일 내용, 모드를 포함한 Git 추적 파일의 스냅샷을 가리킵니다. PR 브랜치의 head SHA는 실행을 찾는 데 씁니다. PR 검사에서는 GitHub가 만든 테스트 병합 커밋을 체크아웃할 수 있습니다. 트리가 같아도 이 커밋의 SHA와 실제 병합 뒤의 커밋 SHA는 다를 수 있습니다. 증거에 체크아웃 커밋 SHA를 기록하고, 이 단계의 일치 판단에는 트리 ID를 씁니다. 사이트 해시는 이 시점에 형식만 확인합니다.

**받은 사이트 검증 또는 새 빌드.** 조건에 맞는 증거를 찾지 못하거나 조회·증거 확인에서 헬퍼가 처리하는 오류가 나면 새 빌드와 설정된 검사를 실행합니다. `main`의 수동 실행도 이 경로로 바로 들어갑니다. 후보 실행을 선택하면 `site-build-output`을 내려받고 트리를 다시 확인합니다. 숨김 파일을 포함한 파일 경로를 정렬해 각 파일의 SHA-256과 함께 사이트 해시를 다시 계산하고 증거에 기록된 값과 비교합니다. 헬퍼는 심볼릭 링크, 저장소 메타데이터 파일, 빈 사이트 또는 `index.html`이 없는 사이트를 거부합니다. 이 단계에서 내려받기나 검증이 실패하면 작업이 실패하고 배포가 중단됩니다. 선택된 경로를 통과하면 해당 `dist`를 Pages용으로 패키징합니다. [헬퍼 테스트](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py)는 후보 자격과 증거 불일치, 파일 해시 변경을 검사합니다.

**PR #255에서 확인한 결과.** [PR 실행](https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259)은 GitHub 테스트 병합 커밋을 체크아웃해 빌드하고 증거를 남겼습니다. 배포 작업은 생략됐습니다. [main 푸시 실행](https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879)은 그 PR 실행을 선택해 사이트를 내려받고 검증한 뒤 새 빌드를 건너뛰고 Pages 배포 작업을 마쳤습니다. 아래 읽기 전용 명령에는 인증된 GitHub CLI가 필요합니다. 확인 결과 첫 열의 커밋 SHA는 서로 달랐고 둘째 열의 트리 ID는 `669e716061122e3a8c2ea50cad00816be60a2216`으로 같았습니다. 이 명령은 두 실행의 Git 메타데이터를 비교합니다. 산출물 검증과 배포는 Actions 로그에서 확인할 수 있습니다.

```sh
repo=youdozi/youdozi.github.io
for commit in \
  bdd1aa2324d32ef52e0774d0af3ba2c584b8ce13 \
  2a4ad85b4c3d0e58b432823e7b546275c89515a0
do
  gh api "repos/$repo/git/commits/$commit" --jq '[.sha, .tree.sha] | undefined'
done
```

## 선택된 배포 계약 재현하기

저장소를 체크아웃하고 Node 24에서 `npm ci`를 실행합니다. 다음 전체 파일을 저장소 루트의 `deploy-contract.mjs`로 저장한 뒤 실행하세요.

```sh
node deploy-contract.mjs
```

스크립트는 실제 YAML 값을 확인한 다음 고정된 배포 조건을 입력 조합 24개로 모델링합니다. 의도적으로 변경한 워크플로 객체 6개는 계약 검사를 통과하지 못해야 합니다. 배포나 네트워크 호출 기능은 없습니다.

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

실행해 확인한 출력입니다.

```text
24 policy-model combinations and 6 rejected workflow mutations passed.
```

이 모델은 `main`에서 `push` 또는 `workflow_dispatch`로 실행한 빌드가 성공한 경우만 허용합니다. 기능 브랜치의 수동 실행을 포함한 다른 조합은 거절합니다. `pull_request` 실행은 보통 PR 병합 ref를 사용하므로 성공하더라도 이 사이트의 배포 조건을 통과하지 않습니다. GitHub의 [작업 조건](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions)과 [선행 작업 성공 규칙](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs)을 함께 확인하세요.

이는 선택된 ref·이벤트 조건과 빌드 성공 의존성을 표현한 모델이며 Actions 표현식 해석기가 아닙니다. 성공·실패 상태만 다루고 취소·선행 작업 생략·러너 배정·토큰 권한·산출물 출처·실제 Pages 배포는 재현하지 않습니다. YAML 조건이 바뀌면 명시적으로 재검토하도록 assertion이 실패하게 했습니다. 새 설정을 이전 모델로 조용히 검사하지 않습니다.

## 게시 결과 확인하기

후보를 승인하고 병합한 뒤에는 main 실행의 커밋, build 결과, deploy 작업을 확인합니다. PR 실행에서 `deploy: skipped`는 정상입니다. 빌드 성공만으로 게시를 완료했다고 판단하지 않습니다. Pages 작업은 검사된 산출물을 사용하며 [Astro Pages 배포 방식](https://docs.astro.build/en/guides/deploy/github/)을 따릅니다.

배포 작업이 성공한 뒤 실제 공개 글과 언어 링크를 열고 canonical URL, 출처 날짜, 사이트맵 항목을 확인합니다. IndexNow는 배포 뒤 실패를 허용하는 단계로 실행하므로 Pages가 성공해도 알림은 실패할 수 있습니다. 알림 접수나 사이트맵 포함만으로 검색엔진의 색인·노출을 입증할 수도 없습니다.

앞 단계인 Draft PR 검토는 [후보 생성 워크플로 글](/ko/posts/2026-04-07-jekyll-github-actions-content-pipeline/)에서 설명합니다. 기술 검사와 게시 결정은 역할이 다르며, 둘 다 글의 주장과 근거를 확인하는 일을 대신하지 않습니다.

[GitHub Pages 공개 결과 확인 가이드](../2026-11-29-github-pages-live-check/)에서 공개 주소를 확인하는 절차를 따라 할 수 있습니다.
