---
language: en
translationKey: 2026-04-07-jekyll-quality-gates-proof-html-bundler-audit
routeSlug: 2026-04-07-jekyll-quality-gates-proof-html-bundler-audit
kind: post
publishedAt: 2026-10-27T07:19:48.249Z
categories:
  - blog
  - automation
title: "Astro Quality Gates: Why a Passing PR Does Not Deploy"
description: Separate Astro validation from GitHub Pages publication. Check commit refs, successful dependencies and deployment conditions with 24 model cases and six failing mutations.
tags:
  - astro
  - github-actions
  - github-pages
  - quality-gates
  - testing
updatedAt: 2026-10-27T07:19:48.249Z
reviewedAt: "2026-10-27"
reviewStatus: revised
reviewScope: Current repository workflow contracts checked; paired offline JavaScript examples executed with mocked APIs and bounded deployment-policy tests.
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
A passing PR build establishes that its configured checks passed. On this site, that result does not publish the candidate: production deployment additionally requires the `main` ref, an allowed event and a successful build dependency. On a qualifying `main` push, the site can reuse the static files checked by a successful PR run.

**Earlier Jekyll exercise.** The Jekyll setup used `proof-html` and `bundler-audit`. The current Astro path uses `site-checks.yml` for validation and `site-quality-gates.yml` for Pages deployment. Ruby checks still concern the legacy toolchain; they do not audit the npm dependencies used to build this site.

## Separate validation from deployment

![Check the candidate, apply the main event gate and deploy the checked artifact](/assets/diagrams/2026-04-07-jekyll-quality-gates-proof-html-bundler-audit-en.svg)

The [site workflow](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-quality-gates.yml) passes `${{ github.sha }}` to the shared checker. The [reusable workflow](https://github.com/youdozi/youdozi.github.io/blob/main/.github/workflows/site-checks.yml) checks out that input ref, has a build job and read-only contents permissions, and leaves its Pages-artifact option false unless a caller enables it. GitHub's [`workflow_call` documentation](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows) describes that interface.

The configured checks cover different failures:

| Check | What it can establish |
| --- | --- |
| Python and Node tests | Tested collection, language, publication and rendering contracts |
| Extracted article examples | The examples' selected execution cases on their recorded toolchains |
| `npm run check` | Content rules and Astro type/schema checks |
| `npm run build` | Static output plus internal links, images, anchors and migration coverage |

An internal-link check does not establish external URL availability. A passing example does not establish every production behavior, and a well-formed article can still make an unsupported claim. The active workflow also does not run a general npm vulnerability audit.

## When GitHub Pages reuses a PR build

After a fresh build passes its checks, the workflow seals `dist` into two Actions artifacts. `site-build-output` contains the generated files, including hidden ones. `site-build-evidence` records the repository, run and attempt IDs, checked-out commit, Git tree ID and site digest. The diagram above and the JavaScript example below cover the deployment gate. The [reusable workflow](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/.github/workflows/site-checks.yml) and [artifact helper](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/ci_artifact.py) implement the reuse decision.

**Find the candidate.** After checkout, the workflow looks for a candidate only on a `main` push that requested a Pages artifact. It looks up PRs associated with the checked-out commit and requires a merged PR into `main`, with both branches in this repository and `merge_commit_sha` equal to the checked-out SHA. It searches up to 20 successful `pull_request` runs of `site-quality-gates.yml` whose `head_sha` matches the PR’s current `head.sha`. It selects the first run that has exactly one unexpired artifact of each name and passes the evidence checks below.

**Check the evidence before downloading the site.** The helper checks the evidence archive size and SHA-256 against the digest reported by GitHub, then reads its sole, size-limited JSON file. It checks the schema, repository, run ID and attempt, workflow path, event and success. The run and its head repository must also belong to this repository. It then compares the recorded tree ID with `HEAD^{tree}`. That ID identifies the tracked snapshot, including paths, file contents and modes. A PR branch head SHA selects the runs. The PR checkout can be GitHub's test merge commit, whose SHA can differ from the final commit even when both have the same tree. The evidence records the checked-out commit SHA for reference and uses the tree ID for this comparison. At this point the helper has checked the format of the recorded site digest.

**Verify the downloaded site or build anew.** If discovery finds no eligible evidence, or the lookup or evidence check throws a handled error, the workflow runs the build and its configured checks. A manual `main` run goes straight to that path. Once discovery selects a run, the workflow downloads `site-build-output`, checks the tree again and recomputes the site digest from sorted file paths and their SHA-256 hashes, including hidden files. It compares that digest with the one recorded in the evidence. The helper rejects symlinks, repository metadata files, and an empty site or a missing `index.html`. A download or verification failure at this stage fails the job and blocks deployment. Once the selected path succeeds, the workflow packages the resulting `dist` for Pages. The [helper tests](https://github.com/youdozi/youdozi.github.io/blob/2a4ad85b4c3d0e58b432823e7b546275c89515a0/scripts/test_ci_artifact.py) exercise candidate eligibility, evidence mismatches and file digest changes.

**Observed in PR #255.** The [PR run](https://github.com/youdozi/youdozi.github.io/actions/runs/46573221259) built and sealed the result of checking out GitHub's test merge commit. Its deploy job was skipped. The [main push run](https://github.com/youdozi/youdozi.github.io/actions/runs/46575656879) selected that PR run, downloaded and verified its site, skipped the new build and completed the Pages deploy job. The read-only commands below use an authenticated GitHub CLI. The first column showed two different commit SHAs and the second showed the same tree ID, `669e716061122e3a8c2ea50cad00816be60a2216`. These commands compare Git metadata from that run pair. The Actions logs record the artifact verification and deployment.

```sh
repo=youdozi/youdozi.github.io
for commit in \
  bdd1aa2324d32ef52e0774d0af3ba2c584b8ce13 \
  2a4ad85b4c3d0e58b432823e7b546275c89515a0
do
  gh api "repos/$repo/git/commits/$commit" --jq '[.sha, .tree.sha] | undefined'
done
```

## Reproduce the selected deployment contracts

With Node 24, run `npm ci` in a checkout of this repository. Save this complete file as `deploy-contract.mjs` at the repository root and run:

```sh
node deploy-contract.mjs
```

The script checks the actual YAML values, then models the fixed deployment condition over 24 input combinations. Six deliberately altered workflow objects must fail the contract check. The script has no deploy or network operation.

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

The checked output is:

```text
24 policy-model combinations and 6 rejected workflow mutations passed.
```

Only successful builds on `main` with `push` or `workflow_dispatch` are allowed in this model. All other combinations are rejected, including a manually dispatched feature branch. A `pull_request` run normally uses a pull-request merge ref, so its success does not pass this site's deployment condition. GitHub documents both [job conditions](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-jobs-with-conditions) and [successful dependency requirements](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-jobs).

This is a model of the selected ref/event condition plus a successful build dependency, not an Actions expression interpreter. It tests success and failure states; it does not simulate cancellation, skipped ancestors, runner scheduling, token authorization, artifact provenance or a Pages deployment. The YAML assertions make a changed policy fail for explicit review rather than silently testing the old model against new configuration.

## Confirm the published result

After approving and merging a candidate, inspect the main run's commit, build result and deploy job. A green PR run with `deploy: skipped` is expected; a successful build alone is not proof of publication. The Pages job uses the checked artifact, following the [Astro Pages deployment pattern](https://docs.astro.build/en/guides/deploy/github/).

After the deploy job succeeds, open the public article and its language links, then check the canonical URL, source dates and sitemap entry. IndexNow runs after deployment with failure-tolerant steps, so it can fail while Pages succeeds. Notification acceptance and sitemap presence also do not prove search-engine indexing or impressions.

The [candidate workflow article](/en/posts/2026-04-07-jekyll-github-actions-content-pipeline/) explains the preceding Draft PR review. Keep technical checks and the decision to publish as separate responsibilities; neither replaces checking the article's claims.

The [guide to checking a live Pages deployment](../2026-11-29-github-pages-live-check/) walks through the public checks.
